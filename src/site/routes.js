import {
  PBKDF2_ITER,
  cookieValue,
  hashPassword,
  normLogin,
  sameString,
} from '../core/http.js';
import { sessionUser, startSession } from '../core/auth.js';
import { fqaiConfig, fqaiModel } from '../ai/core.js';

const DEFAULT_CONFIG = {
  announcement: '2027 Fall 申请季进行中',
  links: {
    assessment: 'https://selftest.fantasmearts.com',
    application: 'https://apply.fantasmearts.com/login',
    academic: 'https://edu.fantasmearts.com/login',
  },
  hero: {
    first: 'platform',
    platform: { enabled: true, video: '', poster: '' },
    assess: { enabled: true, image: '' },
  },
  platformVideo: { src: '', poster: '' },
  platformImages: {
    act1: '',
    act2: '',
    act3: '',
    act4: '',
    scene1: '',
    scene2: '',
    ctaBg: '',
  },
  blocks: {
    stats: true,
    majors: true,
    offers: true,
    partners: true,
    events: true,
    faculty: false,
    tools: true,
    contact: true,
  },
};

const DEFAULT_CONTACT = {
  qr: '/assets/img/wecom-qr.png',
  label: '扫码添加顾问企业微信',
};

const DEFAULT_NOTIFY = {
  wecom: [],
  emails: [],
  from: '',
  fromName: '枫琴官网',
  ai: true,
  fullContact: true,
  sendDup: true,
};

const DEFAULT_CAMPUSES = {
  list: [
    {
      id: 'shanghai',
      status: 'open',
      name: '上海松江河图校区',
      short: '上海校区',
      city: '上海',
      tag: 'Shanghai',
      intro: '专业琴房、音乐制作室、理论教室与学员休息区。欢迎预约参观、试听与专业测评。',
      address: '上海市松江区顺庆路 500 号 河图公园 C 栋 6 层',
      partner: '',
      phone: '',
      email: 'Academic-affairs@fantasmearts.com',
      hours: '周二至周日 10:00–20:00（参观请提前预约）',
      transport: '',
      map: '',
      highlights: ['三角钢琴琴房', '音乐制作工作室', '理论与视唱练耳教室', '学员休息区'],
      photos: [
        { src: '/assets/img/c-sj1.webp', alt: '松江河图公园园区建筑外观', caption: '河图公园 C 栋' },
        { src: '/assets/img/c-sj0.webp', alt: '校区三角钢琴琴房', caption: '三角钢琴琴房' },
        { src: '/assets/img/c-sj2.webp', alt: '校区音乐制作工作室', caption: '音乐制作工作室' },
        { src: '/assets/img/c-sj4.webp', alt: '校区学员休息区', caption: '学员休息区' },
      ],
    },
    {
      id: 'hangzhou',
      status: 'open',
      name: '枫琴国际艺术（杭州）艺唐校区',
      short: '杭州艺唐校区',
      city: '杭州',
      tag: 'Hangzhou',
      intro: '枫琴与杭州艺唐音乐合作共建的杭州校区。三、四楼设有钢琴教室、琴房与演奏厅，一楼为接待区，另设学员寝室。欢迎预约参观、试听与专业测评。',
      address: '',
      partner: '杭州艺唐音乐',
      phone: '',
      email: 'Academic-affairs@fantasmearts.com',
      hours: '',
      transport: '',
      map: '',
      highlights: ['钢琴教室', '独立琴房', '演奏厅', '学员寝室'],
      photos: [
        { src: '/assets/img/c-hz-gate.webp', alt: '杭州艺唐校区入口', caption: '校区入口' },
        { src: '/assets/img/c-hz-hall.webp', alt: '四楼演奏厅，舞台上的三角钢琴', caption: '四楼演奏厅' },
        { src: '/assets/img/c-hz-class3.webp', alt: '三楼钢琴教室', caption: '三楼钢琴教室' },
        { src: '/assets/img/c-hz-piano3.webp', alt: '三楼独立琴房', caption: '三楼琴房' },
        { src: '/assets/img/c-hz-class4.webp', alt: '四楼教室', caption: '四楼教室' },
        { src: '/assets/img/c-hz-lobby.webp', alt: '一楼接待室', caption: '一楼接待室' },
        { src: '/assets/img/c-hz-bar.webp', alt: '四楼接待吧台与走廊', caption: '四楼接待吧台' },
        { src: '/assets/img/c-hz-dorm.webp', alt: '学员寝室', caption: '学员寝室' },
        { src: '/assets/img/c-hz-door3.webp', alt: '三楼入口', caption: '三楼入口' },
      ],
    },
    {
      id: 'shenzhen',
      status: 'soon',
      name: '深圳校区',
      short: '深圳校区',
      city: '深圳',
      tag: 'Shenzhen',
      intro: '深圳校区正在筹备中，开放后可预约参观与试听。',
      address: '',
      partner: '',
      phone: '',
      email: '',
      hours: '',
      transport: '',
      map: '',
      highlights: [],
      photos: [],
    },
  ],
};

const ADMIN_TTL_HOURS = 12;
const MAX_UPLOAD_BYTES = 95 * 1024 * 1024;
const siteSchemaReady = new WeakMap();

export function getSiteDb(env) {
  return env.SITE_DB || env.DB || null;
}

function siteJson(data, status = 200, extra = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
      ...extra,
    },
  });
}

function siteError(msg, status = 400) {
  const err = new Error(msg);
  err.publicMessage = msg;
  err.status = status;
  return err;
}

function requireSiteDb(env) {
  const db = getSiteDb(env);
  if (!db) throw siteError('尚未绑定 D1 数据库（SITE_DB 或 DB），请在 Cloudflare Pages 设置中添加。', 503);
  return db;
}

export async function ensureSiteSchema(db) {
  if (!siteSchemaReady.has(db)) {
    siteSchemaReady.set(
      db,
      db
        .batch([
          db.prepare('CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at TEXT NOT NULL)'),
          db.prepare(
            `CREATE TABLE IF NOT EXISTS leads (
              id INTEGER PRIMARY KEY AUTOINCREMENT,
              created_at TEXT NOT NULL,
              name TEXT, contact TEXT, org TEXT, stage TEXT, direction TEXT, note TEXT,
              source TEXT, page TEXT, ip TEXT, ua TEXT,
              status TEXT NOT NULL DEFAULT 'new', remark TEXT
            )`
          ),
          db.prepare('CREATE INDEX IF NOT EXISTS leads_created ON leads (created_at)'),
          db.prepare('CREATE TABLE IF NOT EXISTS login_attempts (ip TEXT NOT NULL, at INTEGER NOT NULL)'),
          db.prepare(
            'CREATE TABLE IF NOT EXISTS fq_lead_ext (lead_id INTEGER PRIMARY KEY, campus TEXT, question TEXT, utm TEXT, landing TEXT, referrer TEXT, dup_of INTEGER, ai TEXT, ai_status TEXT, ai_at TEXT, notify TEXT, notified_at TEXT, created_at TEXT NOT NULL)'
          ),
          db.prepare('CREATE TABLE IF NOT EXISTS fq_public_settings (key TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at TEXT NOT NULL)'),
          db.prepare(
            'CREATE TABLE IF NOT EXISTS fq_visits (id TEXT PRIMARY KEY, source TEXT NOT NULL, path TEXT NOT NULL, at INTEGER NOT NULL, last_at INTEGER NOT NULL, seconds INTEGER NOT NULL DEFAULT 0, ip TEXT NOT NULL, country TEXT, region TEXT, city TEXT, device TEXT, referrer TEXT)'
          ),
        ])
        .catch((e) => {
          siteSchemaReady.delete(db);
          throw e;
        })
    );
  }
  return siteSchemaReady.get(db);
}

