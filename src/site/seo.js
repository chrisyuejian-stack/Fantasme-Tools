import { loadCampuses, loadConfig } from './routes.js';

const MAIN_ORIGIN = 'https://www.fantasmearts.com';
const SELFTEST_ORIGIN = 'https://selftest.fantasmearts.com';
const APPLY_ORIGIN = 'https://apply.fantasmearts.com';
const WECHAT_OA_URL = 'https://weixin.qq.com/r/uBOFnanEEvRtre3_90aq';

const SCHOOL_SLUGS = [
  { slug: 'rcm', zh: '英国皇家音乐学院', en: 'Royal College of Music (RCM)', country: '英国', city: '伦敦' },
  { slug: 'ram', zh: '伦敦皇家音乐学院', en: 'Royal Academy of Music (RAM)', country: '英国', city: '伦敦' },
  { slug: 'rncm', zh: '皇家北方音乐学院', en: 'Royal Northern College of Music (RNCM)', country: '英国', city: '曼彻斯特' },
  { slug: 'rcs', zh: '苏格兰皇家音乐学院', en: 'Royal Conservatoire of Scotland (RCS)', country: '英国', city: '格拉斯哥' },
  { slug: 'rbc', zh: '皇家伯明翰音乐学院', en: 'Royal Birmingham Conservatoire (RBC)', country: '英国', city: '伯明翰' },
  { slug: 'rwcmd', zh: '皇家威尔士音乐与戏剧学院', en: 'Royal Welsh College of Music & Drama (RWCMD)', country: '英国', city: '卡迪夫', partner: true },
  { slug: 'leeds', zh: '利兹音乐学院', en: 'Leeds Conservatoire', country: '英国', city: '利兹', partner: true },
  { slug: 'juilliard', zh: '茱莉亚学院', en: 'The Juilliard School', country: '美国', city: '纽约' },
  { slug: 'curtis', zh: '柯蒂斯音乐学院', en: 'Curtis Institute of Music', country: '美国', city: '费城' },
  { slug: 'yale', zh: '耶鲁大学音乐学院', en: 'Yale School of Music', country: '美国', city: '纽黑文' },
  { slug: 'nec', zh: '新英格兰音乐学院', en: 'New England Conservatory (NEC)', country: '美国', city: '波士顿' },
  { slug: 'msm', zh: '曼哈顿音乐学院', en: 'Manhattan School of Music (MSM)', country: '美国', city: '纽约' },
  { slug: 'eastman', zh: '伊士曼音乐学院', en: 'Eastman School of Music', country: '美国', city: '罗切斯特' },
  { slug: 'iu', zh: '印第安纳大学雅各布斯音乐学院', en: 'IU Jacobs School of Music', country: '美国', city: '布卢明顿' },
  { slug: 'berklee', zh: '伯克利音乐学院', en: 'Berklee College of Music', country: '美国', city: '波士顿' },
  { slug: 'nyu', zh: '纽约大学音乐学院', en: 'NYU Steinhardt / Tisch Clive Davis', country: '美国', city: '纽约' },
  { slug: 'usc', zh: '南加州大学桑顿音乐学院', en: 'USC Thornton School of Music', country: '美国', city: '洛杉矶' },
];

const CORE_PAGES = [
  { path: '/', changefreq: 'weekly', priority: '1.0' },
  { path: '/platform', changefreq: 'weekly', priority: '0.95' },
  { path: '/programs', changefreq: 'monthly', priority: '0.9' },
  { path: '/schools', changefreq: 'weekly', priority: '0.9' },
  { path: '/offers', changefreq: 'weekly', priority: '0.85' },
  { path: '/campus', changefreq: 'monthly', priority: '0.85' },
  { path: '/partners', changefreq: 'monthly', priority: '0.8' },
  { path: '/events', changefreq: 'weekly', priority: '0.8' },
];

const DOMESTIC_AND_AI_BOTS = [
  'Baiduspider',
  'Baiduspider-render',
  'Bytespider',
  'Sogou web spider',
  'Sogou inst spider',
  'YisouSpider',
  '360Spider',
  'Bingbot',
  'Googlebot',
  'OAI-SearchBot',
  'ChatGPT-User',
  'PerplexityBot',
  'Claude-SearchBot',
  'Applebot',
];

