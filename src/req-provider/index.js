/**
 * 外部院校要求库 API 适配器（External School Requirements Provider）
 *
 * 院校要求库已迁移至申请系统。本模块替代旧版对本地 D1 `docs` 表的直接读取：
 * - 当配置了环境变量 `REQ_API_URL`（以及可选的 `REQ_API_TOKEN`）时，
 *   通过 HTTP GET 拉取标准快照 JSON（与原 reqdb 导出格式完全兼容），并在内存中按 TTL 缓存。
 * - 当未配置 `REQ_API_URL` 或外部服务暂不可达时，平滑降级为空索引（`connected: false`），
 *   不会阻塞学生方案助手和公众号编辑器的正常使用。
 *
 * 预期外部 API 响应格式（GET ${REQ_API_URL}）：
 * {
 *   "exportedAt": "2026-12-16",
 *   "taxonomy": { "levels": [...], "countries": [...], "groups": [...], "majors": [...], "cats": [...], "stages": [...] },
 *   "schools": [ { "id": "rcm", "zh": "...", "en": "...", "abbr": "...", "country": "UK", "web": "...", "deadlines": [...], "offers": {...} } ],
 *   "records": [ { "id": "...", "school": "rcm", "level": "UG", "majors": ["piano"], "cat": "audition", "prog": "...", "zh": "...", "en": "...", "src": [...] } ]
 * }
 */

const DL_KIND = {
  app: '申请截止',
  pre: '预审/录像初筛',
  rec: '录像提交',
  doc: '材料补交',
  other: '其他',
};

const KNOWN_RECORD_FIELDS = new Set([
  'id', 'school', 'country', 'level', 'majors', 'cat', 'order', 'prog',
  'zh', 'en', 'enType', 'src', 'verified', 'updated', 'note',
  'verification', 'contentLanguage', 'stages', 'advisorNote', 'ielts', 'updatedBy', '_search',
]);

