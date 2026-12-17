import { HttpError, guardWrite, json, normLogin, readJsonBody, toHex } from '../core/http.js';
import { bumpStatements, ensureSchema } from '../core/schema.js';
import { sessionUser } from '../core/auth.js';
import { secLimit, secOn, secTake } from '../core/security.js';
import { editorRead } from '../ai/core.js';
import { assistantTable } from '../ai/studio-legacy.js';

export const SHARED_SPACE_ID = 'team-library';
export const personalSpaceId = (userId) => 'personal-' + userId;

const cloudReady = new WeakMap();

export async function cloudSchema(db) {
  if (!cloudReady.has(db)) {
    cloudReady.set(
      db,
      db
        .batch([
          db.prepare(
            'CREATE TABLE IF NOT EXISTS fq_cloud_spaces (id TEXT PRIMARY KEY,name TEXT NOT NULL,owner INTEGER NOT NULL,created INTEGER NOT NULL)'
          ),
          db.prepare(
            'CREATE TABLE IF NOT EXISTS fq_cloud_members (space TEXT NOT NULL,user_id INTEGER NOT NULL,permission TEXT NOT NULL,PRIMARY KEY(space,user_id))'
          ),
          db.prepare(
            'CREATE TABLE IF NOT EXISTS fq_cloud_docs (space TEXT NOT NULL,tool TEXT NOT NULL,id TEXT NOT NULL,data TEXT NOT NULL,version INTEGER NOT NULL,deleted INTEGER NOT NULL DEFAULT 0,updated INTEGER NOT NULL,by_user INTEGER NOT NULL,last_op TEXT,PRIMARY KEY(space,tool,id))'
          ),
          db.prepare(
            'CREATE TABLE IF NOT EXISTS fq_cloud_versions (space TEXT NOT NULL,tool TEXT NOT NULL,id TEXT NOT NULL,version INTEGER NOT NULL,data TEXT NOT NULL,deleted INTEGER NOT NULL,updated INTEGER NOT NULL,by_user INTEGER NOT NULL,PRIMARY KEY(space,tool,id,version))'
          ),
          db.prepare(
            'CREATE TABLE IF NOT EXISTS fq_cloud_assets (space TEXT NOT NULL,tool TEXT NOT NULL,id TEXT NOT NULL,r2key TEXT NOT NULL,type TEXT NOT NULL,hash TEXT NOT NULL,size INTEGER NOT NULL,encoding TEXT NOT NULL,created INTEGER NOT NULL,PRIMARY KEY(space,tool,id))'
          ),
          db.prepare('CREATE INDEX IF NOT EXISTS fq_cloud_docs_update ON fq_cloud_docs(space,tool,updated)'),
        ])
        .catch((e) => {
          cloudReady.delete(db);
          throw e;
        })
    );
  }
  return cloudReady.get(db);
}

function cloudId(s) {
  if (typeof s !== 'string' || !/^[A-Za-z0-9_.:@+~-]{1,180}$/.test(s)) {
    throw new HttpError(400, 'bad_id', '资料编号无效');
  }
  return s;
}

function cloudTool(s) {
  if (!['plan', 'wx', 'offer', 'prefs'].includes(s)) {
    throw new HttpError(400, 'bad_tool', '工具类型无效');
  }
  return s;
}

async function ensurePersonalSpace(db, user) {
  const id = personalSpaceId(user.id);
  const name = (user.name || user.login) + ' 的个人工作空间';
  await db
    .prepare('INSERT OR IGNORE INTO fq_cloud_spaces (id, name, owner, created) VALUES (?1, ?2, ?3, ?4)')
    .bind(id, name.slice(0, 60), user.id, Date.now())
    .run();
  return id;
}

async function sharedPermission(db, user) {
  if (user.role === 'admin') return 'owner';
  if (user.role === 'viewer') return 'read';
  const override = await db
    .prepare('SELECT permission FROM fq_cloud_members WHERE space = ?1 AND user_id = ?2')
    .bind(SHARED_SPACE_ID, user.id)
    .first();
  if (override && ['read', 'write'].includes(override.permission)) return override.permission;
  return 'write';
}

