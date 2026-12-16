import {
  COOKIE,
  FAIL_LIMIT,
  FAIL_LIMIT_IP,
  FAIL_WINDOW,
  HttpError,
  LOGIN_RE,
  PBKDF2_ITER,
  RENEW_MS,
  ROLES,
  SESSION_MS,
  body,
  checkNewPassword,
  cookieValue,
  generatePassword,
  guardWrite,
  hashPassword,
  json,
  newPasswordRecord,
  normLogin,
  randomBytes,
  sameString,
  sha256hex,
  toHex,
} from './http.js';
import { bumpStatements, ensureSchema } from './schema.js';
import { viewerDailyLimit } from './security.js';
import { getReqProviderStatus } from '../req-provider/index.js';

export function sessionCookie(token, url, maxAgeSec) {
  const secure = url.protocol === 'https:' ? '; Secure' : '';
  return `${COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAgeSec}${secure}`;
}

export async function sessionUser(request, env, ctx) {
  const token = cookieValue(request, COOKIE);
  if (!token || token.length > 100) return null;
  await ensureSchema(env);
  const th = await sha256hex(token);
  const now = Date.now();
  const row = await env.DB.prepare(
    'SELECT u.id, u.login, u.name, u.role, u.must_change, s.expires_at FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ?1 AND s.expires_at > ?2 AND u.disabled = 0'
  )
    .bind(th, now)
    .first();
  if (!row) return null;
  if (row.expires_at - now < SESSION_MS - RENEW_MS) {
    const p = env.DB.prepare('UPDATE sessions SET expires_at = ?1 WHERE token_hash = ?2')
      .bind(now + SESSION_MS, th)
      .run();
    if (ctx && ctx.waitUntil) ctx.waitUntil(p);
    else await p;
  }
  return {
    id: row.id,
    login: row.login,
    name: row.name || '',
    role: row.role,
    mustChange: !!row.must_change,
    tokenHash: th,
  };
}

export async function startSession(env, userId, url) {
  const token = toHex(randomBytes(32));
  const now = Date.now();
  await env.DB.batch([
    env.DB.prepare('INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES (?1, ?2, ?3, ?4)').bind(
      await sha256hex(token),
      userId,
      now,
      now + SESSION_MS
    ),
    env.DB.prepare('UPDATE users SET last_login = ?1 WHERE id = ?2').bind(now, userId),
    env.DB.prepare('DELETE FROM sessions WHERE expires_at < ?1').bind(now),
  ]);
  return sessionCookie(token, url, Math.floor(SESSION_MS / 1000));
}

async function lockedUntil(env, keys) {
  const now = Date.now();
  let until = 0;
  for (const k of keys) {
    const r = await env.DB.prepare('SELECT locked_until FROM login_fail WHERE k = ?1').bind(k).first();
    if (r && r.locked_until > now) until = Math.max(until, r.locked_until);
  }
  return until;
}

async function recordFailure(env, entries) {
  const now = Date.now();
  for (const [k, limit] of entries) {
    await env.DB.prepare(
      `INSERT INTO login_fail (k, n, first_at, locked_until) VALUES (?1, 1, ?2, 0)
       ON CONFLICT(k) DO UPDATE SET
         n = CASE WHEN login_fail.first_at < ?3 THEN 1 ELSE login_fail.n + 1 END,
         first_at = CASE WHEN login_fail.first_at < ?3 THEN ?2 ELSE login_fail.first_at END,
         locked_until = CASE WHEN login_fail.first_at >= ?3 AND login_fail.n + 1 >= ?4 THEN ?2 + ?5 ELSE login_fail.locked_until END`
    )
      .bind(k, now, now - FAIL_WINDOW, limit, FAIL_WINDOW)
      .run();
  }
}

export function publicUser(u) {
  return {
    id: u.id,
    login: u.login,
    name: u.name || '',
    role: u.role,
    disabled: !!u.disabled,
    mustChange: !!u.must_change,
    createdAt: u.created_at,
    lastLogin: u.last_login || null,
  };
}