export const reqArr = (v) => (Array.isArray(v) ? v : v === undefined || v === null || v === '' ? [] : [v]);
export const reqCut = (s, n) => {
  s = String(s || '');
  return s.length > n ? s.slice(0, n) + '…' : s;
};
export function reqNorm(s) {
  return String(s || '')
    .toLowerCase()
    .replace(/[‘’ʼ′]/g, "'")
    .replace(/[“”″]/g, '"')
    .replace(/[‐‑‒–—−]/g, '-')
    .replace(/[•·|]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}
export function reqBaseDomain(host) {
  const p = String(host || '').toLowerCase().split('.');
  return p.slice(-2).join('.') === 'ac.uk' || p.slice(-2).join('.') === 'co.uk'
    ? p.slice(-3).join('.')
    : p.slice(-2).join('.');
}

function stageText(st) {
  return [st.t, st.ten, st.zh, st.en].filter(Boolean).join(' ');
}

export function buildReqIndex(head, records, fp, connected = true) {
  const tax = (head && head.taxonomy) || {};
  const schools = ((head && head.schools) || []).slice().sort((a, b) => (a.order || 0) - (b.order || 0));
  const schoolById = new Map(schools.map((s) => [s.id, s]));
  const recById = new Map();
  for (const r of records || []) {
    if (!r || !r.id) continue;
    const copy = Object.assign({}, r);
    copy._search = [
      copy.prog,
      copy.zh,
      copy.en,
      copy.note,
      copy.advisorNote,
      ...(copy.stages || []).map(stageText),
      ...(copy.ielts || []).map((x) => [x.p, x.pen, x.o, x.m, x.n].join(' ')),
    ]
      .filter(Boolean)
      .join(' \n ')
      .toLowerCase();
    recById.set(copy.id, copy);
  }
  const deadlines = [];
  for (const s of schools) {
    for (const d of s.deadlines || []) {
      deadlines.push(Object.assign({ school: s.id }, d));
    }
  }
  const nameOf = (list, id) => (list || []).find((x) => x.id === id)?.zh || id;
  return {
    connected,
    fp,
    head: head || { exportedAt: '', taxonomy: {}, schools: [] },
    tax,
    schools,
    schoolById,
    records: [...recById.values()],
    recById,
    deadlines,
    majorName: (id) => (id === '*' ? '通用' : nameOf(tax.majors, id)),
    catName: (id) => nameOf(tax.cats, id),
    levelName: (id) => (id === 'ALL' ? '本科/研究生通用' : nameOf(tax.levels, id)),
    stageName: (id) => nameOf(tax.stages, id),
  };
}

export function emptyReqIndex(reason = '') {
  const idx = buildReqIndex({ exportedAt: '', taxonomy: {}, schools: [] }, [], 'empty', false);
  idx.reason = reason;
  return idx;
}

export function getReqProviderStatus(env) {
  const url = String(env?.REQ_API_URL || '').trim();
  return {
    configured: !!url,
    mode: url ? 'external-api' : 'disconnected',
  };
}

let memo = { url: '', expiresAt: 0, idx: null };

export function clearReqProviderCache() {
  memo = { url: '', expiresAt: 0, idx: null };
}

export async function loadReqIndex(env) {
  const rawUrl = String(env?.REQ_API_URL || '').trim();
  if (!rawUrl) {
    return emptyReqIndex('未配置外部院校库（REQ_API_URL）');
  }
  const ttlSec = Math.max(15, Math.min(3600, Number(env?.REQ_API_CACHE_TTL) || 300));
  const now = Date.now();
  if (memo.idx && memo.url === rawUrl && memo.expiresAt > now) {
    return memo.idx;
  }

  try {
    const headers = { Accept: 'application/json', 'User-Agent': 'FantasmeTools/7.0' };
    const token = String(env?.REQ_API_TOKEN || '').trim();
    if (token) headers.Authorization = 'Bearer ' + token;

    const res = await fetch(rawUrl, {
      method: 'GET',
      headers,
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) {
      return memo.idx && memo.url === rawUrl
        ? memo.idx
        : emptyReqIndex(`外部院校库返回 HTTP ${res.status}`);
    }
    const payload = await res.json();
    const schools = Array.isArray(payload?.schools) ? payload.schools : [];
    const records = Array.isArray(payload?.records) ? payload.records : [];
    const taxonomy = payload?.taxonomy && typeof payload.taxonomy === 'object' ? payload.taxonomy : {};
    const exportedAt = String(payload?.exportedAt || '');
    const fp = [exportedAt, schools.length, records.length].join('|');
    const idx = buildReqIndex({ exportedAt, taxonomy, schools }, records, fp, true);
    memo = { url: rawUrl, expiresAt: now + ttlSec * 1000, idx };
    return idx;
  } catch (err) {
    console.error('req-provider fetch failed:', err?.message || err);
    return memo.idx && memo.url === rawUrl
      ? memo.idx
      : emptyReqIndex('外部院校库暂不可达，已自动降级');
  }
}

export function reqResolveSchools(idx, list) {
  const out = [];
  for (const q of reqArr(list)) {
    const k = String(q).trim().toLowerCase();
    if (!k) continue;
    const exact = idx.schools.find((s) =>
      [s.id, s.abbr, s.en, s.zh].some((v) => String(v || '').toLowerCase() === k)
    );
    const hits = exact
      ? [exact]
      : idx.schools.filter((s) =>
          [s.abbr, s.en, s.zh, s.city_en, s.city_zh].some((v) => String(v || '').toLowerCase().includes(k))
        );
    for (const h of hits) if (!out.includes(h.id)) out.push(h.id);
  }
  return out;
}

function recMeta(idx, r) {
  const s = idx.schoolById.get(r.school) || {};
  return {
    id: r.id,
    school: s.abbr || r.school,
    schoolZh: s.zh || '',
    level: r.level,
    cat: r.cat,
    catName: idx.catName(r.cat),
    prog: r.prog || '',
    verified: r.verified || '',
  };
}

function recText(r) {
  return [
    r.zh,
    r.en,
    ...(r.stages || []).map((st) => `【${st.t || st.ten || ''}】${st.zh || st.en || ''}`),
  ]
    .filter(Boolean)
    .join(' ');
}

function snippet(r, terms) {
  const text = recText(r).replace(/\s+/g, ' ');
  if (terms && terms.length) {
    const low = text.toLowerCase();
    for (const t of terms) {
      const i = low.indexOf(t);
      if (i >= 0) {
        return (
          (i > 60 ? '…' : '') +
          text.slice(Math.max(0, i - 60), i + 160) +
          (i + 160 < text.length ? '…' : '')
        );
      }
    }
  }
  return reqCut(text, 200);
}

export function reqToolFindSchools(idx, a) {
  const levels = a.level ? [String(a.level).toUpperCase()] : ['UG', 'PG'];
  const only = a.schools ? reqResolveSchools(idx, a.schools) : null;
  const major = String(a.major || '').trim();
  const out = [];
  for (const s of idx.schools) {
    if (a.country && s.country !== String(a.country).toUpperCase()) continue;
    if (only && !only.includes(s.id)) continue;
    for (const lv of levels) {
      let status = 'unknown';
      if ((s.offers?.[lv] || []).includes(major)) status = 'offers';
      else if ((s.related?.[lv] || []).includes(major)) status = 'related';
      else if ((s.pending?.[lv] || []).includes(major)) status = 'pending';
      else if ((s.none?.[lv] || []).includes(major) || s.notOffered?.[lv + ':' + major]) status = 'not_offered';
      const cov = (s.programmeCoverage || []).find((c) => c.level === lv && c.major === major);
      const reason = s.notOffered?.[lv + ':' + major] || cov?.reason || '';
      if (status === 'unknown' && !reason) continue;
      out.push({ school: s.id, abbr: s.abbr, zh: s.zh, country: s.country, level: lv, status, reason: reqCut(reason, 300) });
    }
  }
  const order = { offers: 0, related: 1, pending: 2, not_offered: 3, unknown: 4 };
  out.sort((x, y) => order[x.status] - order[y.status]);
  return { major, majorName: idx.majorName(major), count: out.length, results: out };
}

export function reqToolDeadlines(idx, a) {
  const kinds = reqArr(a.kinds);
  const only = a.schools ? reqResolveSchools(idx, a.schools) : null;
  const lv = a.level ? String(a.level).toUpperCase() : '';
  const limit = Math.min(Math.max(parseInt(a.limit, 10) || 40, 1), 80);
  const rows = idx.deadlines.filter((d) => {
    const s = idx.schoolById.get(d.school);
    if (only && !only.includes(d.school)) return false;
    if (a.country && s?.country !== String(a.country).toUpperCase()) return false;
    if (lv && d.lv && d.lv !== lv && d.lv !== 'ALL') return false;
    if (a.major && Array.isArray(d.mj) && d.mj.length && !d.mj.includes(a.major) && !d.mj.includes('*')) return false;
    const ks = reqArr(d.k);
    if (kinds.length && !ks.some((k) => kinds.includes(k))) return false;
    if ((a.from || a.to) && !d.d) return false;
    if (a.from && d.d < a.from) return false;
    if (a.to && d.d > a.to) return false;
    return true;
  });
  rows.sort(
    (x, y) =>
      String(x.d || '9999').localeCompare(String(y.d || '9999')) ||
      String(x.school).localeCompare(String(y.school))
  );
  const merged = new Map();
  for (const d of rows) {
    const key = [d.school, d.d, d.lv, reqArr(d.k).join('+'), d.p].join('|');
    const m = merged.get(key);
    if (m) {
      for (const x of reqArr(d.mj)) if (!m.majors.includes(x)) m.majors.push(x);
      continue;
    }
    const s = idx.schoolById.get(d.school) || {};
    merged.set(key, {
      date: d.d || '（未登记日期）',
      school: s.abbr || d.school,
      schoolZh: s.zh || '',
      level: d.lv || '',
      kinds: reqArr(d.k).map((k) => DL_KIND[k] || k),
      majors: reqArr(d.mj).slice(),
      note: reqCut(d.p, 160),
      pending: d.pen || '',
    });
  }
  const list = [...merged.values()];
  for (const x of list) x.majors = x.majors.map((m) => idx.majorName(m));
  return { total: list.length, shown: Math.min(list.length, limit), truncated: list.length > limit, results: list.slice(0, limit) };
}

export function reqToolSearch(idx, a) {
  const only = a.schools ? reqResolveSchools(idx, a.schools) : null;
  if (a.schools && reqArr(a.schools).length && only && !only.length) {
    return { total: 0, results: [] };
  }
  const lv = a.level ? String(a.level).toUpperCase() : '';
  const cats = reqArr(a.cats);
  const terms = String(a.keyword || '').toLowerCase().split(/\s+/).filter(Boolean);
  const limit = Math.min(Math.max(parseInt(a.limit, 10) || 20, 1), 40);
  const hits = idx.records.filter((r) => {
    if (only && !only.includes(r.school)) return false;
    if (a.country && r.country !== String(a.country).toUpperCase()) return false;
    if (lv && r.level !== lv && r.level !== 'ALL') return false;
    if (a.major && !(r.majors || []).includes(a.major) && !(r.majors || []).includes('*')) return false;
    if (cats.length && !cats.includes(r.cat)) return false;
    return terms.every((t) => r._search.includes(t));
  });
  hits.sort(
    (x, y) =>
      (idx.schoolById.get(x.school)?.order || 0) - (idx.schoolById.get(y.school)?.order || 0) ||
      String(x.level).localeCompare(String(y.level)) ||
      (x.order || 0) - (y.order || 0)
  );
  return {
    total: hits.length,
    shown: Math.min(hits.length, limit),
    truncated: hits.length > limit,
    results: hits.slice(0, limit).map((r) =>
      Object.assign(recMeta(idx, r), {
        majors: (r.majors || []).map((m) => idx.majorName(m)),
        snippet: snippet(r, terms),
        hasNote: !!(r.note || r.advisorNote),
      })
    ),
  };
}

export function reqFullRecord(idx, r, budget = 6000) {
  const out = Object.assign(recMeta(idx, r), {
    majors: (r.majors || []).map((m) => idx.majorName(m)),
    cycle: r.verification?.cycle || idx.schoolById.get(r.school)?.cycle || '',
    zh: reqCut(r.zh, budget),
    en: reqCut(r.en, Math.floor(budget / 2)),
    stages: (r.stages || []).map((st) => ({
      stage: idx.stageName(st.k),
      title: st.t || st.ten || '',
      zh: reqCut(st.zh, Math.floor(budget / 2)),
      en: reqCut(st.en, Math.floor(budget / 3)),
    })),
    note: r.note || '',
    advisorNote: r.advisorNote || '',
    ielts: (r.ielts || []).map((x) => ({
      applies: x.p || x.pen || '',
      overall: x.o || '',
      minimum: x.m || '',
      note: x.n || '',
    })),
    src: (r.src || []).filter((u) => /^https?:\/\//i.test(u)),
    updated: r.updated || '',
    country: r.country || idx.schoolById.get(r.school)?.country || '',
    majorIds: (r.majors || []).slice(),
  });
  const extra = {};
  let room = 2000;
  for (const [k, v] of Object.entries(r)) {
    if (KNOWN_RECORD_FIELDS.has(k) || v === '' || v === null || v === undefined) continue;
    const val = typeof v === 'string' ? reqCut(v, 800) : v;
    const size = JSON.stringify(val).length;
    if (size > room) continue;
    extra[k] = val;
    room -= size;
  }
  if (Object.keys(extra).length) out.extra = extra;
  return out;
}

export function reqEvidence(idx, ids, majors, level) {
  if (!idx || !idx.connected || !ids.length) {
    return { records: [], dates: [], dataset: '' };
  }
  const records = [];
  const dates = [];
  for (const id of ids) {
    for (const major of majors.length ? majors : ['']) {
      const args = {
        schools: [id],
        major,
        level,
        limit: Math.max(2, Math.floor(24 / (ids.length * Math.max(1, majors.length)))),
      };
      const hits = reqToolSearch(idx, args).results;
      for (const hit of hits) {
        if (records.some((r) => r.id === hit.id) || records.length >= 24) continue;
        const record = reqFullRecord(idx, idx.recById.get(hit.id), 900);
        const { advisorNote, extra, ...safe } = record;
        records.push(safe);
      }
      for (const d of reqToolDeadlines(idx, args).results || []) {
        if (
          !dates.some(
            (x) =>
              x.id === id &&
              x.date === d.date &&
              x.kinds.join('|') === d.kinds.join('|') &&
              x.note === d.note
          )
        ) {
          dates.push({ ...d, id, ref: 'D' + (dates.length + 1) });
        }
      }
    }
  }
  return { records, dates: dates.slice(0, 30), dataset: idx.head.exportedAt || '' };
}
