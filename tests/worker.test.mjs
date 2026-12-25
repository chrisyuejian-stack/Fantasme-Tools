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
        for (const s of stmts) out.push(await s.run());
        sqlite.exec('COMMIT');
        return out;
      } catch (err) {
        sqlite.exec('ROLLBACK');
        throw err;
      }
    },
  };
}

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
      else if (value && typeof value.getReader === 'function') {
        const reader = value.getReader();
        const chunks = [];
        let len = 0;
        while (true) {
          const { done, value: chunk } = await reader.read();
          if (done) break;
          chunks.push(chunk);
          len += chunk.byteLength;
        }
        bytes = new Uint8Array(len);
        let off = 0;
        for (const c of chunks) {
          bytes.set(c, off);
          off += c.byteLength;
        }
      } else bytes = new TextEncoder().encode(String(value));
      store.set(key, {
        bytes,
        size: bytes.byteLength,
        uploaded: new Date().toISOString(),
        httpEtag: '"mock-etag"',
        httpMetadata: opts.httpMetadata || {},
        customMetadata: opts.customMetadata || {},
      });
    },
    async list({ prefix = '' } = {}) {
      const objects = [];
      for (const [key, v] of store.entries()) {
        if (key.startsWith(prefix)) objects.push({ key, size: v.size, uploaded: v.uploaded });
      }
      return { objects };
    },
    async get(key) {
      const entry = store.get(key);
      if (!entry) return null;
      return {
        body: entry.bytes,
        size: entry.size,
        httpEtag: entry.httpEtag,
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
        size: entry.size,
        httpEtag: entry.httpEtag,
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

function createMockAssets() {
  const mime = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.png': 'image/png',
    '.webp': 'image/webp',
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
    SITE_DB: createMockD1(),
    MEDIA: createMockR2(),
    ASSETS: createMockAssets(),
    SETUP_CODE: 'TEST-SETUP-2026',
    ADMIN_PASSWORD: 'LegacyAdminPassword!',
    VIEWER_TOOLS: 'true',
    BRAND_HUB_ORIGIN: 'off',
    ...extra,
  };
}

async function req(
  env,
  pathname,
  { method = 'GET', body, cookie = '', headers = {}, origin = 'https://www.fantasmearts.com' } = {}
) {
  const h = new Headers(headers);
  if (cookie) h.set('cookie', cookie);
  if (method !== 'GET' && method !== 'HEAD') {
    if (!h.has('x-fq')) h.set('x-fq', '1');
    if (!h.has('x-fq-admin')) h.set('x-fq-admin', '1');
    h.set('origin', origin);
  }
  let rawBody;
  if (body instanceof Uint8Array || body instanceof Blob || typeof body === 'string') {
    rawBody = body;
  } else if (body !== undefined) {
    h.set('content-type', 'application/json');
    rawBody = JSON.stringify(body);
  }
  const request = new Request(origin + pathname, { method, headers: h, body: rawBody });
  return worker.fetch(request, env, { waitUntil() {} });
}

function extractCookie(res) {
  const sc = res.headers.get('set-cookie') || '';
  return sc.split(';')[0];
}

test('unified website + selftest + shared admin + multi-space R2/D1 tools', async () => {
  const env = createEnv();

  // 1. Public Official Website at / (NO login required!)
  const homeRes = await req(env, '/');
  assert.equal(homeRes.status, 200);
  const homeHtml = await homeRes.text();
  assert.match(homeHtml, /枫琴国际艺术/);
  assert.match(homeHtml, /href="\/tools\/"/);
  assert.match(homeHtml, /枫琴工具箱/);
  assert.doesNotMatch(homeHtml, />教务系统</);

  // Clean URL subpages work publicly
  const progRes = await req(env, '/programs');
  assert.equal(progRes.status, 200);
  const campusRes = await req(env, '/campus');
  assert.equal(campusRes.status, 200);
  assert.match(await campusRes.text(), /上海松江河图校区/);

  // Selftest works on BOTH selftest subdomain AND /selftest/
  const stSub = await req(env, '/', { origin: 'https://selftest.fantasmearts.com' });
  assert.equal(stSub.status, 200);
  assert.match(await stSub.text(), /音乐留学测评/);
  const stPath = await req(env, '/selftest/');
  assert.equal(stPath.status, 200);
  assert.match(await stPath.text(), /音乐留学测评/);

  // Legacy /edu/ and /apply/ are stripped (404); /req/ is 410 Gone
  assert.equal((await req(env, '/edu/app.html')).status, 404);
  assert.equal((await req(env, '/apply/login.html')).status, 404);
  assert.equal((await req(env, '/req/')).status, 410);

  // Unauthenticated /tools/ redirects to /login/?next=%2Ftools%2F
  const unauthTools = await req(env, '/tools/');
  assert.equal(unauthTools.status, 302);
  assert.equal(unauthTools.headers.get('location'), '/login/?next=%2Ftools%2F');

  // 2. Public Website APIs: /api/config, /api/campuses, /api/selftest-config, /api/leads, /api/traffic
  const pubCfg = await (await req(env, '/api/config')).json();
  assert.ok(pubCfg.contact && pubCfg.contact.qr);
  const pubCampuses = await (await req(env, '/api/campuses')).json();
  assert.equal(pubCampuses.list.length, 3);
  const stCfg0 = await (await req(env, '/api/selftest-config')).json();
  assert.equal(stCfg0.contact.qr, '/assets/img/wecom-qr.png');

  // Submit public lead + duplicate lead
  const lead1 = await req(env, '/api/leads', {
    method: 'POST',
    body: {
      name: '王同学',
      contact: '13800138001',
      stage: '高中 / 准备本科',
      direction: '古典音乐表演',
      campus: 'shanghai',
      question: '想了解英国钢琴本科',
      source: '首页·白皮书',
      page: '/',
      utm: { utm_source: 'wechat' },
    },
  });
  assert.equal(lead1.status, 200);
  const lead1Id = (await lead1.json()).id;

  const lead2 = await req(env, '/api/leads', {
    method: 'POST',
    body: { name: '王同学', contact: '13800138001', campus: 'hangzhou', source: '校区页' },
  });
  assert.equal(lead2.status, 200);

  // Record public traffic view + ping
  const tView = await req(env, '/api/traffic', {
    method: 'POST',
    body: { id: 'visit-1', kind: 'view', path: '/programs', seconds: 0, referrer: 'https://google.com' },
  });
  assert.equal(tView.status, 200);
  const tPing = await req(env, '/api/traffic', {
    method: 'POST',
    body: { id: 'visit-1', kind: 'ping', path: '/programs', seconds: 42 },
  });
  assert.equal(tPing.status, 200);

  // 3. Setup unified admin + create editor (alice) + editor (bob) + viewer (guest)
  const setupRes = await req(env, '/api/auth/setup', {
    method: 'POST',
    body: { code: 'TEST-SETUP-2026', login: 'admin', name: '管理员', password: 'AdminPassword123' },
  });
  assert.equal(setupRes.status, 200);
  const adminCookie = extractCookie(setupRes);

  const addUser = async (login, name, role) => {
    const r = await req(env, '/api/users', { method: 'POST', cookie: adminCookie, body: { login, name, role } });
    const j = await r.json();
    const lr = await req(env, '/api/auth/login', { method: 'POST', body: { login, password: j.password } });
    const ck = extractCookie(lr);
    await req(env, '/api/auth/password', { method: 'POST', cookie: ck, body: { newPassword: login + 'NewPass123' } });
    const me = await (await req(env, '/api/me', { cookie: ck })).json();
    return { cookie: ck, id: me.id, login };
  };
  const alice = await addUser('alice', '爱丽丝', 'editor');
  const bob = await addUser('bob', '鲍勃', 'editor');
  const guest = await addUser('guest', '访客', 'viewer');

  // 4. Shared Admin Auth: admin logged into Tools is AUTOMATICALLY authed on /api/admin/*
  const adminMe = await (await req(env, '/api/admin/me', { cookie: adminCookie })).json();
  assert.equal(adminMe.authed, true);
  assert.equal(adminMe.mode, 'session');
  assert.equal(adminMe.hasDB, true);
  assert.equal(adminMe.hasMedia, true);

  // Editor (alice) is NOT authed as website admin
  const aliceAdminMe = await (await req(env, '/api/admin/me', { cookie: alice.cookie })).json();
  assert.equal(aliceAdminMe.authed, false);
  const aliceLeadsDenied = await req(env, '/api/admin/fq-leads', { cookie: alice.cookie });
  assert.equal(aliceLeadsDenied.status, 401);

  // Legacy ADMIN_PASSWORD login still works
  const legacyLogin = await req(env, '/api/admin/login', {
    method: 'POST',
    body: { password: 'LegacyAdminPassword!' },
  });
  assert.equal(legacyLogin.status, 200);
  const legacyCookie = extractCookie(legacyLogin);
  assert.equal((await (await req(env, '/api/admin/me', { cookie: legacyCookie })).json()).authed, true);

  // Admin reads enriched fq-leads (including dup_of on lead #2), traffic stats, CSV export
  const fqLeads = await (await req(env, '/api/admin/fq-leads', { cookie: adminCookie })).json();
  assert.equal(fqLeads.items.length, 2);
  assert.equal(fqLeads.items[0].dup_of, lead1Id);

  const csvRes = await req(env, '/api/admin/leads.csv', { cookie: adminCookie });
  assert.equal(csvRes.status, 200);
  assert.match(await csvRes.text(), /王同学/);

  const trafficRes = await (await req(env, '/api/admin/traffic?days=7&offset=0', { cookie: adminCookie })).json();
  assert.equal(trafficRes.summary.views, 1);
  assert.equal(trafficRes.summary.averageSeconds, 42);

  // Admin updates selftest-contact & verifies /api/selftest-config reflects it
  const stPut = await req(env, '/api/admin/selftest-contact', {
    method: 'PUT',
    cookie: adminCookie,
    body: { base: null, contact: { qr: 'data:image/png;base64,iVBORw0KGgo=', wechat: 'fq_advisor', email: 'a@b.com', text: '欢迎咨询' } },
  });
  assert.equal(stPut.status, 200);
  const stCfg1 = await (await req(env, '/api/selftest-config')).json();
  assert.equal(stCfg1.contact.wechat, 'fq_advisor');

  // Admin uploads website media to R2 and streams it via /media/*
  const fakePng = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 1, 2, 3, 4]);
  const upRes = await req(env, '/api/admin/upload?name=banner.png', {
    method: 'POST',
    cookie: adminCookie,
    body: fakePng,
    headers: { 'content-type': 'image/png' },
  });
  assert.equal(upRes.status, 200);
  const upJson = await upRes.json();
  assert.ok(upJson.url.startsWith('/media/uploads/'));
  const mediaGet = await req(env, upJson.url);
  assert.equal(mediaGet.status, 200);
  assert.equal((await mediaGet.arrayBuffer()).byteLength, fakePng.byteLength);

  // Redesigned /platform page & admin replaceable platformImages
  const platRes = await req(env, '/platform');
  assert.equal(platRes.status, 200);
  const platHtml = await platRes.text();
  assert.match(platHtml, /枫琴申请工作站/);
  assert.match(platHtml, /data-platform-img="act1"/);
  assert.match(platHtml, /data-platform-img="act4"/);
  assert.match(platHtml, /data-platform-img="scene1"/);
  assert.match(platHtml, /data-platform-img="scene2"/);
  assert.match(platHtml, /data-platform-img="ctaBg"/);

  const cfgPut = await req(env, '/api/admin/config', {
    method: 'PUT',
    cookie: adminCookie,
    body: {
      platformVideo: { src: '', poster: upJson.url },
      platformImages: {
        act1: '/assets/schools/berklee.webp',
        act2: upJson.url,
        act3: 'javascript:alert(1)',
        scene1: 'https://images.example.com/studio.webp',
      },
    },
  });
  assert.equal(cfgPut.status, 200);
  const pubCfgAfter = await (await req(env, '/api/config')).json();
  assert.equal(pubCfgAfter.platformVideo.poster, upJson.url);
  assert.equal(pubCfgAfter.platformImages.act1, '/assets/schools/berklee.webp');
  assert.equal(pubCfgAfter.platformImages.act2, upJson.url);
  assert.equal(pubCfgAfter.platformImages.act3, '');
  assert.equal(pubCfgAfter.platformImages.scene1, 'https://images.example.com/studio.webp');

  // Admin updates campuses and verifies dynamic /campus rendering
  const campGet = await (await req(env, '/api/admin/fq-campuses', { cookie: adminCookie })).json();
  const nextCampuses = structuredClone(campGet.campuses);
  nextCampuses.list[2].status = 'open';
  nextCampuses.list[2].name = '深圳南山新校区';
  const campPut = await req(env, '/api/admin/fq-campuses', {
    method: 'PUT',
    cookie: adminCookie,
    body: { campuses: nextCampuses, base: campGet.updatedAt },
  });
  assert.equal(campPut.status, 200);
  const updatedCampusHtml = await (await req(env, '/campus')).text();
  assert.match(updatedCampusHtml, /深圳南山新校区/);

  // 5. Tools Portal (/tools/) + Plan CSP nonce + Personal & Shared Space R2+D1 Isolation
  const toolsRes = await req(env, '/tools/', { cookie: alice.cookie });
  assert.equal(toolsRes.status, 200);
  assert.match(await toolsRes.text(), /枫琴工具箱/);

  const planRes = await req(env, '/plan/', { cookie: alice.cookie });
  assert.equal(planRes.status, 200);
  assert.match(planRes.headers.get('content-security-policy') || '', /nonce-[a-f0-9]{32}/);

  const aliceSpaces = await (await req(env, '/api/cloud/spaces', { cookie: alice.cookie })).json();
  assert.equal(aliceSpaces.personal, 'personal-' + alice.id);

  // Alice saves doc + asset to personal space
  await req(env, `/api/cloud/asset?space=${aliceSpaces.personal}&tool=plan&id=photo-001`, {
    method: 'PUT',
    cookie: alice.cookie,
    body: fakePng,
    headers: { 'content-type': 'image/png', 'x-cloud-encoding': 'blob' },
  });
  const docPut = await req(env, `/api/cloud/doc?space=${aliceSpaces.personal}&tool=plan&id=plan-a1`, {
    method: 'PUT',
    cookie: alice.cookie,
    body: { base: 0, data: { id: 'plan-a1', student: { name: '张同学' }, photoRef: 'photo-001' }, op: 'op-1' },
  });
  assert.equal(docPut.status, 200);

  // Bob cannot read Alice's personal space
  assert.equal((await req(env, `/api/cloud/docs?space=${aliceSpaces.personal}&tool=plan`, { cookie: bob.cookie })).status, 404);

  // Alice publishes doc (with R2 asset) to team-library
  const copyRes = await req(env, '/api/cloud/copy', {
    method: 'POST',
    cookie: alice.cookie,
    body: { fromSpace: aliceSpaces.personal, toSpace: 'team-library', tool: 'plan', id: 'plan-a1' },
  });
  assert.equal(copyRes.status, 200);
  assert.equal((await copyRes.json()).copiedAssets, 1);

  // Admin restricts Bob on team-library -> Bob can read but not write team-library, while writing his own personal space
  await req(env, '/api/cloud/members?space=team-library', {
    method: 'POST',
    cookie: adminCookie,
    body: { login: 'bob', permission: 'read' },
  });
  assert.equal(
    (
      await req(env, '/api/cloud/doc?space=team-library&tool=plan&id=bob-fail', {
        method: 'PUT',
        cookie: bob.cookie,
        body: { base: 0, data: { id: 'bob-fail' } },
      })
    ).status,
    403
  );
  const bobSpaces = await (await req(env, '/api/cloud/spaces', { cookie: bob.cookie })).json();
  assert.equal(
    (
      await req(env, `/api/cloud/doc?space=${bobSpaces.personal}&tool=plan&id=bob-ok`, {
        method: 'PUT',
        cookie: bob.cookie,
        body: { base: 0, data: { id: 'bob-ok' } },
      })
    ).status,
    200
  );

  // Viewer blocked from writes
  const guestSpaces = await (await req(env, '/api/cloud/spaces', { cookie: guest.cookie })).json();
  assert.equal(
    (
      await req(env, `/api/cloud/doc?space=${guestSpaces.personal}&tool=plan&id=g1`, {
        method: 'PUT',
        cookie: guest.cookie,
        body: { base: 0, data: { id: 'g1' } },
      })
    ).status,
    403
  );

  // 6. External Req Provider graceful fallback & connected mode
  const s2Off = await (await req(env, '/api/studio2/schools', { cookie: alice.cookie })).json();
  assert.equal(s2Off.connected, false);
  const mockServer = http.createServer((rq, rs) => {
    rs.writeHead(200, { 'content-type': 'application/json' });
    rs.end(JSON.stringify({ exportedAt: '2026-12-16', taxonomy: {}, schools: [{ id: 'rcm', zh: '皇家音乐学院', en: 'RCM' }], records: [] }));
  });
  await new Promise((resolve) => mockServer.listen(0, '127.0.0.1', resolve));
  try {
    const port = mockServer.address().port;
    const s2On = await (
      await req({ ...env, REQ_API_URL: `http://127.0.0.1:${port}/snapshot` }, '/api/studio2/schools', { cookie: alice.cookie })
    ).json();
    assert.equal(s2On.connected, true);
    assert.equal(s2On.schools[0].id, 'rcm');
  } finally {
    mockServer.close();
  }
});