export async function handleCoreApi(request, env, ctx, url) {
  const path = url.pathname.replace(/^\/api\//, '');
  const m = request.method;
  if (m !== 'GET' && m !== 'HEAD') guardWrite(request, url);
  await ensureSchema(env);

  if (path === 'auth/status' && m === 'GET') {
    const r = await env.DB.prepare('SELECT COUNT(*) AS n FROM users').first();
    return json({ setupNeeded: !r || r.n === 0, setupEnabled: !!env.SETUP_CODE });
  }

  if (path === 'auth/setup' && m === 'POST') {
    const b = await body(request);
    const r = await env.DB.prepare('SELECT COUNT(*) AS n FROM users').first();
    if (r && r.n > 0) throw new HttpError(409, 'already_set_up', '管理员账号已经创建过了，请直接登录。');
    if (!env.SETUP_CODE) {
      throw new HttpError(503, 'not_configured', '还没有设置 SETUP_CODE，请先在 Cloudflare 后台添加这个变量。');
    }
    if (await lockedUntil(env, ['setup'])) {
      throw new HttpError(429, 'locked', '尝试次数过多，请 15 分钟后再试。');
    }
    if (!sameString(String(b.code || '').trim(), String(env.SETUP_CODE).trim())) {
      await recordFailure(env, [['setup', FAIL_LIMIT]]);
      throw new HttpError(403, 'bad_code', '设置码不对。');
    }
    const login = normLogin(b.login);
    if (!LOGIN_RE.test(login)) {
      throw new HttpError(400, 'bad_login', '账号只能用字母、数字和 @ . _ - +，2–64 位。');
    }
    checkNewPassword(b.password);
    const rec = await newPasswordRecord(b.password);
    const ins = await env.DB.prepare(
      "INSERT INTO users (login, name, role, salt, hash, iter, must_change, created_at) VALUES (?1, ?2, 'admin', ?3, ?4, ?5, 0, ?6)"
    )
      .bind(login, String(b.name || '').slice(0, 40), rec.salt, rec.hash, rec.iter, Date.now())
      .run();
    const cookie = await startSession(env, ins.meta.last_row_id, url);
    return json({ ok: true }, 200, { 'set-cookie': cookie });
  }

  if (path === 'auth/login' && m === 'POST') {
    const b = await body(request);
    const login = normLogin(b.login);
    const ip = request.headers.get('cf-connecting-ip') || 'local';
    const keys = ['u:' + login, 'ip:' + ip];
    if (await lockedUntil(env, keys)) {
      throw new HttpError(429, 'locked', '尝试次数过多，请 15 分钟后再试。');
    }
    const u = LOGIN_RE.test(login)
      ? await env.DB.prepare('SELECT * FROM users WHERE login = ?1').bind(login).first()
      : null;
    const pw = String(b.password || '');
    const salt = u ? u.salt : 'AAAAAAAAAAAAAAAAAAAAAA==';
    const hash = await hashPassword(pw, salt, u ? u.iter : PBKDF2_ITER);
    if (!u || u.disabled || !sameString(hash, u.hash)) {
      await recordFailure(env, [
        [keys[0], FAIL_LIMIT],
        [keys[1], FAIL_LIMIT_IP],
      ]);
      throw new HttpError(
        401,
        'bad_credentials',
        u && u.disabled ? '这个账号已停用，请联系管理员。' : '账号或密码不对。'
      );
    }
    await env.DB.prepare('DELETE FROM login_fail WHERE k = ?1').bind('u:' + login).run();
    const cookie = await startSession(env, u.id, url);
    return json({ ok: true, mustChange: !!u.must_change }, 200, { 'set-cookie': cookie });
  }

  if (path === 'auth/logout' && m === 'POST') {
    const token = cookieValue(request, COOKIE);
    if (token) {
      await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?1').bind(await sha256hex(token)).run();
    }
    return json({ ok: true }, 200, { 'set-cookie': sessionCookie('', url, 0) });
  }

  const me = await sessionUser(request, env, ctx);
  if (!me) throw new HttpError(401, 'unauthenticated', '请先登录。');
  const canWrite = me.role === 'admin' || me.role === 'editor';
  const isAdmin = me.role === 'admin';

  if (path === 'me' && m === 'GET') {
    return json({
      id: me.id,
      email: me.login,
      login: me.login,
      name: me.name,
      role: me.role,
      canWrite,
      mustChange: me.mustChange,
      reqProvider: getReqProviderStatus(env),
    });
  }

  if (path === 'auth/password' && m === 'POST') {
    const b = await body(request);
    checkNewPassword(b.newPassword);
    if (!me.mustChange) {
      const u = await env.DB.prepare('SELECT salt, hash, iter FROM users WHERE id = ?1').bind(me.id).first();
      const h = await hashPassword(String(b.oldPassword || ''), u.salt, u.iter);
      if (!sameString(h, u.hash)) throw new HttpError(403, 'bad_password', '原密码不对。');
    }
    const rec = await newPasswordRecord(b.newPassword);
    await env.DB.batch([
      env.DB.prepare('UPDATE users SET salt = ?1, hash = ?2, iter = ?3, must_change = 0 WHERE id = ?4').bind(
        rec.salt,
        rec.hash,
        rec.iter,
        me.id
      ),
      env.DB.prepare('DELETE FROM sessions WHERE user_id = ?1 AND token_hash != ?2').bind(me.id, me.tokenHash),
    ]);
    return json({ ok: true });
  }

  if (me.mustChange) throw new HttpError(403, 'password_change_required', '请先修改初始密码。');

  if (path.startsWith('users')) {
    if (!isAdmin) throw new HttpError(403, 'permission_denied', '只有管理员可以管理成员。');
    if (path === 'users' && m === 'GET') {
      const rows = await env.DB.prepare(
        "SELECT id, login, name, role, disabled, must_change, created_at, last_login FROM users ORDER BY role = 'admin' DESC, role = 'editor' DESC, login"
      ).all();
      return json({ users: (rows.results || []).map(publicUser), me: me.id });
    }
    const b = m === 'POST' ? await body(request) : {};
    if (path === 'users' && m === 'POST') {
      const login = normLogin(b.login);
      if (!LOGIN_RE.test(login)) {
        throw new HttpError(400, 'bad_login', '账号只能用字母、数字和 @ . _ - +，2–64 位。');
      }
      const role = ROLES.has(b.role) ? b.role : 'viewer';
      const exists = await env.DB.prepare('SELECT id FROM users WHERE login = ?1').bind(login).first();
      if (exists) throw new HttpError(409, 'exists', '这个账号已经存在。');
      const password = generatePassword();
      const rec = await newPasswordRecord(password);
      await env.DB.prepare(
        'INSERT INTO users (login, name, role, salt, hash, iter, must_change, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, 1, ?7)'
      )
        .bind(login, String(b.name || '').slice(0, 40), role, rec.salt, rec.hash, rec.iter, Date.now())
        .run();
      await env.DB.batch(bumpStatements(env, me.login, 'user-add', 'users', login));
      return json({ ok: true, login, password });
    }
    if (path === 'users/update' && m === 'POST') {
      const id = Number(b.id);
      const u = await env.DB.prepare('SELECT * FROM users WHERE id = ?1').bind(id).first();
      if (!u) throw new HttpError(404, 'not_found', '没有这个账号。');
      const self = u.id === me.id;
      const stmts = [];
      let password = null;
      const ops = [];
      if (b.name != null) {
        stmts.push(env.DB.prepare('UPDATE users SET name = ?1 WHERE id = ?2').bind(String(b.name).slice(0, 40), id));
        ops.push('name');
      }
      if (b.role != null) {
        if (!ROLES.has(b.role)) throw new HttpError(400, 'bad_request', '角色不对。');
        if (self && b.role !== 'admin') throw new HttpError(400, 'self', '不能修改自己的管理员身份。');
        stmts.push(env.DB.prepare('UPDATE users SET role = ?1 WHERE id = ?2').bind(b.role, id));
        ops.push('role');
      }
      if (b.disabled != null) {
        if (self) throw new HttpError(400, 'self', '不能停用自己的账号。');
        stmts.push(env.DB.prepare('UPDATE users SET disabled = ?1 WHERE id = ?2').bind(b.disabled ? 1 : 0, id));
        if (b.disabled) stmts.push(env.DB.prepare('DELETE FROM sessions WHERE user_id = ?1').bind(id));
        ops.push(b.disabled ? 'disable' : 'enable');
      }
      if (b.resetPassword) {
        if (self) throw new HttpError(400, 'self', '修改自己的密码请用「修改密码」。');
        password = generatePassword();
        const rec = await newPasswordRecord(password);
        stmts.push(
          env.DB.prepare('UPDATE users SET salt = ?1, hash = ?2, iter = ?3, must_change = 1 WHERE id = ?4').bind(
            rec.salt,
            rec.hash,
            rec.iter,
            id
          )
        );
        stmts.push(env.DB.prepare('DELETE FROM sessions WHERE user_id = ?1').bind(id));
        ops.push('reset');
      }
      if (!stmts.length) throw new HttpError(400, 'bad_request', '没有要修改的内容。');
      await env.DB.batch(stmts.concat(bumpStatements(env, me.login, 'user-' + ops.join('+'), 'users', u.login)));
      return json({ ok: true, password });
    }
    if (path === 'users/delete' && m === 'POST') {
      const id = Number(b.id);
      if (id === me.id) throw new HttpError(400, 'self', '不能删除自己的账号。');
      const u = await env.DB.prepare('SELECT login FROM users WHERE id = ?1').bind(id).first();
      if (!u) throw new HttpError(404, 'not_found', '没有这个账号。');
      await env.DB.batch([
        env.DB.prepare('DELETE FROM sessions WHERE user_id = ?1').bind(id),
        env.DB.prepare('DELETE FROM users WHERE id = ?1').bind(id),
        ...bumpStatements(env, me.login, 'user-delete', 'users', u.login),
      ]);
      return json({ ok: true });
    }
    throw new HttpError(404, 'not_found', '没有这个接口。');
  }

  if (path === 'log' && m === 'GET') {
    if (!isAdmin) throw new HttpError(403, 'permission_denied', '只有管理员可以查看修改记录。');
    const limit = Math.max(1, Math.min(500, Number(url.searchParams.get('limit')) || 100));
    const rows = await env.DB.prepare('SELECT ts, email, op, col, id FROM changes ORDER BY ts DESC LIMIT ?1')
      .bind(limit)
      .all();
    return json({ changes: rows.results || [] });
  }

  if (path === 'reads' && m === 'GET') {
    if (!isAdmin) throw new HttpError(403, 'permission_denied', '只有管理员可以查看浏览记录。');
    const rlimit = Math.max(1, Math.min(500, Number(url.searchParams.get('limit')) || 100));
    const [reads, usage] = await Promise.all([
      env.DB.prepare('SELECT ts, login, op, col, id, n FROM read_log ORDER BY ts DESC LIMIT ?1').bind(rlimit).all(),
      env.DB.prepare('SELECT day, login, n FROM read_usage ORDER BY day DESC, n DESC LIMIT 100').all(),
    ]);
    return json({ reads: reads.results || [], usage: usage.results || [], dailyLimit: viewerDailyLimit(env) });
  }

  throw new HttpError(404, 'not_found', '没有这个接口。');
}