function mergeConfig(base, raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return base;
  const out = { ...base };
  for (const k of Object.keys(base)) {
    const v = raw[k];
    if (v == null) continue;
    if (typeof base[k] === 'object' && !Array.isArray(base[k])) out[k] = mergeConfig(base[k], v);
    else if (typeof base[k] === 'boolean') out[k] = !!v;
    else if (typeof base[k] === 'string') out[k] = String(v).slice(0, 600);
  }
  return out;
}

function cleanUrl(v) {
  const s = String(v || '').trim();
  if (!s) return '';
  if (s.startsWith('/media/') || s.startsWith('/assets/') || s.startsWith('/selftest')) return s;
  try {
    const u = new URL(s);
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.toString() : '';
  } catch {
    return '';
  }
}

function clientIp(req) {
  return req.headers.get('cf-connecting-ip') || req.headers.get('x-forwarded-for') || '';
}

function detectDevice(ua) {
  const s = String(ua || '');
  if (/iPad|Tablet/i.test(s)) return '平板';
  if (/Mobile|Android|iPhone/i.test(s)) return '手机';
  return '电脑';
}

async function hmacHex(secret, msg) {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(msg));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function checkLegacyAdminCookie(req, env) {
  if (!env.ADMIN_PASSWORD) return false;
  const token = cookieValue(req, 'fq_admin');
  if (!token) return false;
  const [exp, sig] = token.split('.');
  if (!exp || !sig || Date.now() > Number(exp)) return false;
  const expected = await hmacHex('fq-session:' + env.ADMIN_PASSWORD, exp);
  return sameString(sig, expected);
}

/** Shared admin auth: accepts either unified Tools `fq_session` (admin role) OR legacy `fq_admin` cookie */
export async function checkSiteAdminAuth(req, env, ctx) {
  if (env.DB) {
    try {
      const me = await sessionUser(req, env, ctx);
      if (me && me.role === 'admin' && !me.mustChange) {
        return { authed: true, mode: 'session', user: { id: me.id, login: me.login, name: me.name, role: me.role } };
      }
    } catch (_) {}
  }
  if (await checkLegacyAdminCookie(req, env)) {
    return { authed: true, mode: 'legacy', user: { id: 0, login: 'admin', name: '管理员', role: 'admin' } };
  }
  return { authed: false, mode: null, user: null };
}

async function readSetting(db, table, key) {
  const row = await db.prepare(`SELECT value, updated_at FROM ${table} WHERE key = ?1`).bind(key).first();
  if (!row) return { value: null, updatedAt: null };
  try {
    return { value: JSON.parse(row.value), updatedAt: row.updated_at };
  } catch {
    return { value: null, updatedAt: row.updated_at };
  }
}

async function writeSetting(db, table, key, value, expectedBase) {
  if (expectedBase !== undefined) {
    const prev = await db.prepare(`SELECT updated_at FROM ${table} WHERE key = ?1`).bind(key).first();
    const cur = prev ? prev.updated_at : null;
    if (cur !== expectedBase) {
      throw siteError('其他同事刚刚修改了这项配置，请刷新后重试', 409);
    }
  }
  const now = new Date().toISOString().replace('T', ' ').slice(0, 19);
  await db
    .prepare(`INSERT INTO ${table} (key, value, updated_at) VALUES (?1, ?2, ?3) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`)
    .bind(key, JSON.stringify(value), now)
    .run();
  return now;
}

export async function loadConfig(env) {
  const db = getSiteDb(env);
  if (!db) return { ...structuredClone(DEFAULT_CONFIG), contact: { ...DEFAULT_CONTACT } };
  await ensureSiteSchema(db);
  const [cfgRow, contactRow] = await Promise.all([
    readSetting(db, 'settings', 'config'),
    readSetting(db, 'fq_public_settings', 'contact'),
  ]);
  const merged = mergeConfig(structuredClone(DEFAULT_CONFIG), cfgRow.value || {});
  const contact =
    contactRow.value && typeof contactRow.value === 'object'
      ? {
          qr: cleanUrl(contactRow.value.qr) || DEFAULT_CONTACT.qr,
          label: String(contactRow.value.label || DEFAULT_CONTACT.label).slice(0, 30),
        }
      : { ...DEFAULT_CONTACT };
  return { ...merged, contact };
}

export async function loadCampuses(env) {
  const db = getSiteDb(env);
  if (!db) return { campuses: structuredClone(DEFAULT_CAMPUSES), updatedAt: null };
  await ensureSiteSchema(db);
  const row = await readSetting(db, 'fq_public_settings', 'campuses');
  if (!row.value || !Array.isArray(row.value.list)) {
    return { campuses: structuredClone(DEFAULT_CAMPUSES), updatedAt: null };
  }
  return { campuses: row.value, updatedAt: row.updatedAt };
}

function cleanCampuses(input) {
  const arr = Array.isArray(input?.list) ? input.list : [];
  if (!arr.length) throw siteError('至少保留一个校区');
  const list = arr.slice(0, 20).map((c, idx) => ({
    id:
      String(c?.id || '')
        .toLowerCase()
        .replace(/[^a-z0-9_-]/g, '')
        .slice(0, 30) || 'campus' + (idx + 1),
    status: ['open', 'soon', 'hidden'].includes(c?.status) ? c.status : 'hidden',
    name: String(c?.name || '').trim().slice(0, 80),
    short: String(c?.short || c?.name || '').trim().slice(0, 30),
    city: String(c?.city || '').trim().slice(0, 30),
    tag: String(c?.tag || '').trim().slice(0, 40),
    intro: String(c?.intro || '').trim().slice(0, 600),
    address: String(c?.address || '').trim().slice(0, 200),
    partner: String(c?.partner || '').trim().slice(0, 80),
    phone: String(c?.phone || '').trim().slice(0, 40),
    email: String(c?.email || '').trim().slice(0, 100),
    hours: String(c?.hours || '').trim().slice(0, 100),
    transport: String(c?.transport || '').trim().slice(0, 300),
    map: cleanUrl(c?.map),
    highlights: (Array.isArray(c?.highlights) ? c.highlights : [])
      .map((x) => String(x || '').trim().slice(0, 60))
      .filter(Boolean)
      .slice(0, 12),
    photos: (Array.isArray(c?.photos) ? c.photos : [])
      .map((p) => ({
        src: cleanUrl(p?.src),
        alt: String(p?.alt || '').trim().slice(0, 120),
        caption: String(p?.caption || '').trim().slice(0, 60),
      }))
      .filter((p) => p.src)
      .slice(0, 20),
  }));
  return { list };
}

