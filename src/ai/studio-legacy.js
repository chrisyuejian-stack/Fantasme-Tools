import { secOn, secRead } from '../core/security.js';
import { loadReqIndex, reqEvidence, reqNorm, reqToolFindSchools } from '../req-provider/index.js';
import {
  FQAI_HEADERS,
  FqaiError,
  assistantBrave,
  editorCommons,
  editorImageType,
  editorList,
  editorModel,
  editorOfficial,
  editorRead,
  editorSchoolHost,
  editorText,
  editorUrl,
  fqaiConfig,
  fqaiDay,
  fqaiJSON,
  fqaiPick,
  fqaiSameOrigin,
  fqaiTables,
  fqaiTake,
  fqaiUser,
} from './core.js';

const assistantPrompts = {
  plan: `你是枫琴学生方案填表助手。editor.form 是生成器全部当前表单，含折叠栏与尚未保存手改，覆盖基本信息、测评、策略、学习路径、申请节点、课程计划、师资、院校、费用、分期、附页和章节显示。路径与值优先用 editor.form，fieldLabels 的 # 指任意数组索引；数组索引从 0 开始。只为顾问本轮要求给建议，保留其他已填写字段。localTemplates 带阶段、周期、课程组和中英文课程名。首选沿用当前周期、组名和排课方式，参考相似模板使用「基础专业课程」「核心专业课程」「作品集与面试」等实际组名，禁止统一用「课程安排」。课程英文优先沿用当前同名课程及课程库，缺少时提供英文候选。未知师资、学生信息、申请硬要求不能编造；缺关键信息就询问。已有方案的定点调整优先用 edits，不重建阶段。要同步算费用时 action=requote，先提供课量或频率的 edits，价格与目标差额由程序算。只做字段建议时 action=none。action=plan 用于从头起草或明确要求重建课程阶段；原阶段 id 沿用 editor.stages.id。沿用 quotePreferences 里的预算，顾问另给预算时采用最新目标。预算默认是上限，顾问明确要求贴近目标时才设 targetMode=near。报价目标只含课程；申请费、早鸟单列。不要推断单价或擅自减少课程类别；minimum 仅是供顾问确认的建议最低课量。early 是顾问明确给出的课程早鸟减免额。合理推算入学季注明假设。院校信息只引用 evidence，不把往年截止当作本季；若未对接院校库，提醒顾问在申请系统中核对。
只返回 JSON 对象。格式示例：{"reply":"","profile":{"major":"","entry":"","assumption":""},"action":"none","edits":[{"op":"set","path":"student.majorEN","value":"Vocal Performance","label":"英文专业方向"},{"op":"append","path":"keyDates.items","value":{"date":"2027-10-01","text":"顾问确认的申请节点"},"label":"新增申请节点"}],"stages":[{"id":"0","title":"暑期集训","start":"2027-07","end":"2027-08","goal":"","periods":[{"title":"暑期常规","start":"2027-07","end":"2027-08","weeks":8,"mode":"线下","groups":[{"name":"核心专业课程","courses":[{"cn":"声乐主课","en":"Voice Lessons","mode":"weekly","every":1,"times":2,"per":1,"min":45,"minimum":12}]}]}]}],"quote":{"target":80000,"targetMode":"ceiling","app":0,"early":0,"earlyDate":"","install":"none","payDates":[]}}。
edits 仅允许 set 已有的单一标量字段（勾选项用 JSON 布尔值）或 append 到已有数组，append 一次只能新增一个原生对象。仅当顾问明确要求重排章节时，允许 set order 为包含现有章节的完整新顺序。每次用实际路径逐项列出修改，改课程组请使用现有字段；新课程必须提供 cn 和 en。课程 mode 为 weekly、fixed 或 open，fixed 是总节数；weekly 使用 every、times、per、min、weeks。省略未知报价字段；没有联动要求不要填 stages 或费用字段。`,
  wx: `你是枫琴公众号助手。以 editor 当前文章为准，包含刚才手改。用户讨论单篇或院校系列选题时用 topics:[{"title":"","angle":""}] 给不同角度，建议结构时返回 outline，采纳结构后 task 为 draft 并使用 outline 起草。图片只从服务器候选中选，严禁编造图片或事实。曲目、申请要求等引用 evidence，院校介绍优先官网 web，参考稿仅供风格。不要输出 HTML。返回 JSON：{"reply":"","scope":"local|structure","outline":[{"title":"","type":"段落","goal":""}],"operations":[{"op":"add|update|delete|move|title","id":"已存在卡片的id","anchor":"已存在卡片的id","position":"before|after|end","block":{"type":"p|h|lead|table|keys|list|quote|note|div|cta","text":"","title":"","items":[],"rows":[["项目","要求"]]},"label":"给运营看的修改说明","refs":["资料编号"]}],"target":"需要跳转的卡片ID","refs":["引用编号"]}。outline 有内容时不返回 operations。任务 draft 先拟标题与现有卡片类型的正文、表格，已有实质正文时以追加为主，避免覆盖。任务 image 只回答选图位置，返回图片插入 anchor 的 id 或留空。普通局部编辑只允许修改 selected 本身，或在其紧邻位置新增和删除；远处具体内容只给 target。scope=structure 只用于整篇结构重排、增删卡片，不允许借此细改其他卡片内容。输出中不要引用未输入的资料，不确定的事实列为待核对。只有用户明确提出整篇结构时才把局部选中扩展到整篇。图片与文字分开采纳。`,
};