export async function cloudAccess(db, space, user, write = false, ownerOnly = false) {
  cloudId(space);
  if (space === SHARED_SPACE_ID) {
    const perm = await sharedPermission(db, user);
    if (ownerOnly && perm !== 'owner') {
      throw new HttpError(403, 'permission_denied', '只有管理员可以管理共享办公区权限');
    }
    if (write && !['owner', 'write'].includes(perm)) {
      throw new HttpError(403, 'permission_denied', '当前账号对共享办公区仅有只读权限');
    }
    return { id: SHARED_SPACE_ID, name: '共享办公区', owner: 0, kind: 'shared', permission: perm };
  }

  if (space === personalSpaceId(user.id)) {
    await ensurePersonalSpace(db, user);
  }

  const row = await db
    .prepare(
      'SELECT s.*, m.permission AS member_perm FROM fq_cloud_spaces s LEFT JOIN fq_cloud_members m ON m.space = s.id AND m.user_id = ?1 WHERE s.id = ?2'
    )
    .bind(user.id, space)
    .first();

  if (!row) {
    // Allow admin to transparently initialize another existing user's personal space if needed
    const m = /^personal-(\d+)$/.exec(space);
    if (m && user.role === 'admin') {
      const targetUser = await db.prepare('SELECT id, login, name FROM users WHERE id = ?1').bind(Number(m[1])).first();
      if (targetUser) {
        await ensurePersonalSpace(db, targetUser);
        return cloudAccess(db, space, user, write, ownerOnly);
      }
    }
    throw new HttpError(404, 'not_found', '工作空间不存在或未授权');
  }

  const isGlobalAdmin = user.role === 'admin';
  const isOwner = row.owner === user.id;
  const memberPerm = row.member_perm;

  if (!isGlobalAdmin && !isOwner && !memberPerm) {
    throw new HttpError(404, 'not_found', '工作空间不存在或未授权');
  }

  let effective;
  if (user.role === 'viewer') effective = 'read';
  else if (isGlobalAdmin || isOwner) effective = 'owner';
  else effective = memberPerm;

  if (ownerOnly && effective !== 'owner') {
    throw new HttpError(403, 'permission_denied', '只有空间所有者或管理员可以管理成员');
  }
  if (write && !['owner', 'write'].includes(effective)) {
    throw new HttpError(403, 'permission_denied', '这个工作空间只有查看权限');
  }

  return {
    ...row,
    kind: row.id.startsWith('personal-') ? 'personal' : 'custom',
    permission: effective,
  };
}

export async function cloudDecode(data, media, space, tool) {
  const value = JSON.parse(data);
  if (!value?.__fq_r2 || Object.keys(value).length !== 1) return value;
  if (typeof value.__fq_r2 !== 'string' || !value.__fq_r2.startsWith('shared-docs-v1/' + space + '/' + tool + '/')) {
    throw new HttpError(503, 'storage_invalid', '文档索引与资料库不匹配');
  }
  const obj = media && (await media.get(value.__fq_r2));
  if (!obj) throw new HttpError(503, 'storage_missing', '云端文件暂不可读取，请重试');
  return JSON.parse(await new Response(obj.body).text());
}

export async function cloudSave(db, space, tool, id, data, base, user, deleted = 0, op = null, media = null) {
  if (!Number.isSafeInteger(base) || base < 0) {
    throw new HttpError(400, 'bad_version', '缺少有效的文档版本');
  }
  const serialized = JSON.stringify(data);
  if (new TextEncoder().encode(serialized).length > 1500000) {
    throw new HttpError(413, 'too_large', '文档过大，请减少正文或把图片存为素材');
  }
  const prior = await db
    .prepare('SELECT version,data,deleted,last_op FROM fq_cloud_docs WHERE space=? AND tool=? AND id=?')
    .bind(space, tool, id)
    .first();
  if (prior) prior.data = JSON.stringify(await cloudDecode(prior.data, media, space, tool));
  if (op && prior?.last_op === op) {
    if (prior.data !== serialized || prior.deleted !== deleted) {
      throw new HttpError(409, 'conflict', '操作编号重复');
    }
    return { version: prior.version };
  }
  if (!media) throw new HttpError(503, 'storage_missing', '请绑定 MEDIA 存储');
  const objectKey = 'shared-docs-v1/' + space + '/' + tool + '/' + crypto.randomUUID() + '.json';
  await media.put(objectKey, serialized, { httpMetadata: { contentType: 'application/json' } });
  const stored = JSON.stringify({ __fq_r2: objectKey });
  const now = Date.now();
  const change =
    base === 0
      ? db
          .prepare(
            'INSERT INTO fq_cloud_docs(space,tool,id,data,version,deleted,updated,by_user,last_op) VALUES(?,?,?,?,1,?,?,?,?) ON CONFLICT(space,tool,id) DO NOTHING'
          )
          .bind(space, tool, id, stored, deleted, now, user.id, op)
      : db
          .prepare(
            'UPDATE fq_cloud_docs SET data=?,version=version+1,deleted=?,updated=?,by_user=?,last_op=? WHERE space=? AND tool=? AND id=? AND version=?'
          )
          .bind(stored, deleted, now, user.id, op, space, tool, id, base);

  let out;
  try {
    out = await db.batch([
      change,
      db
        .prepare(
          'INSERT INTO fq_cloud_versions(space,tool,id,version,data,deleted,updated,by_user) SELECT space,tool,id,version,data,deleted,updated,by_user FROM fq_cloud_docs WHERE space=? AND tool=? AND id=? AND changes()>0'
        )
        .bind(space, tool, id),
    ]);
  } catch (e) {
    await media.delete(objectKey);
    throw e;
  }
  if (!out[0]?.meta?.changes && op) {
    const row = await db
      .prepare('SELECT version,data,deleted,last_op FROM fq_cloud_docs WHERE space=? AND tool=? AND id=?')
      .bind(space, tool, id)
      .first();
    if (
      row?.last_op === op &&
      JSON.stringify(await cloudDecode(row.data, media, space, tool)) === serialized &&
      row.deleted === deleted
    ) {
      await media.delete(objectKey);
      return { version: row.version };
    }
  }
  if (!out[0]?.meta?.changes) {
    await media.delete(objectKey);
    throw new HttpError(409, 'conflict', '其他成员已更新这份资料。你的修改已保留在本机，请在云端管理中处理冲突。');
  }
  return { version: base + 1, updated: now };
}