function cleanNotify(input) {
  const wecom = (Array.isArray(input?.wecom) ? input.wecom : [])
    .slice(0, 5)
    .map((w) => ({
      name: String(w?.name || '').trim().slice(0, 40) || '企业微信群',
      url: String(w?.url || '').trim().slice(0, 400),
      on: w?.on !== false,
    }))
    .filter((w) => /^https:\/\/qyapi\.weixin\.qq\.com\//.test(w.url));
  const emails = (Array.isArray(input?.emails) ? input.emails : [])
    .slice(0, 10)
    .map((m) => ({
      addr: String(m?.addr || '').trim().slice(0, 120),
      on: m?.on !== false,
    }))
    .filter((m) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(m.addr));
  return {
    wecom,
    emails,
    from: String(input?.from || '').trim().slice(0, 120),
    fromName: String(input?.fromName || '枫琴官网').trim().slice(0, 40),
    ai: input?.ai !== false,
    fullContact: input?.fullContact !== false,
    sendDup: input?.sendDup !== false,
  };
}

function maskContact(c) {
  const s = String(c || '');
  if (s.length <= 4) return s;
  return s.slice(0, 3) + '****' + s.slice(-2);
}

async function analyzeLeadAI(env, lead, ext) {
  const cfg = fqaiConfig(env);
  if (!cfg.apiKey) return { ai: null, status: 'off' };
  const sys = `你是枫琴国际艺术学院的音乐留学招生助理。根据官网提交的线索，做内部快速分拣。
返回 JSON：{"grade":"A|B|C","label":"简短标签（4-10字）","summary":"一句话概括学生/客户背景与诉求","next":"建议顾问下一步动作","questions":["首次沟通可问的问题1","问题2"],"wechat":"一段自然亲切的首条微信打招呼草稿（60-120字）"}。
A=意向明确/背景具体/紧急；B=普通咨询；C=信息很少或疑似无效。`;
  try {
    const out = await fqaiModel(cfg, {
      model: cfg.model,
      temperature: 0.3,
      thinking: { type: 'disabled' },
      max_tokens: 900,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: sys },
        { role: 'user', content: JSON.stringify({ ...lead, campus: ext?.campus, question: ext?.question }) },
      ],
    });
    const raw = out.choices?.[0]?.message?.content || '';
    const parsed = JSON.parse(raw.replace(/^\s*```(?:json)?\s*|\s*```\s*$/gi, ''));
    const ai = {
      grade: ['A', 'B', 'C'].includes(parsed.grade) ? parsed.grade : 'B',
      label: String(parsed.label || '').slice(0, 40),
      summary: String(parsed.summary || '').slice(0, 200),
      next: String(parsed.next || '').slice(0, 200),
      questions: (Array.isArray(parsed.questions) ? parsed.questions : []).slice(0, 4).map((x) => String(x || '').slice(0, 80)),
      wechat: String(parsed.wechat || '').slice(0, 400),
    };
    return { ai, status: 'ok' };
  } catch (e) {
    return { ai: null, status: 'error:' + String(e?.message || 'fail').slice(0, 80) };
  }
}

async function sendLeadNotifications(env, notifySettings, lead, ext, ai, isTest = false) {
  const results = [];
  if (!isTest && ext?.dup_of && notifySettings.sendDup === false) {
    return [{ ch: 'skip', ok: true, to: '', error: '重复提交未推送' }];
  }
  const contactShown = notifySettings.fullContact !== false ? lead.contact : maskContact(lead.contact);
  const lines = [
    isTest ? '【枫琴官网 · 测试消息】' : `【新咨询线索 #${lead.id || ''}】${ai?.grade ? ' [' + ai.grade + '级]' : ''}`,
    `姓名：${lead.name || '—'}${lead.org ? '（' + lead.org + '）' : ''}`,
    `联系：${contactShown || '—'}`,
    lead.stage || lead.direction ? `背景：${[lead.stage, lead.direction].filter(Boolean).join(' · ')}` : '',
    ext?.campus ? `意向校区：${ext.campus}` : '',
    lead.note ? `详情：${lead.note.slice(0, 380)}` : '',
    ai?.summary ? `AI 摘要：${ai.label ? ai.label + '｜' : ''}${ai.summary}` : '',
    ai?.next ? `建议下一步：${ai.next}` : '',
    `来源：${lead.source || '官网'}（${lead.page || '/'}）`,
  ].filter(Boolean);
  const text = lines.join('\n');

  for (const w of (notifySettings.wecom || []).filter((x) => x.on !== false)) {
    try {
      const r = await fetch(w.url, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ msgtype: 'text', text: { content: text } }),
        signal: AbortSignal.timeout(8000),
      });
      const j = await r.json().catch(() => ({}));
      results.push({
        ch: 'wecom',
        to: w.name,
        ok: r.ok && (j.errcode === 0 || j.errcode === undefined),
        error: r.ok && !j.errcode ? '' : j.errmsg || 'HTTP ' + r.status,
      });
    } catch (e) {
      results.push({ ch: 'wecom', to: w.name, ok: false, error: e?.message || '发送失败' });
    }
  }
  return results;
}

function relayBrandHub(env, ctx, path, payload, req, sourceHeader = 'site') {
  try {
    const rawOrigin = env && typeof env.BRAND_HUB_ORIGIN === 'string' ? env.BRAND_HUB_ORIGIN.trim() : '';
    if (rawOrigin === 'off' || rawOrigin === '0') return;
    const reqHost = req ? new URL(req.url).hostname.toLowerCase() : '';
    const isLiveHost =
      reqHost === 'fantasmearts.com' || reqHost.endsWith('.fantasmearts.com') || reqHost.endsWith('.pages.dev');
    if (!rawOrigin && !isLiveHost) return;
    const base = (rawOrigin || 'https://brand.fantasmearts.com').replace(/\/+$/, '');
    const headers = { 'content-type': 'application/json', 'x-fq-source': sourceHeader };
    if (env && env.BRAND_BRIDGE_KEY) headers['x-fq-bridge-key'] = String(env.BRAND_BRIDGE_KEY);
    const task = fetch(base + path, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
    }).catch(() => {});
    if (ctx && typeof ctx.waitUntil === 'function') ctx.waitUntil(task);
    return task;
  } catch {
    return null;
  }
}