const sharePrefix = 'editor-share/v1/';
const clipPrefix = 'wx-clipboard/v1/';

export async function assistantTable(db) {
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS editor_shared_v54 (
        id TEXT PRIMARY KEY, kind TEXT NOT NULL, owner TEXT NOT NULL, title TEXT NOT NULL,
        tags TEXT NOT NULL, summary TEXT NOT NULL, use_ai INTEGER NOT NULL, doc TEXT NOT NULL, preview TEXT NOT NULL, created INTEGER NOT NULL
      )`
    )
    .run();
}

const assistantKind = (kind) => {
  if (!['plan', 'wx'].includes(kind)) throw new FqaiError(400, '工具类型无效');
  return kind;
};

const assistantList = async (db, kind, user) =>
  (
    await db
      .prepare(
        'SELECT id,kind,title,tags,summary,use_ai,doc,preview,created FROM editor_shared_v54 WHERE kind=? AND (?=0 OR owner=?) ORDER BY created DESC LIMIT 150'
      )
      .bind(kind, user?.role === 'viewer' ? 1 : 0, String(user?.id || ''))
      .all()
  ).results || [];

function assistantTerms(s) {
  return String(s || '').toLowerCase().match(/[a-z0-9]{2,}|[\u4e00-\u9fff]{2}/g)?.slice(0, 160) || [];
}

function assistantRelevant(items, query, n) {
  const terms = [...new Set(assistantTerms(query))];
  return items
    .map((item) => {
      const hay = [item.title, item.tags, item.summary, item.en, item.zh].filter(Boolean).join(' ').toLowerCase();
      return { item, score: terms.reduce((sum, term) => sum + (hay.includes(term) ? term.length : 0), 0) };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, n)
    .map((x) => x.item);
}

async function assistantShare(req, env, url, kind, user) {
  const db = env.DB;
  const bucket = env.MEDIA;
  if (!bucket) throw new FqaiError(503, '请先为工具站绑定 R2 存储 MEDIA');
  await assistantTable(db);
  const id = url.searchParams.get('id');
  const part = url.searchParams.get('part');
  if (req.method === 'GET' && id) {
    if (!/^[a-f0-9-]{36}$/.test(id) || !['doc', 'preview'].includes(part)) {
      throw new FqaiError(400, '资料地址无效');
    }
    const row = await db
      .prepare('SELECT doc,preview FROM editor_shared_v54 WHERE id=? AND kind=? AND (?=0 OR owner=?)')
      .bind(id, kind, user.role === 'viewer' ? 1 : 0, String(user.id))
      .first();
    const object = row?.[part] && (await bucket.get(row[part]));
    if (!object) throw new FqaiError(404, '没有这份文件');
    const headers = new Headers(FQAI_HEADERS);
    object.writeHttpMetadata(headers);
    if (part === 'doc') headers.set('content-disposition', 'attachment; filename="reference.json"');
    return new Response(object.body, { headers });
  }
  if (req.method === 'GET') {
    const rows = await assistantList(db, kind, user);
    const q = editorText(url.searchParams.get('q'), 100).toLowerCase();
    return fqaiJSON({
      items: rows
        .filter((x) => !q || [x.title, x.tags].join(' ').toLowerCase().includes(q))
        .map(({ summary, doc, preview, ...x }) => ({ ...x, doc: !!doc, preview: !!preview })),
    });
  }
  if (req.method !== 'POST') throw new FqaiError(405, '不支持的操作');
  const bytes = await editorRead(req, 16 * 1024 * 1024);
  let form;
  try {
    form = await new Response(bytes, { headers: { 'content-type': req.headers.get('content-type') || '' } }).formData();
  } catch (_) {
    throw new FqaiError(400, '上传文件格式有误');
  }
  const title = editorText(form.get('title'), 120);
  const tags = editorText(form.get('tags'), 200);
  const summary = editorText(form.get('summary'), 9000);
  const use = form.get('use_ai') === '1';
  const files = [
    ['doc', form.get('doc')],
    ['preview', form.get('preview')],
  ].filter(([, f]) => f instanceof File && f.size);
  if (!title || !files.length || (use && !summary)) {
    throw new FqaiError(400, '请填写标题和文件，允许 AI 参考时还需填写已核对的参考摘要');
  }
  if (kind === 'plan' && !files.some(([p]) => p === 'doc')) {
    throw new FqaiError(400, '学生方案需要可编辑的 JSON 原稿');
  }
  const newId = crypto.randomUUID();
  const keys = { doc: '', preview: '' };
  const checked = [];
  for (const [name, file] of files) {
    const content = new Uint8Array(await file.arrayBuffer());
    let type = 'application/json';
    if (name === 'doc') {
      let parsed;
      try {
        parsed = JSON.parse(new TextDecoder().decode(content));
      } catch (_) {
        throw new FqaiError(400, '原稿必须是有效的 JSON');
      }
      if (
        kind === 'plan'
          ? !parsed.student || !Array.isArray(parsed.path?.stages)
          : parsed.kind !== 'fq-wx-doc' || !Array.isArray(parsed.doc?.blocks)
      ) {
        throw new FqaiError(400, '请上传对应工具导出的原稿');
      }
    } else if (kind === 'plan' && new TextDecoder().decode(content.subarray(0, 5)) === '%PDF-') {
      type = 'application/pdf';
    } else {
      [, type] = editorImageType(content);
    }
    checked.push({ name, content, type });
  }
  try {
    for (const { name, content, type } of checked) {
      keys[name] = sharePrefix + kind + '/' + newId + '/' + name;
      await bucket.put(keys[name], content, { httpMetadata: { contentType: type, cacheControl: 'private, no-store' } });
    }
    await db
      .prepare(
        'INSERT INTO editor_shared_v54 (id,kind,owner,title,tags,summary,use_ai,doc,preview,created) VALUES (?,?,?,?,?,?,?,?,?,?)'
      )
      .bind(newId, kind, user.id, title, tags, summary, use ? 1 : 0, keys.doc, keys.preview, Date.now())
      .run();
  } catch (e) {
    const committed = await db.prepare('SELECT id FROM editor_shared_v54 WHERE id=?').bind(newId).first().catch(() => null);
    if (!committed) await Promise.allSettled(Object.values(keys).filter(Boolean).map((k) => bucket.delete(k)));
    if (!committed) throw e;
  }
  return fqaiJSON({ id: newId });
}

async function assistantCommons(query) {
  if (!query) return [];
  return editorCommons({ en: query, id: '' });
}

async function assistantClip(req, env, url) {
  if (!env.MEDIA) throw new FqaiError(503, '未绑定 MEDIA');
  const bytes = await editorRead(req, 5 * 1024 * 1024);
  const [ext, type] = editorImageType(bytes);
  const id = crypto.randomUUID() + '.' + ext;
  await env.MEDIA.put(clipPrefix + id, bytes, {
    httpMetadata: { contentType: type },
    customMetadata: { until: String(Date.now() + 86400000) },
  });
  return fqaiJSON({ url: new URL('/wx-clipboard/' + id, url.origin).href });
}

export async function assistantClipRead(req, env, url) {
  const id = url.pathname.slice('/wx-clipboard/'.length);
  if (!env.MEDIA || !/^[a-f0-9-]{36}\.(jpg|png|webp)$/.test(id) || !['GET', 'HEAD'].includes(req.method)) {
    return new Response(null, { status: 404 });
  }
  const file = await (req.method === 'HEAD' ? env.MEDIA.head(clipPrefix + id) : env.MEDIA.get(clipPrefix + id));
  if (!file || !(Number(file.customMetadata?.until) > Date.now())) return new Response(null, { status: 404 });
  const headers = new Headers(FQAI_HEADERS);
  file.writeHttpMetadata(headers);
  return new Response(file.body || null, { headers });
}

async function assistantChat(body, kind, env, cfg, user) {
  const db = env.DB;
  const idx = await loadReqIndex(env);
  const message = editorText(body.message, 3000);
  if (!message || !body.editor || typeof body.editor !== 'object') {
    throw new FqaiError(400, '缺少对话或编辑器状态');
  }
  const query = [
    message,
    body.editor.title,
    body.editor.major,
    ...editorList(body.history)
      .filter((x) => x?.role === 'user')
      .slice(-4)
      .map((x) => x.content),
  ]
    .filter(Boolean)
    .join(' ');
  const normalized = reqNorm(query);
  const named = idx.schools.filter((s) =>
    [s.id, s.zh, s.en, s.abbr].filter((x) => x && String(x).length > 2).some((x) => normalized.includes(reqNorm(x)))
  );
  const majors = editorList(idx.tax.majors)
    .filter((m) => [m.zh, m.en].filter(Boolean).some((x) => normalized.includes(reqNorm(x))))
    .map((m) => m.id)
    .slice(0, 3);
  const level = /本科|undergrad|\bug\b/i.test(query) ? 'UG' : /硕士|研究生|postgrad|\bpg\b/i.test(query) ? 'PG' : '';
  const country = /英国|\buk\b/i.test(query) ? 'UK' : /美国|\busa?\b/i.test(query) ? 'US' : '';
  const inferred =
    idx.connected && majors.length
      ? majors
          .flatMap((major) => reqToolFindSchools(idx, { major, level, country, limit: 7 }).results)
          .filter((s) => ['offers', 'related'].includes(s.status))
          .map((s) => idx.schoolById.get(s.school))
          .filter(Boolean)
      : [];
  const schools = [...new Map((named.length ? named : inferred).map((s) => [s.id, s])).values()].slice(0, 5);
  const evidence = reqEvidence(idx, schools.map((x) => x.id), majors, level);
  if (evidence.records.length) {
    await secRead(env, user, 'legacy-ai', 'reqs', '', evidence.records.length);
  }
  const web = [];
  const images = [];
  if (body.online === true) {
    await fqaiTake(db, user, 'verify', cfg.dailyVerify);
    const pictureTask = kind === 'wx' && (body.task === 'image' || body.task === 'draft' || /配图|图片|照片|封面/.test(message));
    const imageTerms = /舞台|演出|音乐会|试镜/.test(message)
      ? 'music concert stage'
      : /琴房|排练|录音/.test(message)
      ? 'music rehearsal room'
      : 'conservatoire music campus';
    const q = schools[0]?.en || imageTerms;
    const braveQuery = schools.length
      ? (schools.map((x) => x.en || x.zh).join(' ') + ' music admissions audition').slice(0, 150)
      : message.slice(0, 140);
    const [official, commons, search] = await Promise.all([
      Promise.all(schools.slice(0, 3).map(editorOfficial)),
      pictureTask ? assistantCommons(q) : [],
      assistantBrave(env, braveQuery),
    ]);
    official.forEach((p, i) => {
      if (!p) return;
      web.push({ url: p.url, title: p.title, text: p.text, kind: '学校官网' });
      if (pictureTask && p.image) {
        images.push({ school: schools[i].id, url: p.image, source: p.url, title: '学校官网配图', license: '需确认使用许可' });
      }
    });
    images.push(...commons);
    web.push(...search.filter((x) => !web.some((p) => p.url === x.url)));
  }
  const webData = web.map((x, i) => ({ ...x, ref: 'W' + (i + 1) }));
  let shared = [];
  if (env.MEDIA) {
    await assistantTable(db);
    shared = assistantRelevant((await assistantList(db, kind, user)).filter((x) => x.use_ai), query, 4).map(
      ({ id, title, tags, summary }) => ({ id, title, tags, summary: editorText(summary, 3400) })
    );
  }
  const data = await editorModel(cfg, user, db, kind, assistantPrompts[kind], {
    today: fqaiDay(),
    message,
    task: editorText(body.task, 30),
    editor: body.editor,
    whole: body.whole === true,
    history: editorList(body.history)
      .slice(-10)
      .map((x) => ({ role: x.role === 'assistant' ? 'assistant' : 'user', content: editorText(x.content, 1200) })),
    latestChanges: editorList(body.changes).slice(0, 24),
    quotePreferences: kind === 'plan' ? body.quotePreferences : undefined,
    outline: editorList(body.outline).slice(0, 20),
    localTemplates: editorList(body.templates).slice(0, 5),
    shared,
    evidence,
    reqConnected: idx.connected,
    web: webData,
    schools: schools.map(({ id, zh, en, web: w }) => ({ id, zh, en, web: w })),
    images: images.map(({ title, license }) => ({ title, license })),
  });
  const sources = [
    ...evidence.records.map((r) => ({
      ref: r.id,
      label: [r.school, r.prog, r.catName, r.cycle].filter(Boolean).join(' · '),
      url: r.src?.[0] || '',
    })),
    ...evidence.dates.map((r) => ({
      ref: r.ref,
      label: [r.school, r.date, r.note].filter(Boolean).join(' · '),
      url: idx.schoolById.get(r.id)?.web || '',
    })),
    ...webData.map((x) => ({ ref: x.ref, label: (x.kind || '') + ' · ' + (x.title || x.url), url: x.url })),
  ];
  let rates = {};
  if (kind === 'plan' && user.role !== 'viewer' && env.AI_COURSE_RATES) {
    try {
      const book = JSON.parse(env.AI_COURSE_RATES);
      rates = Object.fromEntries(
        Object.entries(book)
          .filter(([k, v]) => k.length < 120 && Number.isFinite(+v) && +v >= 0 && +v < 100000)
          .slice(0, 200)
      );
    } catch (_) {}
  }
  return fqaiJSON({
    data,
    sources,
    rates,
    images: images.slice(0, 8),
    shared: shared.map(({ id, title }) => ({ id, title })),
    online: body.online === true,
    webCount: web.length,
    reqConnected: idx.connected,
  });
}

export async function assistantRoute(req, env, url) {
  try {
    if (!env.DB) throw new FqaiError(503, '工具站未绑定数据库 DB');
    const cfg = fqaiConfig(env);
    const user = await fqaiUser(req, env.DB, cfg);
    if (
      !String(env.EDITOR_AI_ROLES || 'admin,editor')
        .split(',')
        .map((x) => x.trim())
        .includes(user.role)
    ) {
      throw new FqaiError(403, '当前账号未开通编辑器助手');
    }
    if (user.role === 'viewer' && !secOn(env.VIEWER_TOOLS)) {
      throw new FqaiError(403, '这个工具没有对只读账号开放');
    }
    const action = url.pathname.slice('/api/studio-ai/'.length);
    if (action === 'status' && req.method === 'GET') {
      return fqaiJSON({ enabled: !!cfg.apiKey, storage: !!env.MEDIA, reqConnected: !!String(env.REQ_API_URL || '').trim() });
    }
    if (req.method !== 'GET') fqaiSameOrigin(req);
    if (action === 'share') return await assistantShare(req, env, url, assistantKind(url.searchParams.get('kind')), user);
    if (req.method !== 'POST') throw new FqaiError(405, '不支持的操作');
    if (action === 'clipboard') return await assistantClip(req, env, url);
    const body = JSON.parse(new TextDecoder().decode(await editorRead(req, 600000)));
    if (action === 'image') {
      const image = editorUrl(body.url);
      const idx = await loadReqIndex(env);
      if (!image || !(image.hostname === 'upload.wikimedia.org' || editorSchoolHost(idx.schoolById.get(body.school) || {}, image))) {
        throw new FqaiError(400, '请选官网或 Wikimedia 提供的候选图');
      }
      const res = await fetch(image, { redirect: 'error', signal: AbortSignal.timeout(10000) });
      if (!res.ok) throw new FqaiError(502, '图片下载失败，请更换候选图');
      const bytes = await editorRead(res, 5 * 1024 * 1024);
      return new Response(bytes, { headers: { ...FQAI_HEADERS, 'Content-Type': editorImageType(bytes)[1] } });
    }
    if (action === 'chat') {
      if (!cfg.apiKey) throw new FqaiError(503, '请在 Cloudflare 中配置 DEEPSEEK_API_KEY');
      await fqaiTables(env.DB);
      return await assistantChat(body, assistantKind(body.kind), env, fqaiPick(cfg, body.mode), user);
    }
    throw new FqaiError(404, '接口不存在');
  } catch (e) {
    return fqaiJSON(
      {
        message:
          e instanceof SyntaxError ? '请求格式不正确' : e.status ? e.message : '编辑器助手暂时不可用，请重试',
      },
      e.status || (e instanceof SyntaxError ? 400 : 500)
    );
  }
}
