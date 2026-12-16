import { HttpError } from './http.js';
import { secSchema } from './security.js';

const schemaReadyByDb = new WeakMap();

export function ensureSchema(env) {
  if (!env.DB) {
    throw new HttpError(503, 'not_configured', '站点还没有绑定数据库（D1），请联系管理员。');
  }
  const db = env.DB;
  if (!schemaReadyByDb.has(db)) {
    schemaReadyByDb.set(
      db,
      db
        .batch([
          db.prepare('CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT)'),
          db.prepare('CREATE TABLE IF NOT EXISTS changes (ts INTEGER NOT NULL, email TEXT, op TEXT, col TEXT, id TEXT)'),
          db.prepare('CREATE INDEX IF NOT EXISTS changes_ts ON changes (ts)'),
          db.prepare(
            'CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY AUTOINCREMENT, login TEXT NOT NULL UNIQUE, name TEXT, role TEXT NOT NULL, salt TEXT NOT NULL, hash TEXT NOT NULL, iter INTEGER NOT NULL, must_change INTEGER NOT NULL DEFAULT 1, disabled INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL, last_login INTEGER)'
          ),
          db.prepare('CREATE TABLE IF NOT EXISTS sessions (token_hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL, created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL)'),
          db.prepare('CREATE INDEX IF NOT EXISTS sessions_user ON sessions (user_id)'),
          db.prepare('CREATE TABLE IF NOT EXISTS login_fail (k TEXT PRIMARY KEY, n INTEGER NOT NULL, first_at INTEGER NOT NULL, locked_until INTEGER NOT NULL DEFAULT 0)'),
          db.prepare('CREATE TABLE IF NOT EXISTS read_log (ts INTEGER NOT NULL, login TEXT, op TEXT, col TEXT, id TEXT, n INTEGER NOT NULL)'),
          db.prepare('CREATE INDEX IF NOT EXISTS read_log_ts ON read_log (ts)'),
          db.prepare('CREATE TABLE IF NOT EXISTS read_usage (day TEXT NOT NULL, login TEXT NOT NULL, n INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (day, login))'),
        ])
        .catch((e) => {
          schemaReadyByDb.delete(db);
          throw e;
        })
    );
  }
  return schemaReadyByDb.get(db).then(() => secSchema(db));
}

export function bumpStatements(env, who, op, col, id) {
  const ts = Date.now();
  return [
    env.DB.prepare("INSERT INTO meta (k, v) VALUES ('stamp', ?1) ON CONFLICT(k) DO UPDATE SET v = ?1").bind(String(ts)),
    env.DB.prepare('INSERT INTO changes (ts, email, op, col, id) VALUES (?1, ?2, ?3, ?4, ?5)').bind(ts, who, op, col, id),
    env.DB.prepare('DELETE FROM changes WHERE ts < ?1').bind(ts - 365 * 864e5),
  ];
}