async function processLeadAsync(env, db, leadId, lead, ext, req = null) {
  const nRow = await readSetting(db, 'settings', 'fq_notify');
  const notifyCfg = nRow.value ? cleanNotify(nRow.value) : { ...DEFAULT_NOTIFY };

  let reqHost = '';
  try {
    if (req) reqHost = new URL(req.url).hostname.toLowerCase();
  } catch {}
  const isSelftest =
    /自测|selftest/i.test(String(lead.source || '')) ||
    String(lead.page || '').startsWith('/selftest') ||
    reqHost.startsWith('selftest.');

  let ai = null;
  let aiStatus = 'off';
  if (notifyCfg.ai !== false && env.DEEPSEEK_API_KEY) {
    const res = await analyzeLeadAI(env, lead, ext);
    ai = res.ai;
    aiStatus = res.status;
  }

  const utmObj = ext && ext.utm && typeof ext.utm === 'object' ? ext.utm : {};
  const aiLine = ai?.summary ? `[AI ${ai.grade}级] ${ai.label ? ai.label + '｜' : ''}${ai.summary}` : '';
  const noteParts = [ext?.question, lead.note, aiLine].filter(Boolean);
  let hubNotified = false;
  const relayPromise = relayBrandHub(
    env,
    null,
    '/t/lead',
    {
      lead_type: isSelftest ? 'selftest_lead' : 'site_form',
      product: isSelftest ? 'selftest' : 'site',
      name: String(lead.name || '').slice(0, 80),
      contact: String(lead.contact || '').slice(0, 120),
      stage: String(lead.stage || '').slice(0, 80),
      direction: String(lead.direction || '').slice(0, 120),
      campus: String(ext?.campus || '').slice(0, 80),
      note: noteParts.join(' · ').slice(0, 500),
      utm_source: String(utmObj.utm_source || '').slice(0, 80),
      utm_medium: String(utmObj.utm_medium || '').slice(0, 80),
      utm_campaign: String(utmObj.utm_campaign || '').slice(0, 120),
      utm_content: String(utmObj.utm_content || '').slice(0, 120),
      landing: String(ext?.landing || lead.page || '/').slice(0, 240),
    },
    req,
    isSelftest ? 'selftest' : 'site'
  );
  if (relayPromise) {
    try {
      const r = await relayPromise;
      if (r && r.ok) {
        const j = await r.json().catch(() => ({}));
        if (j && j.notify_queued) hubNotified = true;
      }
    } catch {}
  }

  const notify = hubNotified
    ? [{ ch: 'wecom_hub', to: '品牌中控统一企微推送', ok: true, error: '' }]
    : await sendLeadNotifications(env, notifyCfg, lead, ext, ai, false);
  const now = new Date().toISOString().replace('T', ' ').slice(0, 19);
  await db
    .prepare('UPDATE fq_lead_ext SET ai = ?1, ai_status = ?2, ai_at = ?3, notify = ?4, notified_at = ?5 WHERE lead_id = ?6')
    .bind(ai ? JSON.stringify(ai) : null, aiStatus, now, JSON.stringify(notify), now, leadId)
    .run();
}

/* ---------- Public media streaming (/media/*) ---------- */
function mediaHeaders(obj) {
  const h = new Headers();
  obj.writeHttpMetadata(h);
  if (obj.httpEtag) h.set('etag', obj.httpEtag);
  h.set('accept-ranges', 'bytes');
  h.set('cache-control', 'public, max-age=31536000, immutable');
  h.set('x-content-type-options', 'nosniff');
  return h;
}

export async function handlePublicMedia(req, env, key) {
  if (!env.MEDIA) return new Response('未绑定 R2 存储桶', { status: 404 });
  if (!key || key.includes('..') || !key.startsWith('uploads/')) return new Response('not found', { status: 404 });
  const rangeHeader = req.headers.get('range');
  if (rangeHeader) {
    const m = /^bytes=(\d*)-(\d*)$/.exec(rangeHeader.trim());
    if (m) {
      const head = await env.MEDIA.head(key);
      if (!head) return new Response('not found', { status: 404 });
      const size = head.size;
      let start;
      let end;
      if (m[1] === '') {
        const suffixLen = parseInt(m[2], 10);
        start = Math.max(0, size - suffixLen);
        end = size - 1;
      } else {
        start = parseInt(m[1], 10);
        end = m[2] === '' ? size - 1 : Math.min(parseInt(m[2], 10), size - 1);
      }
      if (Number.isNaN(start) || start >= size || end < start) {
        return new Response(null, { status: 416, headers: { 'content-range': `bytes */${size}` } });
      }
      const obj = await env.MEDIA.get(key, { range: { offset: start, length: end - start + 1 } });
      if (!obj) return new Response('not found', { status: 404 });
      const h = mediaHeaders(obj);
      h.set('content-range', `bytes ${start}-${end}/${size}`);
      h.set('content-length', String(end - start + 1));
      return new Response(req.method === 'HEAD' ? null : obj.body, { status: 206, headers: h });
    }
  }
  const obj = await env.MEDIA.get(key);
  if (!obj) return new Response('not found', { status: 404 });
  const h = mediaHeaders(obj);
  if (obj.size != null) h.set('content-length', String(obj.size));
  return new Response(req.method === 'HEAD' ? null : obj.body, { headers: h });
}

