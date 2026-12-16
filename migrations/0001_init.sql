-- 枫琴工具站 v7.0 D1 数据库结构参考（与线上 v6.2 表名完全兼容）
-- 说明：Worker 启动时会自动以 CREATE TABLE IF NOT EXISTS 幂等建表，
-- 不会删除或修改已有表（包括旧版遗留的 docs 表），可直接平滑覆盖部署。

-- 账号、会话与审计
CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT);
CREATE TABLE IF NOT EXISTS changes (ts INTEGER NOT NULL, email TEXT, op TEXT, col TEXT, id TEXT);
CREATE INDEX IF NOT EXISTS changes_ts ON changes (ts);

CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  login TEXT NOT NULL UNIQUE,
  name TEXT,
  role TEXT NOT NULL,
  salt TEXT NOT NULL,
  hash TEXT NOT NULL,
  iter INTEGER NOT NULL,
  must_change INTEGER NOT NULL DEFAULT 1,
  disabled INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  last_login INTEGER
);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_user ON sessions (user_id);

CREATE TABLE IF NOT EXISTS login_fail (
  k TEXT PRIMARY KEY,
  n INTEGER NOT NULL,
  first_at INTEGER NOT NULL,
  locked_until INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS read_log (ts INTEGER NOT NULL, login TEXT, op TEXT, col TEXT, id TEXT, n INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS read_log_ts ON read_log (ts);
CREATE TABLE IF NOT EXISTS read_usage (day TEXT NOT NULL, login TEXT NOT NULL, n INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (day, login));

-- 安全限流
CREATE TABLE IF NOT EXISTS fq_security_usage (bucket TEXT NOT NULL, subject TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (bucket, subject));

-- 多空间云端文档与 R2 素材索引（个人独立空间 + 团队共享库 + 自定义协作空间）
CREATE TABLE IF NOT EXISTS fq_cloud_spaces (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  owner INTEGER NOT NULL,
  created INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS fq_cloud_members (
  space TEXT NOT NULL,
  user_id INTEGER NOT NULL,
  permission TEXT NOT NULL,
  PRIMARY KEY (space, user_id)
);
CREATE TABLE IF NOT EXISTS fq_cloud_docs (
  space TEXT NOT NULL,
  tool TEXT NOT NULL,
  id TEXT NOT NULL,
  data TEXT NOT NULL,
  version INTEGER NOT NULL,
  deleted INTEGER NOT NULL DEFAULT 0,
  updated INTEGER NOT NULL,
  by_user INTEGER NOT NULL,
  last_op TEXT,
  PRIMARY KEY (space, tool, id)
);
CREATE INDEX IF NOT EXISTS fq_cloud_docs_update ON fq_cloud_docs (space, tool, updated);

CREATE TABLE IF NOT EXISTS fq_cloud_versions (
  space TEXT NOT NULL,
  tool TEXT NOT NULL,
  id TEXT NOT NULL,
  version INTEGER NOT NULL,
  data TEXT NOT NULL,
  deleted INTEGER NOT NULL,
  updated INTEGER NOT NULL,
  by_user INTEGER NOT NULL,
  PRIMARY KEY (space, tool, id, version)
);

CREATE TABLE IF NOT EXISTS fq_cloud_assets (
  space TEXT NOT NULL,
  tool TEXT NOT NULL,
  id TEXT NOT NULL,
  r2key TEXT NOT NULL,
  type TEXT NOT NULL,
  hash TEXT NOT NULL,
  size INTEGER NOT NULL,
  encoding TEXT NOT NULL,
  created INTEGER NOT NULL,
  PRIMARY KEY (space, tool, id)
);

-- AI 助手日志、额度、网页抓取缓存
CREATE TABLE IF NOT EXISTS fq_ai_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  at TEXT NOT NULL,
  user_id TEXT,
  kind TEXT,
  question TEXT,
  tools TEXT,
  tokens_in INTEGER,
  tokens_out INTEGER,
  ms INTEGER,
  ok INTEGER,
  detail TEXT
);
CREATE INDEX IF NOT EXISTS fq_ai_log_at ON fq_ai_log (at);

CREATE TABLE IF NOT EXISTS fq_ai_usage (
  day TEXT NOT NULL,
  user_id TEXT NOT NULL,
  kind TEXT NOT NULL,
  n INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, user_id, kind)
);

CREATE TABLE IF NOT EXISTS fq_ai_page_cache (
  url TEXT PRIMARY KEY,
  fetched_at INTEGER NOT NULL,
  status INTEGER,
  title TEXT,
  text TEXT
);

-- Studio2 设置（价目表、方案规则、公众号规则）与自有图库
CREATE TABLE IF NOT EXISTS fq_studio_settings (
  k TEXT PRIMARY KEY,
  v TEXT NOT NULL,
  updated_at INTEGER NOT NULL,
  updated_by TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS fq_studio_images (
  id TEXT PRIMARY KEY,
  r2key TEXT NOT NULL,
  title TEXT NOT NULL,
  tags TEXT NOT NULL,
  type TEXT NOT NULL,
  size INTEGER NOT NULL,
  created INTEGER NOT NULL,
  owner TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS fq_studio_images_created ON fq_studio_images (created DESC);

-- 旧版团队共享参考稿（兼容只读导入）
CREATE TABLE IF NOT EXISTS editor_shared_v54 (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL,
  owner TEXT NOT NULL,
  title TEXT NOT NULL,
  tags TEXT NOT NULL,
  summary TEXT NOT NULL,
  use_ai INTEGER NOT NULL,
  doc TEXT NOT NULL,
  preview TEXT NOT NULL,
  created INTEGER NOT NULL
);

-- 官网配置、留资、AI 线索扩展、校区/自测公开配置与访问统计（SITE_DB 或与 DB 共库）
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS leads (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at TEXT NOT NULL,
  name TEXT, contact TEXT, org TEXT, stage TEXT, direction TEXT, note TEXT,
  source TEXT, page TEXT, ip TEXT, ua TEXT,
  status TEXT NOT NULL DEFAULT 'new', remark TEXT
);
CREATE INDEX IF NOT EXISTS leads_created ON leads (created_at);
CREATE TABLE IF NOT EXISTS login_attempts (ip TEXT NOT NULL, at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS fq_lead_ext (
  lead_id INTEGER PRIMARY KEY,
  campus TEXT, question TEXT, utm TEXT, landing TEXT, referrer TEXT,
  dup_of INTEGER, ai TEXT, ai_status TEXT, ai_at TEXT, notify TEXT, notified_at TEXT,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS fq_public_settings (key TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS fq_visits (
  id TEXT PRIMARY KEY,
  source TEXT NOT NULL, path TEXT NOT NULL,
  at INTEGER NOT NULL, last_at INTEGER NOT NULL, seconds INTEGER NOT NULL DEFAULT 0,
  ip TEXT NOT NULL, country TEXT, region TEXT, city TEXT, device TEXT, referrer TEXT
);