test('Cloudflare Pages Pretty URLs (308 on .html) serves /campus and /selftest/ with 200', async () => {
  const baseAssets = createMockAssets();
  const prettyAssets = {
    async fetch(request) {
      const u = new URL(request.url);
      if (u.pathname === '/campus.html') {
        return new Response(null, { status: 308, headers: { location: '/campus' } });
      }
      if (u.pathname === '/campus') {
        return baseAssets.fetch(new Request(new URL('/campus.html', u.origin), request));
      }
      if (u.pathname === '/selftest/index.html') {
        return new Response(null, { status: 308, headers: { location: '/selftest/' } });
      }
      return baseAssets.fetch(request);
    },
  };
  const env = createEnv({ ASSETS: prettyAssets });

  const c1 = await req(env, '/campus');
  assert.equal(c1.status, 200);
  assert.match(await c1.text(), /上海松江河图校区/);

  const c2 = await req(env, '/campus.html');
  assert.equal(c2.status, 200);
  assert.match(await c2.text(), /上海松江河图校区/);

  const s1 = await req(env, '/selftest/');
  assert.equal(s1.status, 200);
  assert.match(await s1.text(), /音乐留学测评/);
});

test('selftest QR fallback, full-context lead capture, 21-school media, and RWCMD/Leeds pathways', async () => {
  const env = createEnv();

  // 1. /api/selftest-config returns default WeCom QR even when selftest_contact row is absent
  const cfgRes = await req(env, '/api/selftest-config', { origin: 'https://selftest.fantasmearts.com' });
  assert.equal(cfgRes.status, 200);
  const cfg = await cfgRes.json();
  assert.equal(cfg.contact.qr, '/assets/img/wecom-qr.png');

  // 2. /selftest/ embeds 21 schools, 100% with hero + logo, and redesigned RWCMD/Leeds pathway metadata
  const htmlRes = await req(env, '/', { origin: 'https://selftest.fantasmearts.com' });
  assert.equal(htmlRes.status, 200);
  const html = await htmlRes.text();
  const m = html.match(/<script id="fq-data" type="application\/json">([\s\S]*?)<\/script>/);
  assert.ok(m, 'fq-data JSON block must exist');
  const data = JSON.parse(m[1]);
  assert.equal(data.schools.length, 21);
  for (const s of data.schools) {
    assert.ok(s.hero && s.hero.startsWith('data:image/webp;base64,'), `school ${s.id} missing hero`);
    assert.ok(s.logo && s.logo.startsWith('data:image/webp;base64,'), `school ${s.id} missing logo`);
  }
  const rwcmd = data.schools.find((s) => s.id === 'rwcmd');
  const leeds = data.schools.find((s) => s.id === 'leeds');
  assert.ok(rwcmd.partner && rwcmd.pathway?.highlights?.length >= 4);
  assert.ok(leeds.partner && leeds.pathway?.highlights?.length >= 4);
  assert.match(html, /submitSelftestLead/);
  assert.match(html, /pathwayCardHTML/);

  // 3. Submitting a lead from selftest stores full assessment summary in SITE_DB
  const leadRes = await req(env, '/api/leads', {
    method: 'POST',
    origin: 'https://selftest.fantasmearts.com',
    body: {
      name: '张同学',
      contact: '13812345678',
      stage: '高中在读（准备申请本科） · 2028秋',
      direction: '流行演唱 · 英国/美国',
      campus: '上海校区',
      question: '想了解利兹音乐学院官方预科与国内直考时间',
      note: '【测评编号 FQ-B012-3456-789A-BCDE】；诉求：利兹音乐学院官方预科 / 中国区直通面试；关注院校：利兹音乐学院 (Leeds)；水平：持续学习｜语言：正在备考｜预算：40–50 万',
      source: '测评·官方预科卡·Leeds',
      page: '/#FQ-B012-3456-789A-BCDE',
    },
  });
  assert.equal(leadRes.status, 200);
  const saved = await env.SITE_DB.prepare('SELECT name, contact, stage, direction, note, source FROM leads ORDER BY id DESC LIMIT 1').first();
  assert.equal(saved.name, '张同学');
  assert.equal(saved.source, '测评·官方预科卡·Leeds');
  assert.match(saved.note, /FQ-B012-3456-789A-BCDE/);
});