/* ---------- Public Website & Selftest APIs ---------- */
export async function handlePublicSiteApi(req, env, ctx, url) {
  const path = url.pathname;
  try {
    if (path === '/api/config' && req.method === 'GET') {
      const cfg = await loadConfig(env);
      const host = url.hostname.toLowerCase();
      if (!/(\.pages\.dev|localhost|127\.0\.0\.1)$/.test(host)) {
        const rootDomain = host.replace(/^(www|portal|sys)\./, '');
        cfg.links = { ...cfg.links };
        if (!cfg.links.application) cfg.links.application = 'https://apply.' + rootDomain + '/login';
        if (!cfg.links.academic) cfg.links.academic = 'https://edu.' + rootDomain + '/login';
        if (!cfg.links.assessment || /fq-tools\.pages\.dev/.test(cfg.links.assessment)) {
          cfg.links.assessment = 'https://selftest.' + rootDomain + '/';
        }
      } else {
        cfg.links = { ...cfg.links };
        if (!cfg.links.assessment) cfg.links.assessment = '/selftest/';
      }
      return siteJson(cfg, 200, { 'cache-control': 'public, max-age=20' });
    }

    if (path === '/api/campuses' && req.method === 'GET') {
      const { campuses } = await loadCampuses(env);
      const list = campuses.list
        .filter((c) => c.status !== 'hidden')
        .map(({ id, status, name, short, city }) => ({ id, status, name, short, city }));
      return siteJson({ list }, 200, { 'cache-control': 'public, max-age=30' });
    }

    if (path === '/api/selftest-config' && req.method === 'GET') {
      const db = getSiteDb(env);
      if (!db) {
        return siteJson({
          contact: { qr: DEFAULT_CONTACT.qr, label: DEFAULT_CONTACT.label },
          updatedAt: null,
        });
      }
      await ensureSiteSchema(db);
      const [row, siteContactRow] = await Promise.all([
        readSetting(db, 'fq_public_settings', 'selftest_contact'),
        readSetting(db, 'fq_public_settings', 'contact'),
      ]);
      const sc = row.value && typeof row.value === 'object' ? row.value : {};
      const mc = siteContactRow.value && typeof siteContactRow.value === 'object' ? siteContactRow.value : {};
      const fallbackQr = cleanUrl(mc.qr) || DEFAULT_CONTACT.qr;
      const customQr = String(sc.qr || '').trim();
      const qr = (customQr.startsWith('data:image/') ? customQr : cleanUrl(customQr)) || fallbackQr;
      const contact = {
        qr,
        label: String(mc.label || DEFAULT_CONTACT.label).slice(0, 30),
      };
      if (sc.wechat) contact.wechat = String(sc.wechat).trim().slice(0, 100);
      if (sc.email) contact.email = String(sc.email).trim().slice(0, 200);
      if (sc.text) contact.text = String(sc.text).trim().slice(0, 1000);
      return siteJson({ contact, updatedAt: row.updatedAt || siteContactRow.updatedAt || null });
    }

    if (path === '/api/leads') {
      if (req.method !== 'POST') return siteJson({ error: 'method' }, 405);
      const db = requireSiteDb(env);
      await ensureSiteSchema(db);
      if (!(req.headers.get('content-type') || '').includes('application/json')) {
        throw siteError('格式不正确');
      }
      const p = await req.json().catch(() => ({}));
      if (p.website) return siteJson({ ok: true }); // honeypot
      const pick = (k, max) => String(p[k] || '').trim().slice(0, max);
      const lead = {
        name: pick('name', 40),
        contact: pick('contact', 60),
        org: pick('org', 80),
        stage: pick('stage', 80),
        direction: pick('direction', 80),
        note: pick('note', 1000) || pick('question', 1000),
        source: pick('source', 60) || '官网',
        page: pick('page', 120) || '/',
      };
      if (!lead.name || !lead.contact) throw siteError('请填写姓名和联系方式');
      const ip = clientIp(req);
      const recent = await db
        .prepare("SELECT COUNT(*) AS n FROM leads WHERE ip = ?1 AND created_at > datetime('now', '-10 minutes')")
        .bind(ip)
        .first();
      if (recent && recent.n >= 5) throw siteError('提交过于频繁，请稍后再试', 429);

      const dup = await db
        .prepare("SELECT id FROM leads WHERE contact = ?1 AND created_at > datetime('now', '-30 days') ORDER BY id DESC LIMIT 1")
        .bind(lead.contact)
        .first();

      const ins = await db
        .prepare(
          `INSERT INTO leads (created_at, name, contact, org, stage, direction, note, source, page, ip, ua)
           VALUES (datetime('now'), ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)`
        )
        .bind(
          lead.name,
          lead.contact,
          lead.org,
          lead.stage,
          lead.direction,
          lead.note,
          lead.source,
          lead.page,
          ip,
          (req.headers.get('user-agent') || '').slice(0, 200)
        )
        .run();

      const leadId = ins.meta.last_row_id;
      const ext = {
        campus: pick('campus', 40),
        question: pick('question', 400),
        utm: p.utm && typeof p.utm === 'object' ? p.utm : null,
        landing: pick('landing', 200),
        referrer: pick('referrer', 200),
        dup_of: dup ? dup.id : null,
      };
      await db
        .prepare(
          `INSERT INTO fq_lead_ext (lead_id, campus, question, utm, landing, referrer, dup_of, ai_status, created_at)
           VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, datetime('now'))`
        )
        .bind(
          leadId,
          ext.campus || null,
          ext.question || null,
          ext.utm && Object.keys(ext.utm).length ? JSON.stringify(ext.utm) : null,
          ext.landing || null,
          ext.referrer || null,
          ext.dup_of,
          env.DEEPSEEK_API_KEY ? 'pending' : 'off'
        )
        .run();

      const task = processLeadAsync(env, db, leadId, { id: leadId, ...lead }, ext, req).catch((err) =>
        console.error('lead async error', err)
      );
      if (ctx && ctx.waitUntil) ctx.waitUntil(task);
      else await task;

      return siteJson({ ok: true, id: leadId });
    }

    if (path === '/api/traffic') {
      if (req.method !== 'POST') return siteJson({ error: 'method' }, 405);
      const db = getSiteDb(env);
      if (!db) return siteJson({ ok: true });
      await ensureSiteSchema(db);
      const b = await req.json().catch(() => ({}));
      const id = String(b.id || '').trim().slice(0, 64);
      const kind = b.kind === 'ping' ? 'ping' : 'view';
      const p = String(b.path || '/').trim().slice(0, 160);
      const seconds = Math.max(0, Math.min(7200, Math.round(Number(b.seconds) || 0)));
      if (!id) return siteJson({ ok: true });
      const now = Date.now();
      const isSelftest = p.startsWith('/#') || url.hostname.toLowerCase().startsWith('selftest.');
      const source = isSelftest ? 'selftest' : 'site';
      if (kind === 'view') {
        const ip = clientIp(req).slice(0, 64);
        const cf = req.cf || {};
        const ua = req.headers.get('user-agent') || '';
        const device = detectDevice(ua);
        const ref = String(b.referrer || '').trim().slice(0, 200);
        await db
          .prepare(
            `INSERT OR IGNORE INTO fq_visits (id, source, path, at, last_at, seconds, ip, country, region, city, device, referrer)
             VALUES (?1, ?2, ?3, ?4, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)`
          )
          .bind(
            id,
            source,
            p,
            now,
            seconds,
            ip,
            String(cf.country || '').slice(0, 32) || null,
            String(cf.region || '').slice(0, 64) || null,
            String(cf.city || '').slice(0, 64) || null,
            device,
            ref || null
          )
          .run();
        if (Math.random() < 0.05) {
          await db.prepare('DELETE FROM fq_visits WHERE at < ?1').bind(now - 90 * 86400000).run();
        }
        const utmObj = b.utm && typeof b.utm === 'object' ? b.utm : {};
        const brandEventType =
          source === 'selftest'
            ? p === '/#home'
              ? 'pageview'
              : p === '/#results'
                ? 'engage'
                : ''
            : 'pageview';
        if (brandEventType) {
          relayBrandHub(
            env,
            ctx,
            '/t/e',
            {
              product: source,
              event_type: brandEventType,
              utm_source: String(utmObj.utm_source || '').trim().slice(0, 80),
              utm_medium: String(utmObj.utm_medium || '').trim().slice(0, 80),
              utm_campaign: String(utmObj.utm_campaign || '').trim().slice(0, 120),
              utm_content: String(utmObj.utm_content || '').trim().slice(0, 120),
              path: p,
              referrer: ref,
              visitor_seed: `${ip}|${ua.slice(0, 100)}`,
              is_wechat: /MicroMessenger/i.test(ua),
            },
            req,
            source
          );
        }
      } else {
        await db
          .prepare('UPDATE fq_visits SET last_at = ?1, seconds = CASE WHEN ?2 > seconds THEN ?2 ELSE seconds END WHERE id = ?3')
          .bind(now, seconds, id)
          .run();
      }
      return siteJson({ ok: true });
    }

    return siteJson({ error: 'not found' }, 404);
  } catch (err) {
    console.error('site public api error', err);
    return siteJson({ error: err.publicMessage || '服务器出错，请稍后再试' }, err.status || 500);
  }
}