async function copyAssetBetweenSpaces(db, media, fromSpace, toSpace, assetTool, assetId) {
  const srcMeta = await db
    .prepare('SELECT * FROM fq_cloud_assets WHERE space = ?1 AND tool = ?2 AND id = ?3')
    .bind(fromSpace, assetTool, assetId)
    .first();
  if (!srcMeta) return null;

  let targetId = assetId;
  const existing = await db
    .prepare('SELECT hash FROM fq_cloud_assets WHERE space = ?1 AND tool = ?2 AND id = ?3')
    .bind(toSpace, assetTool, targetId)
    .first();
  if (existing) {
    if (existing.hash === srcMeta.hash) return targetId;
    targetId = 'cp-' + crypto.randomUUID().slice(0, 12);
  }

  const obj = await media.get(srcMeta.r2key);
  if (!obj) return null;
  const bytes = await obj.arrayBuffer();
  const newKey = 'cloud-v1/' + toSpace + '/' + assetTool + '/' + crypto.randomUUID();
  await media.put(newKey, bytes, { httpMetadata: { contentType: srcMeta.type } });
  try {
    await db
      .prepare('INSERT INTO fq_cloud_assets VALUES(?,?,?,?,?,?,?,?,?)')
      .bind(toSpace, assetTool, targetId, newKey, srcMeta.type, srcMeta.hash, srcMeta.size, srcMeta.encoding, Date.now())
      .run();
  } catch (e) {
    await media.delete(newKey);
    throw e;
  }
  return targetId;
}

async function copyDocumentWithAssets(db, media, fromSpace, toSpace, tool, id, user, requestedNewId) {
  const row = await db
    .prepare('SELECT * FROM fq_cloud_docs WHERE space = ?1 AND tool = ?2 AND id = ?3 AND deleted = 0')
    .bind(fromSpace, tool, id)
    .first();
  if (!row) throw new HttpError(404, 'not_found', '来源文档不存在或已删除');

  const docData = await cloudDecode(row.data, media, fromSpace, tool);
  const serializedInitial = JSON.stringify(docData);

  // 1) Find tool-scoped asset IDs referenced directly in the JSON (e.g. plan/offer/wx media IDs)
  const assetRemap = new Map();
  let copiedAssets = 0;
  const srcAssets =
    (
      await db
        .prepare('SELECT id FROM fq_cloud_assets WHERE space = ?1 AND tool = ?2')
        .bind(fromSpace, tool)
        .all()
    ).results || [];
  for (const a of srcAssets) {
    if (serializedInitial.includes(a.id)) {
      const nextId = await copyAssetBetweenSpaces(db, media, fromSpace, toSpace, tool, a.id);
      if (nextId) {
        copiedAssets++;
        if (nextId !== a.id) assetRemap.set(a.id, nextId);
      }
    }
  }

  // 2) Walk JSON to copy inline /api/cloud/asset?... URLs and rewrite any remapped asset IDs
  async function transform(x) {
    if (typeof x === 'string') {
      if (assetRemap.has(x)) return assetRemap.get(x);
      if (x.startsWith('/api/cloud/asset?')) {
        try {
          const parsed = new URL(x, 'https://local.invalid');
          const sp = parsed.searchParams.get('space');
          const tl = parsed.searchParams.get('tool');
          const aid = parsed.searchParams.get('id');
          if (sp === fromSpace && tl && aid) {
            const nextId = await copyAssetBetweenSpaces(db, media, fromSpace, toSpace, tl, aid);
            if (nextId) {
              copiedAssets++;
              return (
                '/api/cloud/asset?space=' +
                encodeURIComponent(toSpace) +
                '&tool=' +
                encodeURIComponent(tl) +
                '&id=' +
                encodeURIComponent(nextId)
              );
            }
          }
        } catch (_) {}
      }
      return x;
    }
    if (Array.isArray(x)) return Promise.all(x.map(transform));
    if (x && typeof x === 'object') {
      const o = {};
      for (const [k, v] of Object.entries(x)) o[k] = await transform(v);
      return o;
    }
    return x;
  }

  const copied = await transform(docData);

  let targetId = requestedNewId ? cloudId(requestedNewId) : id;
  const exists = await db
    .prepare('SELECT id FROM fq_cloud_docs WHERE space = ?1 AND tool = ?2 AND id = ?3')
    .bind(toSpace, tool, targetId)
    .first();
  if (exists) {
    targetId = 'cp-' + crypto.randomUUID().slice(0, 12);
  }
  if (tool !== 'prefs' && copied && typeof copied === 'object') {
    copied.id = targetId;
  }
  const saved = await cloudSave(db, toSpace, tool, targetId, copied, 0, user, 0, crypto.randomUUID(), media);
  return { id: targetId, version: saved.version, copiedAssets };
}