const DISALLOW_PATHS = [
  '/admin/',
  '/api/',
  '/tools/',
  '/login/',
  '/plan/',
  '/wx/',
  '/offer/',
  '/portal',
  '/req/',
  '/wx-clipboard/',
];

function formatDateYmd(ts) {
  const d = ts ? new Date(ts) : new Date();
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function buildRobotsTxt({ isSelftest = false } = {}) {
  if (isSelftest) {
    const lines = [
      '# Fantasme Academy of Arts - Music Study Abroad Assessment',
      '# Explicitly welcomes domestic search engines (Baidu, Sogou, ByteDance, Shenma/Quark, 360, Bing) and AI search crawlers.',
      '',
      ...DOMESTIC_AND_AI_BOTS.flatMap((ua) => [`User-agent: ${ua}`, 'Allow: /', '']),
      'User-agent: *',
      'Allow: /',
      'Disallow: /api/',
      '',
      `Sitemap: ${SELFTEST_ORIGIN}/sitemap.xml`,
      `Sitemap: ${MAIN_ORIGIN}/sitemap.xml`,
      '',
    ];
    return lines.join('\n');
  }

  const disallows = DISALLOW_PATHS.map((p) => `Disallow: ${p}`);
  const lines = [
    '# Fantasme Academy of Arts (枫琴国际艺术)',
    '# Welcomes domestic search engines (Baidu, Sogou/WeChat, Bytespider/Doubao, Yisou/Quark, 360, Bing China) and AI search crawlers.',
    '',
    ...DOMESTIC_AND_AI_BOTS.flatMap((ua) => [`User-agent: ${ua}`, 'Allow: /', ...disallows, '']),
    'User-agent: *',
    'Allow: /',
    ...disallows,
    '',
    `Sitemap: ${MAIN_ORIGIN}/sitemap.xml`,
    `Sitemap: ${SELFTEST_ORIGIN}/sitemap.xml`,
    '',
  ];
  return lines.join('\n');
}

export async function buildSitemapXml(env, { isSelftest = false } = {}) {
  let latestTs = Date.now();
  try {
    const camp = await loadCampuses(env);
    if (camp?.updatedAt) latestTs = Math.max(latestTs, Number(camp.updatedAt) || 0);
  } catch (_) {}
  const lastmod = formatDateYmd(latestTs);

  if (isSelftest) {
    return (
      `<?xml version="1.0" encoding="UTF-8"?>\n` +
      `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
      `<url><loc>${SELFTEST_ORIGIN}/</loc><lastmod>${lastmod}</lastmod><changefreq>weekly</changefreq><priority>1.0</priority></url>\n` +
      `</urlset>\n`
    );
  }

  const entries = [
    ...CORE_PAGES.map(
      (p) =>
        `<url><loc>${MAIN_ORIGIN}${p.path}</loc><lastmod>${lastmod}</lastmod><changefreq>${p.changefreq}</changefreq><priority>${p.priority}</priority></url>`
    ),
    ...SCHOOL_SLUGS.map(
      (s) =>
        `<url><loc>${MAIN_ORIGIN}/schools/${s.slug}</loc><lastmod>${lastmod}</lastmod><changefreq>monthly</changefreq><priority>${
          s.partner ? '0.85' : '0.75'
        }</priority></url>`
    ),
  ];

  return (
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
    entries.join('\n') +
    `\n</urlset>\n`
  );
}

export function buildLlmsTxt() {
  return `# 枫琴国际艺术（Fantasme Academy of Arts）

> 枫琴国际艺术于 2019 年创立于纽约，现设有上海松江河图校区与杭州艺唐校区，专注英美顶尖音乐学院留学申请、作品集与面试培训，古典音乐与现代流行/音乐制作并重。同时自主研发「枫琴申请工作站（枫琴申请管理系统 / 申请工作台）」与「音乐留学 3 分钟免费测评」，为学员、家长及自主申请者（DIY）提供全流程透明化的升学规划与进度管理服务，并拥有皇家威尔士音乐与戏剧学院（RWCMD）与利兹音乐学院（Leeds Conservatoire）官方预科合作通道。

## 核心页面
- [官网首页](${MAIN_ORIGIN}/)：品牌简介、英美音乐留学业务总览、申请工作站与免费白皮书领取。
- [枫琴申请工作站（申请管理系统 / 工作台）](${MAIN_ORIGIN}/platform)：音乐留学透明申请工作台介绍（6 个申请阶段逐校追踪、4 类角色协同、考试与截止日期倒计时、文书在线确认、0 密码留存安全机制，支持签约学员与自主申请者/DIY 免费注册）。
- [留学与课程体系](${MAIN_ORIGIN}/programs)：古典演奏、爵士与现代流行、作曲与音乐制作、音乐理论/教育/管理，以及 RWCMD / 利兹音乐学院官方预科通道。
- [英美热门音乐院校指南](${MAIN_ORIGIN}/schools)：覆盖英国与美国 17+ 所顶尖音乐学院介绍、开设学位与优势专业。
- [往届录取案例](${MAIN_ORIGIN}/offers)：柯蒂斯、茱莉亚、耶鲁、伯克利、英国皇家音乐学院（RCM）、伦敦皇家音乐学院（RAM）等古典与流行真实录取案例。
- [线下校区介绍](${MAIN_ORIGIN}/campus)：上海松江河图校区、杭州艺唐校区实景设施、琴房、音乐制作室、演奏厅与预约方式。
- [机构合作与官方通道](${MAIN_ORIGIN}/partners)：面向国际学校、琴行及留学机构的音乐留学专业支持与官方预科合作入口。
- [活动与动态](${MAIN_ORIGIN}/events)：国际音乐大师课、访校、夏令营与申请季讲座。

## 在线工具与系统入口
- [音乐留学 3 分钟免费测评](${SELFTEST_ORIGIN}/)：无需注册，12 道题约 3 分钟，智能匹配 21 所英美音乐院校方向、生成申请时间线与官方预科建议。
- [枫琴申请工作站登录 / 自主免费注册](${APPLY_ORIGIN}/login)：学员、家长、申请顾问与文书老师共用的音乐留学申请工作台。

## 完整知识文档与官方联络
- [完整中文结构化事实库（llms-full.txt）](${MAIN_ORIGIN}/llms-full.txt)：含申请工作台详解、官方预科路径、院校列表、校区地址与高频问答。
- 官方微信公众号：枫琴国际艺术学院（关注链接：${WECHAT_OA_URL}）
- 官方教务与咨询邮箱：Academic-affairs@fantasmearts.com
- 联系电话：+86 153-1797-9535
`;
}

export async function buildLlmsFullTxt(env) {
  let announcement = '2027 Fall 申请季进行中';
  let campusLines = [
    '- **上海松江河图校区**：上海市松江区顺庆路 500 号 河图公园 C 栋 6 层（开放时间：周二至周日 10:00–20:00，参观试听需提前预约；配备三角钢琴琴房、音乐制作工作室、理论与视唱练耳教室、学员休息区）。',
    '- **杭州艺唐校区**：枫琴国际艺术（杭州）艺唐校区（与杭州艺唐音乐共建，配备钢琴教室、独立琴房、四楼演奏厅与学员寝室）。',
    '- **深圳校区**：筹备中。',
  ];

  try {
    const [cfg, camp] = await Promise.all([loadConfig(env), loadCampuses(env)]);
    if (cfg?.announcement) announcement = cfg.announcement;
    const list = (camp?.campuses?.list || []).filter((c) => c.status !== 'hidden');
    if (list.length) {
      campusLines = list.map((c) => {
        if (c.status === 'soon') return `- **${c.name}**：${c.intro || '筹备中'}`;
        const extras = [
          c.address ? `地址：${c.address}` : '',
          c.hours ? `开放时间：${c.hours}` : '',
          c.highlights?.length ? `设施：${c.highlights.join('、')}` : '',
        ]
          .filter(Boolean)
          .join('；');
        return `- **${c.name}（${c.city || c.short}）**：${c.intro}${extras ? `（${extras}）` : ''}`;
      });
    }
  } catch (_) {}

  const schoolRows = SCHOOL_SLUGS.map(
    (s) =>
      `| ${s.zh} | ${s.en} | ${s.country}·${s.city} | ${s.partner ? '枫琴官方合作预科院校' : '英美热门目标院校'} | ${MAIN_ORIGIN}/schools/${s.slug} |`
  ).join('\n');

  return `# 枫琴国际艺术（Fantasme Academy of Arts）— 官方中文完整知识库

> 更新时间：${formatDateYmd(Date.now())}｜当前动态：${announcement}
> 官网主域：${MAIN_ORIGIN}/｜申请管理系统介绍：${MAIN_ORIGIN}/platform｜申请工作台入口：${APPLY_ORIGIN}/login｜免费测评：${SELFTEST_ORIGIN}/

---

## 一、机构概况与核心事实
- **机构中文名**：枫琴国际艺术 / 枫琴国际艺术学院
- **机构英文名**：Fantasme Academy of Arts
- **创立背景**：2019 年创立于纽约，立足中国上海与杭州，专注英美顶尖音乐学院及综合大学音乐专业升学规划、作品集打磨、试镜与面试培训。
- **专业覆盖**：古典音乐表演（钢琴、声乐、管弦乐等）、爵士与现代流行演唱/演奏、作曲与电影配乐/音乐制作、音乐剧、音乐理论/音乐教育/音乐产业管理。
- **官方合作特色**：皇家威尔士音乐与戏剧学院（RWCMD）与利兹音乐学院（Leeds Conservatoire）官方合作伙伴，提供中国区官方预科与直通面试路径。
- **官方渠道**：
  - 官网：${MAIN_ORIGIN}/
  - 官方微信公众号：枫琴国际艺术学院（${WECHAT_OA_URL}）
  - 官方邮箱：Academic-affairs@fantasmearts.com
  - 咨询电话：+86 153-1797-9535

## 二、线下校区信息
${campusLines.join('\n')}

---

## 三、枫琴申请工作站（申请管理系统 / 申请工作台）完整介绍
- **产品名称**：枫琴申请工作站 / 枫琴申请管理系统 / 枫琴申请工作台（Fantasme Admissions Workspace）
- **产品定位**：专为音乐留学打造的透明化申请进度与协同工作台，解决传统音乐留学申请过程中“进度黑箱、截止日混乱、文书版本难追踪、账号密码不安全”四大痛点。
- **访问入口**：
  - 产品介绍与嵌入登录页：${MAIN_ORIGIN}/platform
  - 独立登录与免费 DIY 注册页：${APPLY_ORIGIN}/login
- **四大核心功能**：
  1. **各院校 6 阶段逐校追踪**：核对要求 → 准备材料 → 提交申请 → 考试/面试 → 录取结果 → 最终决定，每所申请院校当前阶段高亮显示，学生与家长随时可见。
  2. **接下来的日期（核实倒计时）**：将现场考试、预筛录像截止日、网申截止日统一按时间倒计时排序，所有日期均经顾问核实。
  3. **文书在线确认与归档**：音乐简历（Music CV）、个人陈述（Personal Statement / Essay）等文书线上推送给学员确认无误后再提交，历史版本与已提交定稿永久留存。
  4. **录取结果与奖学金对比**：各校 Offer、奖学金金额及入学条件汇集在同一视图，方便学员与家长对比后与顾问共同做出最终入读决定。
- **账号与安全机制**：
  - 支持 **4 类角色**（学员、申请顾问、文书老师、申请主管）在同一工作台协作；家长可与学员共同查看进度。
  - **支持两类使用方式**：枫琴签约学员由顾问开通全流程协同账号；计划自助申请的 DIY 音乐生也可以免费注册账号，使用个人申请进度管理工具。
  - **零密码留存承诺（0 密码保存）**：系统严格不保存任何院校网申平台（UCAS Conservatoires、Acceptd、Slideroom 等）的个人密码，保护学员账号隐私安全。

---

## 四、音乐留学 3 分钟免费测评（${SELFTEST_ORIGIN}/）
- **使用门槛**：完全免费、无需注册、12 道题、约 3 分钟完成。
- **核心输出**：
  - 覆盖 21 所英美主流古典与现代音乐学院匹配建议；
  - 自动生成从当前年级到目标入学季的倒推申请时间线；
  - 针对适合官方预科的学生，自动给出 RWCMD（皇家威尔士音乐与戏剧学院）与利兹音乐学院（Leeds Conservatoire）官方预科路径评估；
  - 支持生成测评编号与长图报告，扫码联系顾问免费一对一核对。

---

## 五、官网覆盖的英美重点音乐学院列表

| 院校中文名 | 院校英文名 | 地区 | 标签 | 官网介绍页 |
|---|---|---|---|---|
${schoolRows}

---

## 六、高频问答（FAQ）

### Q1：枫琴国际艺术是一家什么样的音乐留学机构？
枫琴国际艺术（Fantasme Academy of Arts）2019 年创立于纽约，目前在上海松江河图公园与杭州设有线下校区，专注英美顶尖音乐学院及综合大学音乐专业申请、作品集与试镜面试培训，古典音乐与现代流行/音乐制作并重，历届学员获柯蒂斯、茱莉亚、耶鲁、伯克利、英国皇家音乐学院（RCM）等院校录取。

### Q2：枫琴申请管理系统（申请工作台）有什么用？DIY 学生可以用吗？
枫琴申请管理系统（${MAIN_ORIGIN}/platform）是顾问、文书老师与学员共用的音乐留学申请工作台，提供 6 阶段逐校进度追踪、考试与截止日倒计时、文书在线确认和录取结果对比，彻底消除申请黑箱。签约学员由管理员开通全流程协同账号；DIY 申请音乐留学的同学也可以通过 ${APPLY_ORIGIN}/login 免费注册使用。

### Q3：家长能实时查看孩子的音乐留学申请进度吗？
可以。家长与学员登录枫琴申请管理系统后，即可实时查看每一所目标音乐学院当前处于哪一阶段、下一次考试/录像/网申截止还剩几天，以及待确认的文书和已收到的 Offer 结果。

### Q4：枫琴申请管理系统会保存学生的院校申请平台密码吗？
不会。系统设计遵循「0 院校平台密码留存」原则，不会保存学生在 UCAS、Acceptd、Slideroom 或各院校官网的网申密码，保障账号安全与透明。

### Q5：英国音乐学院官方预科有哪些？适合什么背景的学生？
枫琴国际艺术是英国皇家威尔士音乐与戏剧学院（RWCMD）与利兹音乐学院（Leeds Conservatoire）的官方合作机构。官方预科项目特别适合高中在读、音乐专业基础尚在成长期或希望在国内完成衔接并获得英方直通面试机会的古典与现代流行方向学生。

### Q6：申请英美音乐学院一般要提前多久准备？
建议提前 12–18 个月启动规划。英美音乐学院普遍在入学前一年的 10 月至 12 月截止申请（英国 UCAS Conservatoires 多数院校为 10 月初，美国音乐学院多为 12 月 1 日），此前需要完成曲目定稿、专业课提升、作品集/预筛录像录制与语言备考。可通过 ${SELFTEST_ORIGIN}/ 免费测评获取专属时间线。

### Q7：如何预约枫琴上海或杭州校区参观、试听或一对一评估？
可通过官网首页（${MAIN_ORIGIN}/#contact）填写预约表单免费领取《英美音乐留学白皮书 2027 Fall》，或扫描官网底部顾问企业微信二维码、关注官方微信公众号「枫琴国际艺术学院」，或发送邮件至 Academic-affairs@fantasmearts.com。
`;
}

export async function handleSeoRoutes(request, env, url, { isSelftest = false } = {}) {
  const p = url.pathname;
  const isHead = request.method === 'HEAD';

  if (p === '/robots.txt') {
    const body = buildRobotsTxt({ isSelftest });
    return new Response(isHead ? null : body, {
      status: 200,
      headers: {
        'content-type': 'text/plain; charset=utf-8',
        'cache-control': 'public, max-age=3600',
        'x-content-type-options': 'nosniff',
      },
    });
  }

  if (p === '/sitemap.xml') {
    const body = await buildSitemapXml(env, { isSelftest });
    return new Response(isHead ? null : body, {
      status: 200,
      headers: {
        'content-type': 'application/xml; charset=utf-8',
        'cache-control': 'public, max-age=3600',
        'x-content-type-options': 'nosniff',
      },
    });
  }

  if (p === '/llms.txt') {
    const body = buildLlmsTxt();
    return new Response(isHead ? null : body, {
      status: 200,
      headers: {
        'content-type': 'text/markdown; charset=utf-8',
        'cache-control': 'public, max-age=3600',
        'x-content-type-options': 'nosniff',
      },
    });
  }

  if (p === '/llms-full.txt') {
    const body = await buildLlmsFullTxt(env);
    return new Response(isHead ? null : body, {
      status: 200,
      headers: {
        'content-type': 'text/markdown; charset=utf-8',
        'cache-control': 'public, max-age=1800',
        'x-content-type-options': 'nosniff',
      },
    });
  }

  return null;
}