/* ---------- Shared Website Admin APIs (/api/admin/*) ---------- */
export async function handleSiteAdminApi(req, env, ctx, url) {
  const action = url.pathname.slice('/api/admin/'.length);
  const method = req.method;
  try {
    if (method !== 'GET' && method !== 'HEAD') {
      const hAdmin = req.headers.get('x-fq-admin') === '1';
      const hFq = req.headers.get('x-fq') === '1';
      if (!hAdmin && !hFq) throw siteError('请求被拒绝', 403);
    }

    if (action === 'login' && method === 'POST') {
      const b = await req.json().catch(() => ({}));
      const login = normLogin(b.login || '');
      const password = String(b.password || '');

      // Mode 1: Shared Tools staff admin account login (login + password)
      if (login && env.DB) {
        const u = await env.DB.prepare('SELECT * FROM users WHERE login = ?1').bind(login).first();
        if (!u || u.disabled || u.role !== 'admin') throw siteError('账号不存在或无管理员权限', 401);
        const h = await hashPassword(password, u.salt, u.iter || PBKDF2_ITER);
        if (!sameString(h, u.hash)) throw siteError('账号或密码不正确', 401);
        const cookie = await startSession(env, u.id, url);
        return siteJson({ ok: true, mode: 'session' }, 200, { 'set-cookie': cookie });
      }

      // Mode 2: Legacy single ADMIN_PASSWORD fallback
      if (!env.ADMIN_PASSWORD) {
        throw siteError('请使用枫琴工具站管理员账号登录（或配置环境变量 ADMIN_PASSWORD）。', 401);
      }
      const db = getSiteDb(env);
      const ip = clientIp(req);
      if (db) {
        await ensureSiteSchema(db);
        const cutoff = Date.now() - 900 * 1000;
        await db.prepare('DELETE FROM login_attempts WHERE at < ?1').bind(cutoff).run();
        const cnt = await db.prepare('SELECT COUNT(*) AS n FROM login_attempts WHERE ip = ?1').bind(ip).first();
        if (cnt && cnt.n >= 8) throw siteError('尝试次数过多，请 15 分钟后再试', 429);
      }
      const a = await hmacHex('fq-cmp', password);
      const expected = await hmacHex('fq-cmp', env.ADMIN_PASSWORD);
      if (!sameString(a, expected)) {
        if (db) await db.prepare('INSERT INTO login_attempts (ip, at) VALUES (?1, ?2)').bind(ip, Date.now()).run();
        await new Promise((r) => setTimeout(r, 400));
        throw siteError('密码不正确', 401);
      }
      const exp = String(Date.now() + ADMIN_TTL_HOURS * 3600 * 1000);
      const sig = await hmacHex('fq-session:' + env.ADMIN_PASSWORD, exp);
      const secure = url.protocol === 'https:' ? '; Secure' : '';
      return siteJson({ ok: true, mode: 'legacy' }, 200, {
        'set-cookie': `fq_admin=${exp}.${sig}; Path=/; HttpOnly${secure}; SameSite=Strict; Max-Age=${ADMIN_TTL_HOURS * 3600}`,
      });
    }

    if (action === 'logout') {
      const secure = url.protocol === 'https:' ? '; Secure' : '';
      return siteJson({ ok: true }, 200, {
        'set-cookie': `fq_admin=; Path=/; HttpOnly${secure}; SameSite=Strict; Max-Age=0`,
      });
    }

    const auth = await checkSiteAdminAuth(req, env, ctx);
    if (action === 'me' && method === 'GET') {
      return siteJson({
        authed: auth.authed,
        mode: auth.mode,
        user: auth.user,
        hasDB: !!getSiteDb(env),
        hasMedia: !!env.MEDIA,
        hasPassword: !!(env.ADMIN_PASSWORD || env.DB),
        sharedAuth: !!env.DB,
      });
    }

    if (!auth.authed) throw siteError('请先使用管理员账号登录', 401);

    if (action === 'config') {
      if (method === 'GET') return siteJson(await loadConfig(env));
      if (method === 'PUT') {
        const db = requireSiteDb(env);
        await ensureSiteSchema(db);
        const body = await req.json().catch(() => null);
        if (!body) throw siteError('配置格式不正确');
        const next = mergeConfig(structuredClone(DEFAULT_CONFIG), body);
        next.links.assessment = cleanUrl(next.links.assessment);
        next.links.application = cleanUrl(next.links.application);
        next.links.academic = cleanUrl(next.links.academic);
        next.hero.platform.video = cleanUrl(next.hero.platform.video);
        next.hero.platform.poster = cleanUrl(next.hero.platform.poster);
        next.hero.assess.image = cleanUrl(next.hero.assess.image);
        next.platformVideo.src = cleanUrl(next.platformVideo.src);
        next.platformVideo.poster = cleanUrl(next.platformVideo.poster);
        for (const k of Object.keys(DEFAULT_CONFIG.platformImages)) {
          next.platformImages[k] = cleanUrl(next.platformImages[k]);
        }
        if (!['platform', 'assess'].includes(next.hero.first)) next.hero.first = 'platform';
        await writeSetting(db, 'settings', 'config', next);
        return siteJson({ ok: true, config: next });
      }
    }

    if (action === 'upload' && method === 'POST') {
      if (!env.MEDIA) throw siteError('尚未绑定 R2 存储桶（变量名 MEDIA），可改为填写外部地址。', 503);
      const rawName = (url.searchParams.get('name') || 'file').replace(/[^\w.-]+/g, '_').slice(-80);
      const ct = (req.headers.get('content-type') || 'application/octet-stream').split(';')[0];
      if (!/^(video\/(mp4|webm|quicktime)|image\/(jpeg|png|gif|webp))$/.test(ct)) {
        throw siteError('只支持 MP4 / WebM / MOV 视频和 JPG / PNG / GIF / WebP 图片');
      }
      if (Number(req.headers.get('content-length') || 0) > MAX_UPLOAD_BYTES) {
        throw siteError('文件超过 95 MB，请先压缩');
      }
      const key = `uploads/${new Date().toISOString().slice(0, 10)}/${Date.now().toString(36)}-${rawName}`;
      await env.MEDIA.put(key, req.body, {
        httpMetadata: { contentType: ct, cacheControl: 'public, max-age=31536000, immutable' },
      });
      return siteJson({ ok: true, key, url: '/media/' + key });
    }

    if (action === 'media' && method === 'GET') {
      if (!env.MEDIA) return siteJson({ items: [], hasMedia: false });
      const listed = await env.MEDIA.list({ prefix: 'uploads/', limit: 500 });
      const items = (listed.objects || [])
        .map((o) => ({ key: o.key, url: '/media/' + o.key, size: o.size, uploaded: o.uploaded }))
        .sort((a, b) => (a.uploaded < b.uploaded ? 1 : -1));
      return siteJson({ items, hasMedia: true });
    }

    if (action === 'media' && method === 'DELETE') {
      if (!env.MEDIA) throw siteError('未绑定 R2');
      const key = url.searchParams.get('key') || '';
      if (!key.startsWith('uploads/')) throw siteError('无效文件');
      await env.MEDIA.delete(key);
      return siteJson({ ok: true });
    }

    if (action === 'leads' && method === 'GET') {
      const db = requireSiteDb(env);
      await ensureSiteSchema(db);
      const st = url.searchParams.get('status');
      const stmt = st
        ? db.prepare('SELECT * FROM leads WHERE status = ?1 ORDER BY id DESC LIMIT 500').bind(st)
        : db.prepare('SELECT * FROM leads ORDER BY id DESC LIMIT 500');
      return siteJson({ items: (await stmt.all()).results || [] });
    }

    if (action === 'leads' && method === 'PATCH') {
      const db = requireSiteDb(env);
      await ensureSiteSchema(db);
      const b = await req.json().catch(() => ({}));
      const id = Number(b.id);
      if (!id) throw siteError('缺少 id');
      if (['new', 'contacted', 'done', 'invalid'].includes(b.status)) {
        await db.prepare('UPDATE leads SET status = ?1 WHERE id = ?2').bind(b.status, id).run();
      }
      if (typeof b.remark === 'string') {
        await db.prepare('UPDATE leads SET remark = ?1 WHERE id = ?2').bind(b.remark.slice(0, 600), id).run();
      }
      return siteJson({ ok: true });
    }

    if (action === 'leads.csv' && method === 'GET') {
      const db = requireSiteDb(env);
      await ensureSiteSchema(db);
      const rows = (await db.prepare('SELECT * FROM leads ORDER BY id DESC').all()).results || [];
      const cols = ['id', 'created_at', 'name', 'contact', 'org', 'stage', 'direction', 'note', 'source', 'page', 'status', 'remark'];
      const headers = ['编号', '提交时间(UTC)', '姓名', '联系方式', '机构', '阶段/类型', '方向', '留言', '来源', '页面', '状态', '备注'];
      const escCsv = (v) => {
        let s = v == null ? '' : String(v);
        if (/^[=+\-@]/.test(s)) s = "'" + s;
        return '"' + s.replace(/"/g, '""') + '"';
      };
      const csv =
        '\uFEFF' + [headers.map(escCsv).join(','), ...rows.map((r) => cols.map((c) => escCsv(r[c])).join(','))].join('\r\n');
      return new Response(csv, {
        headers: {
          'content-type': 'text/csv; charset=utf-8',
          'content-disposition': `attachment; filename="fantasme-leads-${new Date().toISOString().slice(0, 10)}.csv"`,
          'cache-control': 'no-store',
        },
      });
    }

    if (action === 'fq-status' && method === 'GET') {
      return siteJson({
        media: !!env.MEDIA,
        ai: !!env.DEEPSEEK_API_KEY,
        email: !!(env.CF_ACCOUNT_ID && env.CF_EMAIL_TOKEN),
      });
    }

    if (action === 'fq-leads' && method === 'GET') {
      const db = requireSiteDb(env);
      await ensureSiteSchema(db);
      const rows =
        (
          await db
            .prepare(
              `SELECT l.*, e.campus, e.question, e.utm, e.landing, e.referrer, e.dup_of, e.ai, e.ai_status, e.ai_at, e.notify, e.notified_at
               FROM leads l LEFT JOIN fq_lead_ext e ON e.lead_id = l.id
               ORDER BY l.id DESC LIMIT 500`
            )
            .all()
        ).results || [];
      const statusF = url.searchParams.get('status') || '';
      const gradeF = url.searchParams.get('grade') || '';
      const campusF = url.searchParams.get('campus') || '';
      const qF = (url.searchParams.get('q') || '').trim().toLowerCase();

      const items = rows
        .map((r) => {
          let ai = null;
          let utm = null;
          let notify = null;
          try { ai = r.ai ? JSON.parse(r.ai) : null; } catch {}
          try { utm = r.utm ? JSON.parse(r.utm) : null; } catch {}
          try { notify = r.notify ? JSON.parse(r.notify) : null; } catch {}
          return { ...r, ai, utm, notify };
        })
        .filter((r) => {
          if (statusF && r.status !== statusF) return false;
          if (gradeF && (r.ai?.grade || '') !== gradeF) return false;
          if (campusF && (r.campus || '') !== campusF) return false;
          if (qF) {
            const hay = [r.name, r.contact, r.org, r.note, r.question, r.source, r.ai?.summary].filter(Boolean).join(' ').toLowerCase();
            if (!hay.includes(qF)) return false;
          }
          return true;
        });
      return siteJson({ items });
    }

    if (action === 'fq-lead' && method === 'POST') {
      const db = requireSiteDb(env);
      await ensureSiteSchema(db);
      const b = await req.json().catch(() => ({}));
      const id = Number(b.id);
      const lead = await db.prepare('SELECT * FROM leads WHERE id = ?1').bind(id).first();
      if (!lead) throw siteError('找不到这条线索', 404);
      const ext = (await db.prepare('SELECT * FROM fq_lead_ext WHERE lead_id = ?1').bind(id).first()) || {};
      const now = new Date().toISOString().replace('T', ' ').slice(0, 19);

      if (b.action === 'ai') {
        const res = await analyzeLeadAI(env, lead, ext);
        await db
          .prepare(
            `INSERT INTO fq_lead_ext (lead_id, ai, ai_status, ai_at, created_at) VALUES (?1, ?2, ?3, ?4, ?4)
             ON CONFLICT(lead_id) DO UPDATE SET ai = excluded.ai, ai_status = excluded.ai_status, ai_at = excluded.ai_at`
          )
          .bind(id, res.ai ? JSON.stringify(res.ai) : null, res.status, now)
          .run();
        return siteJson({ ok: true, ai: res.ai, status: res.status });
      }
      if (b.action === 'notify') {
        const nRow = await readSetting(db, 'settings', 'fq_notify');
        const notifyCfg = nRow.value ? cleanNotify(nRow.value) : { ...DEFAULT_NOTIFY };
        let ai = null;
        try { ai = ext.ai ? JSON.parse(ext.ai) : null; } catch {}
        const notify = await sendLeadNotifications(env, notifyCfg, lead, ext, ai, false);
        await db
          .prepare(
            `INSERT INTO fq_lead_ext (lead_id, notify, notified_at, created_at) VALUES (?1, ?2, ?3, ?3)
             ON CONFLICT(lead_id) DO UPDATE SET notify = excluded.notify, notified_at = excluded.notified_at`
          )
          .bind(id, JSON.stringify(notify), now)
          .run();
        return siteJson({ ok: true, notify });
      }
      throw siteError('不支持的操作');
    }

    if (action === 'fq-notify') {
      const db = requireSiteDb(env);
      await ensureSiteSchema(db);
      if (method === 'GET') {
        const r = await readSetting(db, 'settings', 'fq_notify');
        return siteJson({ settings: r.value ? cleanNotify(r.value) : { ...DEFAULT_NOTIFY }, updatedAt: r.updatedAt });
      }
      if (method === 'PUT') {
        const b = await req.json().catch(() => ({}));
        const settings = cleanNotify(b.settings || {});
        const updatedAt = await writeSetting(db, 'settings', 'fq_notify', settings, b.base);
        return siteJson({ settings, updatedAt });
      }
    }

    if (action === 'fq-notify-test' && method === 'POST') {
      const b = await req.json().catch(() => ({}));
      const settings = cleanNotify(b.settings || {});
      const results = await sendLeadNotifications(
        env,
        settings,
        { id: 0, name: '测试同学', contact: '13800138000', stage: '高中', direction: '古典钢琴', note: '后台测试通知消息', source: '测试', page: '/admin/' },
        {},
        null,
        true
      );
      return siteJson({ ok: true, results });
    }

    if (action === 'fq-campuses') {
      const db = requireSiteDb(env);
      await ensureSiteSchema(db);
      if (method === 'GET') return siteJson(await loadCampuses(env));
      if (method === 'PUT') {
        const b = await req.json().catch(() => ({}));
        const campuses = cleanCampuses(b.campuses || {});
        const updatedAt = await writeSetting(db, 'fq_public_settings', 'campuses', campuses, b.base);
        return siteJson({ campuses, updatedAt });
      }
    }

    if (action === 'fq-contact') {
      const db = requireSiteDb(env);
      await ensureSiteSchema(db);
      if (method === 'GET') {
        const r = await readSetting(db, 'fq_public_settings', 'contact');
        return siteJson({
          contact: r.value && typeof r.value === 'object' ? { ...DEFAULT_CONTACT, ...r.value } : { ...DEFAULT_CONTACT },
          updatedAt: r.updatedAt,
        });
      }
      if (method === 'PUT') {
        const b = await req.json().catch(() => ({}));
        const contact = {
          qr: cleanUrl(b.contact?.qr) || DEFAULT_CONTACT.qr,
          label: String(b.contact?.label || DEFAULT_CONTACT.label).trim().slice(0, 30),
        };
        const updatedAt = await writeSetting(db, 'fq_public_settings', 'contact', contact, b.base);
        return siteJson({ contact, updatedAt });
      }
    }

    if (action === 'selftest-contact') {
      const db = requireSiteDb(env);
      await ensureSiteSchema(db);
      if (method === 'GET') {
        const r = await readSetting(db, 'fq_public_settings', 'selftest_contact');
        return siteJson({
          contact: r.value || { qr: '', wechat: '', email: '', text: '' },
          updatedAt: r.updatedAt,
        });
      }
      if (method === 'PUT') {
        const b = await req.json().catch(() => ({}));
        const c = b.contact || {};
        const qr = String(c.qr || '').trim();
        if (qr && !qr.startsWith('data:image/') && !cleanUrl(qr)) throw siteError('二维码格式无效');
        if (qr.length > 500000) throw siteError('二维码图片过大');
        const contact = {
          qr,
          wechat: String(c.wechat || '').trim().slice(0, 100),
          email: String(c.email || '').trim().slice(0, 200),
          text: String(c.text || '').trim().slice(0, 1000),
        };
        const updatedAt = await writeSetting(db, 'fq_public_settings', 'selftest_contact', contact, b.base);
        return siteJson({ contact, updatedAt });
      }
    }

    if (action === 'traffic' && method === 'GET') {
      const db = requireSiteDb(env);
      await ensureSiteSchema(db);
      const days = Math.max(1, Math.min(90, Number(url.searchParams.get('days')) || 7));
      const offset = Math.max(0, Number(url.searchParams.get('offset')) || 0);
      const since = Date.now() - days * 86400000;
      const [sumRow, pagesRes, visitsRes] = await Promise.all([
        db.prepare('SELECT COUNT(*) AS views, COALESCE(AVG(seconds), 0) AS avg_sec FROM fq_visits WHERE at >= ?1').bind(since).first(),
        db
          .prepare('SELECT source, path, COUNT(*) AS views, ROUND(AVG(seconds)) AS avg_sec FROM fq_visits WHERE at >= ?1 GROUP BY source, path ORDER BY views DESC LIMIT 100')
          .bind(since)
          .all(),
        db
          .prepare('SELECT id, source, path, at, seconds, ip, country, region, city, device, referrer FROM fq_visits WHERE at >= ?1 ORDER BY at DESC LIMIT 100 OFFSET ?2')
          .bind(since, offset)
          .all(),
      ]);
      return siteJson({
        summary: {
          views: sumRow?.views || 0,
          averageSeconds: Math.round(sumRow?.avg_sec || 0),
        },
        pages: (pagesRes.results || []).map((r) => ({
          source: r.source,
          path: r.path,
          views: r.views,
          averageSeconds: Math.round(r.avg_sec || 0),
        })),
        visits: visitsRes.results || [],
      });
    }

    return siteJson({ error: 'not found' }, 404);
  } catch (err) {
    console.error('site admin api error', err);
    return siteJson({ error: err.publicMessage || '服务器出错，请稍后再试' }, err.status || 500);
  }
}

/* ---------- Dynamic /campus HTML rendering when campuses are customized in D1 ---------- */
function escHtml(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export async function renderCampusPageIfCustom(env, html) {
  const { campuses, updatedAt } = await loadCampuses(env);
  if (!updatedAt) return html; // No DB override yet -> serve static HTML untouched
  const visible = campuses.list.filter((c) => c.status !== 'hidden');
  if (!visible.length) return html;

  const tabsHtml = visible
    .map(
      (c) =>
        `<a class="fqc-tab${c.status === 'soon' ? ' soon' : ''}" href="#${escHtml(c.id)}"><b>${escHtml(c.city || c.short)}</b><span>${
          c.status === 'soon' ? '筹备中' : escHtml(c.short)
        }</span></a>`
    )
    .join('');

  const sectionsHtml = visible
    .map((c) => {
      if (c.status === 'soon') {
        return `<section class="fqc-campus fqc-soon" id="${escHtml(c.id)}"><div class="fqc-soon-box"><p class="fqc-en">${escHtml(
          c.tag || c.city
        )}</p><h2>${escHtml(c.name)}</h2><p>${escHtml(c.intro || c.name + '正在筹备中，开放后可预约参观与试听。')}</p><a class="fqc-btn ghost" href="#visit" data-campus-pick="${escHtml(
          c.id
        )}">开放后通知我</a></div></section>`;
      }
      const facts = [
        c.partner ? `<div><dt>合作方</dt><dd>${escHtml(c.partner)}</dd></div>` : '',
        c.address ? `<div><dt>地址</dt><dd>${escHtml(c.address)}${c.map ? ` <a href="${escHtml(c.map)}" target="_blank" rel="noopener">查看地图</a>` : ''}</dd></div>` : '',
        c.hours ? `<div><dt>开放时间</dt><dd>${escHtml(c.hours)}</dd></div>` : '',
        c.transport ? `<div><dt>交通指引</dt><dd>${escHtml(c.transport)}</dd></div>` : '',
        c.email ? `<div><dt>邮箱</dt><dd><a href="mailto:${escHtml(c.email)}">${escHtml(c.email)}</a></dd></div>` : '',
      ]
        .filter(Boolean)
        .join('');
      const mainPhotos = (c.photos || []).slice(0, 5);
      const morePhotos = (c.photos || []).slice(5);
      const photoGrid = mainPhotos.length
        ? `<div class="fqc-photos n${mainPhotos.length}">${mainPhotos
            .map(
              (p, i) =>
                `<figure${i === 0 ? ' class="big"' : ''}><img loading="lazy" decoding="async" src="${escHtml(p.src)}" alt="${escHtml(
                  p.alt || c.name
                )}">${p.caption ? `<figcaption>${escHtml(p.caption)}</figcaption>` : ''}</figure>`
            )
            .join('')}</div>`
        : '';
      const moreGrid = morePhotos.length
        ? `<div class="fqc-more">${morePhotos
            .map(
              (p) =>
                `<figure><img loading="lazy" decoding="async" src="${escHtml(p.src)}" alt="${escHtml(p.alt || c.name)}">${
                  p.caption ? `<figcaption>${escHtml(p.caption)}</figcaption>` : ''
                }</figure>`
            )
            .join('')}</div>`
        : '';
      return `<section class="fqc-campus" id="${escHtml(c.id)}"><div class="fqc-info"><p class="fqc-en">Visit us in ${escHtml(
        c.tag || c.city
      )}.</p><h2>${escHtml(c.name)}</h2><p class="fqc-intro">${escHtml(c.intro)}</p>${
        c.highlights?.length ? `<ul class="fqc-hl">${c.highlights.map((h) => `<li>${escHtml(h)}</li>`).join('')}</ul>` : ''
      }${facts ? `<dl class="fqc-facts">${facts}</dl>` : ''}<div class="fqc-qr"><img loading="lazy" decoding="async" src="/assets/img/wecom-qr.png" alt="枫琴顾问企业微信二维码" data-fq-qr><div><b>扫码添加顾问企业微信</b><span>预约参观、试听与测评，顾问会和你确认时间。</span></div></div><div class="fqc-acts"><a class="fqc-btn" href="#visit" data-campus-pick="${escHtml(
        c.id
      )}">预约参观 / 试听</a></div></div>${photoGrid}${moreGrid}</section>`;
    })
    .join('\n');

  return html
    .replace(/<nav class="fqc-tabs"[^>]*>[\s\S]*?<\/nav>/, `<nav class="fqc-tabs" aria-label="校区">\n${tabsHtml}\n</nav>`)
    .replace(/<main class="fqc-main">[\s\S]*?<\/main>/, `<main class="fqc-main">\n${sectionsHtml}\n</main>`);
}