export async function cloudRoute(req, env, url) {
  await ensureSchema(env);
  const user = await sessionUser(req, env);
  if (!user) throw new HttpError(401, 'unauthenticated', '请先登录');
  if (req.headers.get('x-cloud-user') && req.headers.get('x-cloud-user') !== String(user.id)) {
    throw new HttpError(401, 'account_changed', '登录账号已切换，请刷新页面');
  }
  if (user.mustChange) throw new HttpError(403, 'password_change_required', '请先修改初始密码');
  if (user.role === 'viewer' && !secOn(env.VIEWER_TOOLS)) {
    throw new HttpError(403, 'permission_denied', '当前账号未开放工具');
  }
  if (user.role === 'viewer' && !['GET', 'HEAD'].includes(req.method)) {
    throw new HttpError(403, 'permission_denied', '只读账号不能保存或修改资料');
  }
  await cloudSchema(env.DB);
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    guardWrite(req, url);
    await secTake(env.DB, user, 'cloud-write', secLimit(env.CLOUD_WRITES_PER_MINUTE, 120), 1, 'minute');
  }

  const db = env.DB;
  const action = url.pathname.slice('/api/cloud/'.length);

  if (action === 'legacy-team' && req.method === 'GET') {
    if (!['admin', 'editor'].includes(user.role)) {
      throw new HttpError(403, 'permission_denied', '只读账号不能导入旧资料');
    }
    const kind = url.searchParams.get('kind');
    if (!['plan', 'wx'].includes(kind)) throw new HttpError(400, 'bad_tool', '类型无效');
    const after = url.searchParams.get('after') || '';
    if (after) cloudId(after);
    await assistantTable(db);
    const rows =
      (
        await db
          .prepare('SELECT id,kind,title FROM editor_shared_v54 WHERE kind=? AND id>? ORDER BY id LIMIT 100')
          .bind(kind, after)
          .all()
      ).results || [];
    return json({ items: rows, next: rows.length === 100 ? rows.at(-1).id : null });
  }

  // Admin overview of all spaces (personal + team-library + custom)
  if (action === 'admin/spaces' && req.method === 'GET') {
    if (user.role !== 'admin') throw new HttpError(403, 'permission_denied', '只有管理员可以查看全部空间');
    const [usersRes, spacesRes, docsRes, assetsRes, membersRes] = await Promise.all([
      db.prepare('SELECT id, login, name, role, disabled FROM users ORDER BY id').all(),
      db.prepare('SELECT id, name, owner, created FROM fq_cloud_spaces ORDER BY created, id').all(),
      db
        .prepare('SELECT space, tool, COUNT(*) AS n FROM fq_cloud_docs WHERE deleted = 0 GROUP BY space, tool')
        .all(),
      db
        .prepare('SELECT space, COUNT(*) AS n, COALESCE(SUM(size), 0) AS bytes FROM fq_cloud_assets GROUP BY space')
        .all(),
      db
        .prepare(
          'SELECT m.space, u.id AS userId, u.login, u.name, m.permission FROM fq_cloud_members m JOIN users u ON u.id = m.user_id'
        )
        .all(),
    ]);

    const userMap = new Map((usersRes.results || []).map((u) => [u.id, u]));
    const docCounts = new Map();
    for (const r of docsRes.results || []) {
      const m = docCounts.get(r.space) || { plan: 0, offer: 0, wx: 0, prefs: 0 };
      m[r.tool] = r.n;
      docCounts.set(r.space, m);
    }
    const assetStats = new Map((assetsRes.results || []).map((r) => [r.space, { count: r.n, bytes: r.bytes }]));
    const memberMap = new Map();
    for (const r of membersRes.results || []) {
      const arr = memberMap.get(r.space) || [];
      arr.push({ userId: r.userId, login: r.login, name: r.name || '', permission: r.permission });
      memberMap.set(r.space, arr);
    }

    const list = [
      {
        id: SHARED_SPACE_ID,
        name: '共享办公区',
        kind: 'shared',
        owner: null,
        docs: docCounts.get(SHARED_SPACE_ID) || { plan: 0, offer: 0, wx: 0, prefs: 0 },
        assets: assetStats.get(SHARED_SPACE_ID) || { count: 0, bytes: 0 },
        members: memberMap.get(SHARED_SPACE_ID) || [],
      },
    ];

    const seen = new Set([SHARED_SPACE_ID]);
    for (const s of spacesRes.results || []) {
      seen.add(s.id);
      const owner = userMap.get(s.owner);
      list.push({
        id: s.id,
        name: s.name,
        kind: s.id.startsWith('personal-') ? 'personal' : 'custom',
        owner: owner ? { id: owner.id, login: owner.login, name: owner.name || '', disabled: !!owner.disabled } : { id: s.owner, login: '#' + s.owner, name: '' },
        created: s.created,
        docs: docCounts.get(s.id) || { plan: 0, offer: 0, wx: 0, prefs: 0 },
        assets: assetStats.get(s.id) || { count: 0, bytes: 0 },
        members: memberMap.get(s.id) || [],
      });
    }

    // Include users who haven't opened a tool yet (virtual personal space entry)
    for (const u of usersRes.results || []) {
      const pid = personalSpaceId(u.id);
      if (seen.has(pid)) continue;
      list.push({
        id: pid,
        name: (u.name || u.login) + ' 的个人工作空间',
        kind: 'personal',
        owner: { id: u.id, login: u.login, name: u.name || '', disabled: !!u.disabled },
        created: null,
        docs: docCounts.get(pid) || { plan: 0, offer: 0, wx: 0, prefs: 0 },
        assets: assetStats.get(pid) || { count: 0, bytes: 0 },
        members: memberMap.get(pid) || [],
      });
    }

    return json({ spaces: list });
  }

  // List spaces available to the current user
  if (action === 'spaces' && req.method === 'GET') {
    const myPersonalId = await ensurePersonalSpace(db, user);
    const [ownAndMemberRes, sharedPerm] = await Promise.all([
      db
        .prepare(
          `SELECT s.id, s.name, s.owner, s.created,
                  CASE WHEN s.owner = ?1 THEN 'owner' ELSE m.permission END AS permission
           FROM fq_cloud_spaces s
           LEFT JOIN fq_cloud_members m ON m.space = s.id AND m.user_id = ?1
           WHERE s.owner = ?1 OR m.user_id = ?1
           ORDER BY s.created, s.id`
        )
        .bind(user.id)
        .all(),
      sharedPermission(db, user),
    ]);

    const rows = ownAndMemberRes.results || [];
    const personalRow = rows.find((r) => r.id === myPersonalId);
    const personalSpace = {
      id: myPersonalId,
      name: personalRow?.name || (user.name || user.login) + ' 的个人工作空间',
      kind: 'personal',
      owner: user.id,
      permission: user.role === 'viewer' ? 'read' : 'owner',
    };
    const sharedSpace = {
      id: SHARED_SPACE_ID,
      name: '共享办公区',
      kind: 'shared',
      owner: 0,
      permission: sharedPerm,
    };
    const otherSpaces = rows
      .filter((r) => r.id !== myPersonalId && r.id !== SHARED_SPACE_ID)
      .map((r) => ({
        id: r.id,
        name: r.name,
        kind: r.id.startsWith('personal-') ? 'personal' : 'custom',
        owner: r.owner,
        permission: user.role === 'viewer' ? 'read' : user.role === 'admin' ? 'owner' : r.permission,
      }));

    // Admin also gets quick access to all other spaces in `adminSpaces`
    let adminSpaces = [];
    if (user.role === 'admin') {
      const allRes = await db
        .prepare('SELECT id, name, owner FROM fq_cloud_spaces WHERE id != ?1 AND id != ?2 ORDER BY created, id')
        .bind(myPersonalId, SHARED_SPACE_ID)
        .all();
      const listed = new Set(otherSpaces.map((x) => x.id));
      adminSpaces = (allRes.results || [])
        .filter((r) => !listed.has(r.id))
        .map((r) => ({
          id: r.id,
          name: r.name,
          kind: r.id.startsWith('personal-') ? 'personal' : 'custom',
          owner: r.owner,
          permission: 'owner',
        }));
    }

    return json({
      user: { id: user.id, login: user.login, name: user.name, role: user.role },
      defaultSpace: SHARED_SPACE_ID,
      shared: SHARED_SPACE_ID,
      personal: myPersonalId,
      spaces: [sharedSpace, personalSpace, ...otherSpaces],
      adminSpaces,
      legacySpaces: otherSpaces,
      storage: !!env.MEDIA,
    });
  }

  // Create a custom shared space
  if (action === 'spaces' && req.method === 'POST') {
    if (!['admin', 'editor'].includes(user.role)) {
      throw new HttpError(403, 'permission_denied', '只读账号不能新建协作空间');
    }
    const b = await readJsonBody(req, 4000);
    const name = String(b.name || '').trim().slice(0, 50);
    if (!name) throw new HttpError(400, 'bad_name', '请填写空间名称');
    const id = 'space-' + crypto.randomUUID().slice(0, 12);
    await db
      .prepare('INSERT INTO fq_cloud_spaces (id, name, owner, created) VALUES (?1, ?2, ?3, ?4)')
      .bind(id, name, user.id, Date.now())
      .run();
    await db.batch(bumpStatements(env, user.login, 'space-add', 'spaces', id));
    return json({ id, name, kind: 'custom', owner: user.id, permission: 'owner' }, 201);
  }

  // Copy a document (and its referenced R2 assets) between spaces
  if (action === 'copy' && req.method === 'POST') {
    if (!env.MEDIA) throw new HttpError(503, 'storage_missing', '请先在 Cloudflare 绑定 R2 存储 MEDIA');
    const b = await readJsonBody(req, 8000);
    const fromSpace = cloudId(b.fromSpace);
    const toSpace = cloudId(b.toSpace);
    const tool = cloudTool(b.tool);
    const id = cloudId(b.id);
    if (tool === 'prefs') throw new HttpError(400, 'bad_tool', '同步设置请使用 sync-prefs 接口');
    await cloudAccess(db, fromSpace, user, false, false);
    await cloudAccess(db, toSpace, user, true, false);
    const result = await copyDocumentWithAssets(db, env.MEDIA, fromSpace, toSpace, tool, id, user, b.newId);
    return json({ ok: true, space: toSpace, tool, ...result });
  }

  // Sync brand/library prefs from one space (e.g. team-library) to another (e.g. personal space)
  if (action === 'sync-prefs' && req.method === 'POST') {
    if (!env.MEDIA) throw new HttpError(503, 'storage_missing', '请先在 Cloudflare 绑定 R2 存储 MEDIA');
    const b = await readJsonBody(req, 4000);
    const fromSpace = cloudId(b.fromSpace || SHARED_SPACE_ID);
    const toSpace = cloudId(b.toSpace || personalSpaceId(user.id));
    if (fromSpace === toSpace) throw new HttpError(400, 'same_space', '来源与目标空间相同');
    await cloudAccess(db, fromSpace, user, false, false);
    await cloudAccess(db, toSpace, user, true, false);
    const rows =
      (
        await db
          .prepare("SELECT id, data FROM fq_cloud_docs WHERE space = ?1 AND tool = 'prefs' AND deleted = 0")
          .bind(fromSpace)
          .all()
      ).results || [];
    let synced = 0;
    for (const r of rows) {
      const data = await cloudDecode(r.data, env.MEDIA, fromSpace, 'prefs');
      const cur = await db
        .prepare("SELECT version FROM fq_cloud_docs WHERE space = ?1 AND tool = 'prefs' AND id = ?2")
        .bind(toSpace, r.id)
        .first();
      await cloudSave(db, toSpace, 'prefs', r.id, data, cur ? cur.version : 0, user, 0, crypto.randomUUID(), env.MEDIA);
      synced++;
    }
    return json({ ok: true, synced });
  }

  const space = cloudId(url.searchParams.get('space'));
  const access = await cloudAccess(
    db,
    space,
    user,
    req.method !== 'GET' && req.method !== 'HEAD',
    action === 'members'
  );

  // Rename space
  if (action === 'space' && req.method === 'PATCH') {
    if (space === SHARED_SPACE_ID) throw new HttpError(400, 'immutable', '团队共享库名称不可修改');
    if (access.permission !== 'owner') throw new HttpError(403, 'permission_denied', '只有空间所有者或管理员可以重命名');
    const b = await readJsonBody(req, 4000);
    const name = String(b.name || '').trim().slice(0, 50);
    if (!name) throw new HttpError(400, 'bad_name', '空间名称不能为空');
    await db.prepare('UPDATE fq_cloud_spaces SET name = ?1 WHERE id = ?2').bind(name, space).run();
    return json({ ok: true, id: space, name });
  }

  // Manage space members & per-space permissions
  if (action === 'members') {
    if (access.permission !== 'owner') {
      throw new HttpError(403, 'permission_denied', '只有空间所有者或管理员可以查看和管理成员');
    }
    if (req.method === 'GET') {
      const rows = await db
        .prepare(
          'SELECT u.id, u.login, u.name, u.role, m.permission FROM fq_cloud_members m JOIN users u ON u.id = m.user_id WHERE m.space = ?1 ORDER BY u.login'
        )
        .bind(space)
        .all();
      return json({ members: rows.results || [] });
    }
    const b = await readJsonBody(req, 4000);
    const login = normLogin(b.login);
    const target = await db.prepare('SELECT id, role FROM users WHERE login = ?1 AND disabled = 0').bind(login).first();
    if (!target || target.id === access.owner) {
      throw new HttpError(400, 'member', '找不到可添加的成员，或该账号已是空间所有者');
    }
    if (req.method === 'DELETE') {
      await db.prepare('DELETE FROM fq_cloud_members WHERE space = ?1 AND user_id = ?2').bind(space, target.id).run();
      return json({ ok: true });
    }
    if (req.method !== 'POST') throw new HttpError(405, 'method', '不支持的操作');
    if (!['read', 'write'].includes(b.permission)) throw new HttpError(400, 'permission', '权限无效');
    await db
      .prepare(
        'INSERT INTO fq_cloud_members (space, user_id, permission) VALUES (?1, ?2, ?3) ON CONFLICT(space, user_id) DO UPDATE SET permission = excluded.permission'
      )
      .bind(space, target.id, b.permission)
      .run();
    return json({ ok: true });
  }

  const tool = cloudTool(url.searchParams.get('tool'));
  if (action === 'stamp' && req.method === 'GET') {
    return json(
      await db
        .prepare('SELECT COUNT(*) AS n, COALESCE(SUM(version),0) AS v FROM fq_cloud_docs WHERE space=? AND tool=?')
        .bind(space, tool)
        .first()
    );
  }
  if (action === 'docs' && req.method === 'GET') {
    const after = url.searchParams.get('after') || '';
    if (after) cloudId(after);
    const rows =
      (
        await db
          .prepare(
            'SELECT id,data,version,deleted,updated,by_user,last_op FROM fq_cloud_docs WHERE space=? AND tool=? AND id>? ORDER BY id LIMIT 100'
          )
          .bind(space, tool, after)
          .all()
      ).results || [];
    return json({
      docs: await Promise.all(rows.map(async (r) => ({ ...r, data: await cloudDecode(r.data, env.MEDIA, space, tool) }))),
      next: rows.length === 100 ? rows.at(-1).id : null,
    });
  }
  if (action === 'assets' && req.method === 'GET') {
    const after = url.searchParams.get('after') || '';
    if (after) cloudId(after);
    const rows =
      (
        await db
          .prepare('SELECT id,type,encoding,size FROM fq_cloud_assets WHERE space=? AND tool=? AND id>? ORDER BY id LIMIT 200')
          .bind(space, tool, after)
          .all()
      ).results || [];
    return json({ assets: rows, next: rows.length === 200 ? rows.at(-1).id : null });
  }
  if (action === 'asset') {
    if (!env.MEDIA) throw new HttpError(503, 'storage_missing', '请在 Cloudflare 绑定 R2 存储 MEDIA');
    const id = cloudId(url.searchParams.get('id'));
    if (req.method === 'GET' || req.method === 'HEAD') {
      const meta = await db
        .prepare('SELECT * FROM fq_cloud_assets WHERE space=? AND tool=? AND id=?')
        .bind(space, tool, id)
        .first();
      const obj = meta && (await env.MEDIA.get(meta.r2key));
      if (!obj) throw new HttpError(404, 'not_found', '素材不存在');
      return new Response(req.method === 'HEAD' ? null : obj.body, {
        headers: {
          'content-type': meta.type,
          'cache-control': 'private, no-store',
          'x-content-type-options': 'nosniff',
          'content-security-policy': "default-src 'none'; sandbox",
          'content-disposition': 'inline',
        },
      });
    }
    if (req.method !== 'PUT') throw new HttpError(405, 'method', '不支持的操作');
    const bytes = await editorRead(req, 25 * 1024 * 1024);
    const type = (req.headers.get('content-type') || 'application/octet-stream').split(';')[0];
    if (
      ![
        'image/png',
        'image/jpeg',
        'image/webp',
        'image/gif',
        'application/pdf',
        'text/plain',
        'application/octet-stream',
      ].includes(type)
    ) {
      throw new HttpError(400, 'file_type', '不支持的文件类型');
    }
    const hash = toHex(await crypto.subtle.digest('SHA-256', bytes));
    const old = await db
      .prepare('SELECT hash FROM fq_cloud_assets WHERE space=? AND tool=? AND id=?')
      .bind(space, tool, id)
      .first();
    if (old) {
      if (old.hash !== hash) throw new HttpError(409, 'asset_conflict', '素材编号已存在，请为新图片使用新的编号');
      return json({ id });
    }
    await secTake(
      db,
      user,
      'cloud-upload-mb',
      secLimit(env.CLOUD_DAILY_UPLOAD_MB, 1024),
      Math.max(1, Math.ceil(bytes.byteLength / 1048576))
    );
    const key = 'cloud-v1/' + space + '/' + tool + '/' + crypto.randomUUID();
    await env.MEDIA.put(key, bytes, { httpMetadata: { contentType: type } });
    try {
      await db
        .prepare('INSERT INTO fq_cloud_assets VALUES(?,?,?,?,?,?,?,?,?)')
        .bind(
          space,
          tool,
          id,
          key,
          type,
          hash,
          bytes.byteLength,
          ['text', 'dataurl'].includes(req.headers.get('x-cloud-encoding')) ? req.headers.get('x-cloud-encoding') : 'blob',
          Date.now()
        )
        .run();
    } catch (e) {
      await env.MEDIA.delete(key);
      throw e;
    }
    return json({ id });
  }

  const id = cloudId(url.searchParams.get('id'));
  if (action === 'versions' && req.method === 'GET') {
    return json({
      versions:
        (
          await db
            .prepare(
              'SELECT v.version,v.deleted,v.updated,v.by_user,u.login AS author FROM fq_cloud_versions v LEFT JOIN users u ON u.id=v.by_user WHERE v.space=? AND v.tool=? AND v.id=? ORDER BY v.version DESC LIMIT 100'
            )
            .bind(space, tool, id)
            .all()
        ).results || [],
    });
  }
  if (action === 'version' && req.method === 'GET') {
    const row = await db
      .prepare('SELECT * FROM fq_cloud_versions WHERE space=? AND tool=? AND id=? AND version=?')
      .bind(space, tool, id, Number(url.searchParams.get('version')))
      .first();
    if (!row) throw new HttpError(404, 'not_found', '版本不存在');
    return json({ ...row, data: await cloudDecode(row.data, env.MEDIA, space, tool) });
  }
  if (action === 'doc') {
    const row = await db
      .prepare('SELECT * FROM fq_cloud_docs WHERE space=? AND tool=? AND id=?')
      .bind(space, tool, id)
      .first();
    if (req.method === 'GET') {
      if (!row) throw new HttpError(404, 'not_found', '资料不存在');
      return json({ ...row, data: await cloudDecode(row.data, env.MEDIA, space, tool) });
    }
    if (req.method === 'PUT') {
      const b = await readJsonBody(req, 1600000);
      if (!b.data || typeof b.data !== 'object' || (tool !== 'prefs' && b.data.id !== id)) {
        throw new HttpError(400, 'data', '文档格式无效');
      }
      return json(await cloudSave(db, space, tool, id, b.data, b.base, user, 0, b.op || null, env.MEDIA));
    }
    if (req.method === 'DELETE') {
      if (!row) throw new HttpError(404, 'not_found', '资料不存在');
      const b = await readJsonBody(req, 4000);
      return json(
        await cloudSave(db, space, tool, id, await cloudDecode(row.data, env.MEDIA, space, tool), b.base, user, 1, b.op || null, env.MEDIA)
      );
    }
  }
  throw new HttpError(404, 'not_found', '接口不存在');
}