test('toolbox defaults to 共享办公区 (team-library), loop-proof observers, and plan/wx/offer auto-save', async () => {
  const env = createEnv();

  // Canonical redirects for /plan, /wx, /offer
  for (const p of ['/plan', '/wx', '/offer']) {
    const r = await req(env, p);
    assert.equal(r.status, 301);
    assert.equal(r.headers.get('location'), 'https://www.fantasmearts.com' + p + '/');
  }

  // Setup admin + editor
  const setupRes = await req(env, '/api/auth/setup', {
    method: 'POST',
    body: { code: 'TEST-SETUP-2026', login: 'admin', name: '管理员', password: 'AdminPassword123' },
  });
  const adminCookie = extractCookie(setupRes);
  const addRes = await req(env, '/api/users', {
    method: 'POST',
    cookie: adminCookie,
    body: { login: 'teacher1', name: '李老师', role: 'editor' },
  });
  const { password } = await addRes.json();
  const loginRes = await req(env, '/api/auth/login', {
    method: 'POST',
    body: { login: 'teacher1', password },
  });
  const editorCookie = extractCookie(loginRes);
  await req(env, '/api/auth/password', {
    method: 'POST',
    cookie: editorCookie,
    body: { newPassword: 'Teacher1Password!' },
  });

  // Both admin and editor get team-library (共享办公区) as defaultSpace and first in spaces[]
  const adminSpaces = await (await req(env, '/api/cloud/spaces', { cookie: adminCookie })).json();
  assert.equal(adminSpaces.defaultSpace, 'team-library');
  assert.equal(adminSpaces.spaces[0].id, 'team-library');
  assert.equal(adminSpaces.spaces[0].name, '共享办公区');
  assert.equal(adminSpaces.spaces[0].permission, 'owner');

  const editorSpaces = await (await req(env, '/api/cloud/spaces', { cookie: editorCookie })).json();
  assert.equal(editorSpaces.defaultSpace, 'team-library');
  assert.equal(editorSpaces.spaces[0].id, 'team-library');
  assert.equal(editorSpaces.spaces[0].name, '共享办公区');
  assert.equal(editorSpaces.spaces[0].permission, 'write');

  // Verify /wx/, /plan/, /offer/ serve v=71 fq-cloud.js with valid CSP nonces and no un-nonced script tags
  for (const p of ['/plan/', '/wx/', '/offer/']) {
    const res = await req(env, p, { cookie: editorCookie });
    assert.equal(res.status, 200);
    const csp = res.headers.get('content-security-policy') || '';
    const nonceMatch = csp.match(/nonce-([a-f0-9]{32})/);
    assert.ok(nonceMatch, `${p} must set CSP script nonce`);
    const html = await res.text();
    assert.doesNotMatch(html, /__FQ_SCRIPT_NONCE__/);
    assert.match(html, /\/assets\/fq-cloud\.js\?v=71/);
    assert.match(html, /id="saved"/);
  }

  // Verify fq-cloud.js has loop-proof #saved observer and defaults to sharedId without auto-writing localStorage fq-cloud-space
  const cloudJs = await (await req(env, '/assets/fq-cloud.js?v=71')).text();
  assert.match(cloudJs, /if \(!prefix \|\| updatingStatus\) return;/);
  assert.match(cloudJs, /if \(savedEl\.textContent !== lastSavedDomText\) status\(\);/);
  assert.match(cloudJs, /known\.find\(\(s\) => s\.id === sharedId\)/);
  assert.doesNotMatch(cloudJs, /raw\.setItem\('fq-cloud-space:'/);

  // Verify auto-save PUT /api/cloud/doc works in team-library for plan, wx, and offer and is visible to colleagues
  for (const [tool, doc] of [
    ['plan', { id: 'p-shared-1', student: { name: '共享方案测试学生', majorCN: '古典钢琴' } }],
    ['wx', { id: 'w-shared-1', tpl: 'classic', meta: { title: '共享公众号文章测试' }, blocks: [] }],
    ['offer', { id: 'o-shared-1', fields: { student: 'L同学', schoolCN: '皇家音乐学院' }, masks: [] }],
  ]) {
    const put1 = await req(env, `/api/cloud/doc?space=team-library&tool=${tool}&id=${doc.id}`, {
      method: 'PUT',
      cookie: editorCookie,
      body: { base: 0, data: doc, op: 'op-' + tool + '-1' },
    });
    assert.equal(put1.status, 200);
    const v1 = await put1.json();
    assert.equal(v1.version, 1);

    // Admin sees the auto-saved document in team-library and pagination terminates cleanly (next === null)
    const listRes = await (await req(env, `/api/cloud/docs?space=team-library&tool=${tool}`, { cookie: adminCookie })).json();
    assert.equal(listRes.next, null);
    assert.equal(listRes.docs.length, 1);
    assert.equal(listRes.docs[0].id, doc.id);
  }
});

test('SEO & domestic AI retrieval: robots.txt, sitemap.xml, llms.txt, noindex headers, and Schema.org', async () => {
  const env = createEnv();

  // 1. Main site robots.txt welcomes domestic & AI bots and blocks internal routes
  const rMain = await req(env, '/robots.txt');
  assert.equal(rMain.status, 200);
  assert.match(rMain.headers.get('content-type') || '', /^text\/plain/i);
  const robotsMain = await rMain.text();
  for (const bot of ['Baiduspider', 'Bytespider', 'Sogou web spider', 'YisouSpider', '360Spider', 'Bingbot', 'OAI-SearchBot']) {
    assert.ok(robotsMain.includes(`User-agent: ${bot}`), `robots.txt missing ${bot}`);
  }
  for (const dis of ['Disallow: /tools/', 'Disallow: /admin/', 'Disallow: /plan/', 'Disallow: /wx/', 'Disallow: /offer/', 'Disallow: /portal']) {
    assert.ok(robotsMain.includes(dis), `robots.txt missing ${dis}`);
  }
  assert.ok(robotsMain.includes('Sitemap: https://www.fantasmearts.com/sitemap.xml'));
  assert.ok(robotsMain.includes('Sitemap: https://selftest.fantasmearts.com/sitemap.xml'));

  // 2. Selftest host also serves real 200 robots.txt, sitemap.xml, llms.txt
  const rSelf = await req(env, '/robots.txt', { origin: 'https://selftest.fantasmearts.com' });
  assert.equal(rSelf.status, 200);
  assert.ok((await rSelf.text()).includes('Sitemap: https://selftest.fantasmearts.com/sitemap.xml'));

  const smSelf = await req(env, '/sitemap.xml', { origin: 'https://selftest.fantasmearts.com' });
  assert.equal(smSelf.status, 200);
  assert.match(smSelf.headers.get('content-type') || '', /application\/xml/i);
  assert.ok((await smSelf.text()).includes('<loc>https://selftest.fantasmearts.com/</loc>'));

  // 3. Main sitemap.xml includes /platform (0.95) and all 17 schools
  const smMain = await req(env, '/sitemap.xml');
  assert.equal(smMain.status, 200);
  const smXml = await smMain.text();
  assert.ok(smXml.includes('<loc>https://www.fantasmearts.com/platform</loc>'));
  assert.ok(smXml.includes('<priority>0.95</priority>'));
  assert.ok(smXml.includes('<loc>https://www.fantasmearts.com/schools/rwcmd</loc>'));
  assert.ok(smXml.includes('<loc>https://www.fantasmearts.com/schools/leeds</loc>'));

  // 4. llms.txt & llms-full.txt serve UTF-8 Chinese markdown with application platform & WeChat OA
  const llms = await req(env, '/llms.txt');
  assert.equal(llms.status, 200);
  assert.match(llms.headers.get('content-type') || '', /text\/markdown/i);
  const llmsTxt = await llms.text();
  assert.ok(llmsTxt.includes('枫琴申请管理系统'));
  assert.ok(llmsTxt.includes('https://weixin.qq.com/r/uBOFnanEEvRtre3_90aq'));

  const llmsFull = await req(env, '/llms-full.txt');
  assert.equal(llmsFull.status, 200);
  const llmsFullTxt = await llmsFull.text();
  assert.ok(llmsFullTxt.includes('DIY'));
  assert.ok(llmsFullTxt.includes('0 密码保存'));
  assert.ok(llmsFullTxt.includes('上海松江河图校区'));

  // 5. Private/internal routes carry X-Robots-Tag: noindex, nofollow
  for (const p of ['/tools/', '/login/', '/portal', '/admin/']) {
    const res = await req(env, p);
    assert.equal(res.headers.get('x-robots-tag'), 'noindex, nofollow', `${p} must set X-Robots-Tag`);
  }

  // 6. Key public pages have clean Schema.org markup and zero obsolete preview domains
  const campusHtml = await (await req(env, '/campus')).text();
  assert.doesNotMatch(campusHtml, /fantasme-academic\.pages\.dev/);
  assert.match(campusHtml, /LocalBusiness/);

  const platformHtml = await (await req(env, '/platform')).text();
  assert.match(platformHtml, /"SoftwareApplication"/);
  assert.match(platformHtml, /"FAQPage"/);
  assert.match(platformHtml, /DIY/);

  const indexHtml = await (await req(env, '/')).text();
  assert.equal((indexHtml.match(/<h1\b/g) || []).length, 1);
  assert.match(indexHtml, /"FAQPage"/);
  assert.match(indexHtml, /weixin\.qq\.com\/r\/uBOFnanEEvRtre3_90aq/);

  const selftestHtml = await (await req(env, '/', { origin: 'https://selftest.fantasmearts.com' })).text();
  assert.match(selftestHtml, /rel="canonical" href="https:\/\/selftest\.fantasmearts\.com\/"/);
  assert.match(selftestHtml, /"WebApplication"/);
  assert.match(selftestHtml, /"FAQPage"/);
});


