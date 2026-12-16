import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const distDir = path.join(root, 'dist');
const workerMod = await import(path.join(distDir, '_worker.js'));
const worker = workerMod.default;

/** Minimal Cloudflare D1 adapter backed by Node's built-in SQLite */
function createMockD1() {
  const sqlite = new DatabaseSync(':memory:');

  function makeStatement(sql, bound = []) {
    return {
      _sql: sql,
      _bound: bound,
      bind(...args) {
        return makeStatement(sql, args);
      },
      async first() {
        const stmt = sqlite.prepare(this._sql);
        const row = stmt.get(...this._bound);
        return row === undefined ? null : row;
      },
      async all() {
        const stmt = sqlite.prepare(this._sql);
        const results = stmt.all(...this._bound);
        return { results, success: true };
      },
      async run() {
        const stmt = sqlite.prepare(this._sql);
        const info = stmt.run(...this._bound);
        return {
          success: true,
          meta: {
            changes: Number(info.changes || 0),
            last_row_id: Number(info.lastInsertRowid || 0),
          },
        };
      },
    };
  }

  return {
    prepare(sql) {
      return makeStatement(sql);
    },
    async batch(stmts) {
      const out = [];
      sqlite.exec('BEGIN');
      try {
        for (const s of stmts) {
          out.push(await s.run());
        }
        sqlite.exec('COMMIT');
        return out;
      } catch (err) {
        sqlite.exec('ROLLBACK');
        throw err;
      }
    },
  };
}

/** Minimal Cloudflare R2 adapter in memory */
function createMockR2() {
  const store = new Map();
  return {
    _store: store,
    async put(key, value, opts = {}) {
      let bytes;
      if (typeof value === 'string') bytes = new TextEncoder().encode(value);
      else if (value instanceof Uint8Array) bytes = value;
      else if (value instanceof ArrayBuffer) bytes = new Uint8Array(value);
      else if (value && typeof value.arrayBuffer === 'function') bytes = new Uint8Array(await value.arrayBuffer());
      else bytes = new TextEncoder().encode(String(value));
      store.set(key, {
        bytes,
        httpMetadata: opts.httpMetadata || {},
        customMetadata: opts.customMetadata || {},
      });
    },
    async get(key) {
      const entry = store.get(key);
      if (!entry) return null;
      return {
        body: entry.bytes,
        httpMetadata: entry.httpMetadata,
        customMetadata: entry.customMetadata,
        async arrayBuffer() {
          return entry.bytes.buffer.slice(entry.bytes.byteOffset, entry.bytes.byteOffset + entry.bytes.byteLength);
        },
        writeHttpMetadata(headers) {
          if (entry.httpMetadata.contentType) headers.set('content-type', entry.httpMetadata.contentType);
          if (entry.httpMetadata.cacheControl) headers.set('cache-control', entry.httpMetadata.cacheControl);
        },
      };
    },
    async head(key) {
      const entry = store.get(key);
      if (!entry) return null;
      return {
        httpMetadata: entry.httpMetadata,
        customMetadata: entry.customMetadata,
        writeHttpMetadata(headers) {
          if (entry.httpMetadata.contentType) headers.set('content-type', entry.httpMetadata.contentType);
        },
      };
    },
    async delete(key) {
      store.delete(key);
    },
  };
}

/** Static ASSETS fetcher serving dist/ */
function createMockAssets() {
  const mime = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.png': 'image/png',
    '.json': 'application/json',
  };
  return {
    async fetch(req) {
      const url = new URL(req.url);
      let rel = url.pathname.replace(/^\/+/, '');
      if (!rel || rel.endsWith('/')) rel += 'index.html';
      let fp = path.join(distDir, rel);
      if (fs.existsSync(fp) && fs.statSync(fp).isDirectory()) fp = path.join(fp, 'index.html');
      if (!fs.existsSync(fp)) return new Response('Not Found', { status: 404 });
      const ext = path.extname(fp);
      return new Response(fs.readFileSync(fp), {
        status: 200,
        headers: { 'content-type': mime[ext] || 'application/octet-stream' },
      });
    },
  };
}

function createEnv(extra = {}) {
  return {
    DB: createMockD1(),
    MEDIA: createMockR2(),
    ASSETS: createMockAssets(),
    SETUP_CODE: 'TEST-SETUP-2026',
    VIEWER_TOOLS: 'true',
    ...extra,
  };
}

