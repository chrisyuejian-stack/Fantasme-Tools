import { HttpError } from './http.js';

const secReady = new WeakMap();

export function secOn(value) {
  return value === true || String(value || '').trim().toLowerCase() === 'true';
}

export function secLimit(value, fallback, max = 100000) {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? Math.min(n, max) : fallback;
}

export function viewerDay() {
  return new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10);
}

export function viewerDailyLimit(env) {
  const n = Number(env.VIEWER_DAILY_READS);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 3000;
}

export function viewerWatermark(me) {
  const label = (me.name ? me.name + ' · ' : '') + me.login + ' · ' + viewerDay();
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='260' height='180'><text x='30' y='110' transform='rotate(-22 130 90)' font-family='sans-serif' font-size='15' fill='black'>${label.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</text></svg>`;
  return `<style>body::after{content:"";position:fixed;inset:0;z-index:2147483000;pointer-events:none;opacity:.06;background:url("data:image/svg+xml,${encodeURIComponent(svg)}");}</style>`;
}

export function secSchema(db) {
  if (!secReady.has(db)) {
    secReady.set(
      db,
      db
        .batch([
          db.prepare('CREATE TABLE IF NOT EXISTS fq_security_usage (bucket TEXT NOT NULL, subject TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY(bucket, subject))'),
        ])
        .catch((e) => {
          secReady.delete(db);
          throw e;
        })
    );
  }
  return secReady.get(db);
}

export function secManagers(env, user) {
  return (
    user.role === 'admin' ||
    (user.role === 'editor' &&
      String(env.RULE_MANAGER_ROLES || 'admin')
        .split(',')
        .map((x) => x.trim())
        .includes('editor'))
  );
}

export async function secTake(db, user, kind, limit, cost = 1, period = 'day') {
  if (!(cost > 0)) return;
  await secSchema(db);
  const now = Date.now();
  const bucket = kind + ':' + (period === 'minute' ? Math.floor(now / 60000) : viewerDay());
  const r = await db
    .prepare(
      'INSERT INTO fq_security_usage (bucket,subject,n) SELECT ?1,?2,?3 WHERE ?3 <= ?4 ON CONFLICT(bucket,subject) DO UPDATE SET n=fq_security_usage.n+excluded.n WHERE fq_security_usage.n+excluded.n <= ?4 RETURNING n'
    )
    .bind(bucket, String(user.id || user.login), cost, limit)
    .first();
  if (!r) throw new HttpError(429, 'usage_limit', '操作已达使用上限，请稍后重试。');
}

export async function secEngineRate(env, user) {
  if (user.role !== 'viewer') return;
  await secTake(env.DB, user, 'engine-minute', secLimit(env.VIEWER_ENGINE_PER_MINUTE, 90), 1, 'minute');
  await secTake(env.DB, user, 'engine-day', secLimit(env.VIEWER_ENGINE_DAILY, 1500));
}

export async function secRead(env, user, op, col, id, n) {
  if (user.role !== 'viewer') return;
  n = Math.max(1, Number(n) || 0);
  await secTake(env.DB, user, 'read-minute', secLimit(env.VIEWER_READS_PER_MINUTE, 60), 1, 'minute');
  await secSchema(env.DB);
  const ts = Date.now();
  const out = await env.DB.batch([
    env.DB.prepare(
      'INSERT INTO read_usage (day,login,n) SELECT ?1,?2,?3 WHERE ?3 <= ?4 ON CONFLICT(day,login) DO UPDATE SET n=read_usage.n+excluded.n WHERE read_usage.n+excluded.n <= ?4'
    ).bind(viewerDay(), user.login || user.id, n, viewerDailyLimit(env)),
    env.DB.prepare(
      'INSERT INTO read_log (ts,login,op,col,id,n) SELECT ?1,?2,?3,?4,?5,?6 WHERE changes() > 0'
    ).bind(ts, user.login || user.id, op, col, id || '', n),
    env.DB.prepare('DELETE FROM read_log WHERE ts < ?').bind(ts - 180 * 86400000),
  ]);
  if (!out[0]?.meta?.changes) {
    throw new HttpError(429, 'read_limit', '今日浏览量已达上限，请明天再看，或联系管理员提升额度。');
  }
}

export function secFields(o, keys) {
  const out = {};
  for (const k of keys) if (Object.hasOwn(o || {}, k)) out[k] = o[k];
  return out;
}