async function req(env, pathname, { method = 'GET', body, cookie = '', headers = {} } = {}) {
  const h = new Headers(headers);
  if (cookie) h.set('cookie', cookie);
  if (method !== 'GET' && method !== 'HEAD') {
    if (!h.has('x-fq')) h.set('x-fq', '1');
    h.set('origin', 'https://tools.fantasme.test');
  }
  let rawBody;
  if (body instanceof Uint8Array || body instanceof Blob || typeof body === 'string') {
    rawBody = body;
  } else if (body !== undefined) {
    h.set('content-type', 'application/json');
    rawBody = JSON.stringify(body);
  }
  const request = new Request('https://tools.fantasme.test' + pathname, { method, headers: h, body: rawBody });
  return worker.fetch(request, env, { waitUntil() {} });
}

function extractCookie(res) {
  const sc = res.headers.get('set-cookie') || '';
  return sc.split(';')[0];
}

test('full auth, multi-space R2+D1 permissions, cross-space copy, reqdb stripping & external req adapter', async () => {
  const env = createEnv();

  // 1. Setup admin
  let res = await req(env, '/api/auth/status');
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { setupNeeded: true, setupEnabled: true });

  res = await req(env, '/api/auth/setup', {
    method: 'POST',
    body: { code: 'TEST-SETUP-2026', login: 'admin', name: '管理员', password: 'AdminPassword123' },
  });
  assert.equal(res.status, 200);
  const adminCookie = extractCookie(res);
  assert.ok(adminCookie.startsWith('fq_session='));

  // 2. Create two editors (alice, bob) and one viewer (guest)
  const addUser = async (login, name, role) => {
    const r = await req(env, '/api/users', {
      method: 'POST',
      cookie: adminCookie,
      body: { login, name, role },
    });
    assert.equal(r.status, 200);
    const j = await r.json();
    // Login & change initial password
    const lr = await req(env, '/api/auth/login', {
      method: 'POST',
      body: { login, password: j.password },
    });
    assert.equal(lr.status, 200);
    const ck = extractCookie(lr);
    const pr = await req(env, '/api/auth/password', {
      method: 'POST',
      cookie: ck,
      body: { newPassword: login + 'NewPass123' },
    });
    assert.equal(pr.status, 200);
    const me = await (await req(env, '/api/me', { cookie: ck })).json();
    return { cookie: ck, id: me.id, login };
  };

  const alice = await addUser('alice', '爱丽丝', 'editor');
  const bob = await addUser('bob', '鲍勃', 'editor');
  const guest = await addUser('guest', '访客', 'viewer');

  // 3. Stripped /req/ routes return 410 Gone
  const reqPage = await req(env, '/req/', { cookie: alice.cookie });
  assert.equal(reqPage.status, 410);
  assert.match(await reqPage.text(), /已迁移至申请系统/);

  const reqApi = await req(env, '/api/data/status', { cookie: adminCookie });
  assert.equal(reqApi.status, 410);
  const reqAiApi = await req(env, '/api/ai/status', { cookie: adminCookie });
  assert.equal(reqAiApi.status, 410);

  // 4. Tool HTML serves with per-request CSP nonce (and no /req/ in portal)
  const portalRes = await req(env, '/', { cookie: alice.cookie });
  assert.equal(portalRes.status, 200);
  const portalHtml = await portalRes.text();
  assert.doesNotMatch(portalHtml, /href="\/req\/"/);

  const planHtmlRes = await req(env, '/plan/', { cookie: alice.cookie });
  assert.equal(planHtmlRes.status, 200);
  const csp = planHtmlRes.headers.get('content-security-policy') || '';
  assert.match(csp, /nonce-[a-f0-9]{32}/);

  // 5. Personal space auto-provisioning & strict isolation
  const aliceSpaces = await (await req(env, '/api/cloud/spaces', { cookie: alice.cookie })).json();
  assert.equal(aliceSpaces.personal, 'personal-' + alice.id);
  assert.equal(aliceSpaces.shared, 'team-library');
  assert.equal(aliceSpaces.spaces[0].id, 'personal-' + alice.id);
  assert.equal(aliceSpaces.spaces[0].permission, 'owner');
  assert.equal(aliceSpaces.spaces[1].id, 'team-library');
  assert.equal(aliceSpaces.spaces[1].permission, 'write');

  // Alice uploads a PNG asset and saves a plan doc in her personal space
  const fakePng = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 1, 2, 3, 4]);
  const assetPut = await req(
    env,
    `/api/cloud/asset?space=${aliceSpaces.personal}&tool=plan&id=photo-001`,
    {
      method: 'PUT',
      cookie: alice.cookie,
      body: fakePng,
      headers: { 'content-type': 'image/png', 'x-cloud-encoding': 'blob' },
    }
  );
  assert.equal(assetPut.status, 200);

  const planDoc = { id: 'plan-a1', student: { name: '张同学' }, photoRef: 'photo-001' };
  const docPut = await req(
    env,
    `/api/cloud/doc?space=${aliceSpaces.personal}&tool=plan&id=plan-a1`,
    {
      method: 'PUT',
      cookie: alice.cookie,
      body: { base: 0, data: planDoc, op: 'op-1' },
    }
  );
  assert.equal(docPut.status, 200);
  assert.equal((await docPut.json()).version, 1);

  // Verify R2 keys match backward-compatible v6.2 prefixes!
  const r2Keys = [...env.MEDIA._store.keys()];
  assert.ok(r2Keys.some((k) => k.startsWith(`shared-docs-v1/${aliceSpaces.personal}/plan/`)));
  assert.ok(r2Keys.some((k) => k.startsWith(`cloud-v1/${aliceSpaces.personal}/plan/`)));

  // Optimistic locking conflict check (stale base 0 -> 409)
  const conflictRes = await req(
    env,
    `/api/cloud/doc?space=${aliceSpaces.personal}&tool=plan&id=plan-a1`,
    {
      method: 'PUT',
      cookie: alice.cookie,
      body: { base: 0, data: { ...planDoc, v: 2 }, op: 'op-stale' },
    }
  );
  assert.equal(conflictRes.status, 409);

  // Bob CANNOT read or write Alice's personal space (404)
  const bobReadAlice = await req(
    env,
    `/api/cloud/docs?space=${aliceSpaces.personal}&tool=plan`,
    { cookie: bob.cookie }
  );
  assert.equal(bobReadAlice.status, 404);

  const bobWriteAlice = await req(
    env,
    `/api/cloud/doc?space=${aliceSpaces.personal}&tool=plan&id=plan-hack`,
    {
      method: 'PUT',
      cookie: bob.cookie,
      body: { base: 0, data: { id: 'plan-hack' } },
    }
  );
  assert.equal(bobWriteAlice.status, 404);

  // Admin CAN read Alice's personal space & list all spaces
  const adminSpacesRes = await req(env, '/api/cloud/admin/spaces', { cookie: adminCookie });
  assert.equal(adminSpacesRes.status, 200);
  const adminSpaces = await adminSpacesRes.json();
  const aliceSpaceSummary = adminSpaces.spaces.find((s) => s.id === aliceSpaces.personal);
  assert.equal(aliceSpaceSummary.docs.plan, 1);
  assert.equal(aliceSpaceSummary.assets.count, 1);

  // 6. Alice invites Bob as read-only to her personal space
  const inviteRes = await req(
    env,
    `/api/cloud/members?space=${aliceSpaces.personal}`,
    {
      method: 'POST',
      cookie: alice.cookie,
      body: { login: 'bob', permission: 'read' },
    }
  );
  assert.equal(inviteRes.status, 200);

  const bobReadAllowed = await req(
    env,
    `/api/cloud/docs?space=${aliceSpaces.personal}&tool=plan`,
    { cookie: bob.cookie }
  );
  assert.equal(bobReadAllowed.status, 200);
  assert.equal((await bobReadAllowed.json()).docs.length, 1);

  const bobStillCantWrite = await req(
    env,
    `/api/cloud/doc?space=${aliceSpaces.personal}&tool=plan&id=plan-hack2`,
    {
      method: 'PUT',
      cookie: bob.cookie,
      body: { base: 0, data: { id: 'plan-hack2' } },
    }
  );
  assert.equal(bobStillCantWrite.status, 403);

  // 7. Cross-space publish: Alice copies plan-a1 (with photo-001 R2 asset) -> team-library
  const copyRes = await req(env, '/api/cloud/copy', {
    method: 'POST',
    cookie: alice.cookie,
    body: { fromSpace: aliceSpaces.personal, toSpace: 'team-library', tool: 'plan', id: 'plan-a1' },
  });
  assert.equal(copyRes.status, 200);
  const copyJson = await copyRes.json();
  assert.equal(copyJson.ok, true);
  assert.equal(copyJson.copiedAssets, 1);

  // Bob can now read both the copied doc and copied R2 asset in team-library
  const sharedDocs = await (
    await req(env, '/api/cloud/docs?space=team-library&tool=plan', { cookie: bob.cookie })
  ).json();
  assert.equal(sharedDocs.docs.length, 1);
  const sharedAsset = await req(
    env,
    '/api/cloud/asset?space=team-library&tool=plan&id=photo-001',
    { cookie: bob.cookie }
  );
  assert.equal(sharedAsset.status, 200);
  assert.equal((await sharedAsset.arrayBuffer()).byteLength, fakePng.byteLength);

  // 8. Admin restricts Bob to read-only on team-library (Bob keeps write on his personal space)
  const restrictBob = await req(env, '/api/cloud/members?space=team-library', {
    method: 'POST',
    cookie: adminCookie,
    body: { login: 'bob', permission: 'read' },
  });
  assert.equal(restrictBob.status, 200);

  const bobWriteShared = await req(
    env,
    '/api/cloud/doc?space=team-library&tool=plan&id=bob-shared',
    {
      method: 'PUT',
      cookie: bob.cookie,
      body: { base: 0, data: { id: 'bob-shared' } },
    }
  );
  assert.equal(bobWriteShared.status, 403);

  const bobSpaces = await (await req(env, '/api/cloud/spaces', { cookie: bob.cookie })).json();
  const bobWriteOwn = await req(
    env,
    `/api/cloud/doc?space=${bobSpaces.personal}&tool=plan&id=bob-own`,
    {
      method: 'PUT',
      cookie: bob.cookie,
      body: { base: 0, data: { id: 'bob-own', student: { name: '李同学' } } },
    }
  );
  assert.equal(bobWriteOwn.status, 200);

  // Viewer cannot write anywhere
  const guestSpaces = await (await req(env, '/api/cloud/spaces', { cookie: guest.cookie })).json();
  const guestWrite = await req(
    env,
    `/api/cloud/doc?space=${guestSpaces.personal}&tool=plan&id=g1`,
    {
      method: 'PUT',
      cookie: guest.cookie,
      body: { base: 0, data: { id: 'g1' } },
    }
  );
  assert.equal(guestWrite.status, 403);

  // 9. Plan engine works
  const courseNames = await req(env, '/api/plan-engine/course-names', {
    method: 'POST',
    cookie: alice.cookie,
    body: {},
  });
  assert.equal(courseNames.status, 200);
  assert.ok((await courseNames.json()).courses.length > 0);

  // 10. External Req Provider: degraded gracefully when REQ_API_URL is unset
  const s2Status = await (await req(env, '/api/studio2/status', { cookie: alice.cookie })).json();
  assert.equal(s2Status.reqConnected, false);

  const s2SchoolsDisconnected = await (await req(env, '/api/studio2/schools', { cookie: alice.cookie })).json();
  assert.equal(s2SchoolsDisconnected.connected, false);
  assert.deepEqual(s2SchoolsDisconnected.schools, []);

  // 11. External Req Provider: connected mode against local mock HTTP server
  let authHeaderSeen = '';
  const mockServer = http.createServer((rq, rs) => {
    authHeaderSeen = rq.headers.authorization || '';
    rs.writeHead(200, { 'content-type': 'application/json' });
    rs.end(
      JSON.stringify({
        exportedAt: '2026-12-16',
        taxonomy: { levels: [{ id: 'UG', zh: '本科' }], majors: [{ id: 'piano', zh: '古典钢琴' }], cats: [] },
        schools: [{ id: 'rcm', zh: '皇家音乐学院', en: 'Royal College of Music', abbr: 'RCM', country: 'UK', web: 'https://www.rcm.ac.uk', deadlines: [] }],
        records: [],
      })
    );
  });
  await new Promise((resolve) => mockServer.listen(0, '127.0.0.1', resolve));
  try {
    const port = mockServer.address().port;
    const connectedEnv = { ...env, REQ_API_URL: `http://127.0.0.1:${port}/snapshot`, REQ_API_TOKEN: 'secret-tok' };
    const s2SchoolsConnected = await (
      await req(connectedEnv, '/api/studio2/schools', { cookie: alice.cookie })
    ).json();
    assert.equal(s2SchoolsConnected.connected, true);
    assert.equal(s2SchoolsConnected.schools.length, 1);
    assert.equal(s2SchoolsConnected.schools[0].id, 'rcm');
    assert.equal(authHeaderSeen, 'Bearer secret-tok');
  } finally {
    mockServer.close();
  }
});
