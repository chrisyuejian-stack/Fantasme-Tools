/* Server-side protected plan presets, stage splitter, and metrics engine. */
export const S2_STAGE_TYPES = { foundation: '磨合与基础', regular: '专业提升', summer: '暑期线下集训', app: '申请季' };
export function s2Month(s) {
  const m = /^(\d{4})-(\d{2})$/.exec(String(s || ''));
  return m ? +m[1] * 12 + (+m[2] - 1) : null;
}
export function s2MonthStr(n) {
  return Math.floor(n / 12) + '-' + String((n % 12) + 1).padStart(2, '0');
}
export function s2Weeks(a, b) {
  const da = Date.UTC(Math.floor(a / 12), a % 12, 1);
  const db = Date.UTC(Math.floor(b / 12), (b % 12) + 1, 1);
  return Math.max(1, Math.round((db - da) / 864e5 / 7));
}

export const secPrivate = (()=>{
const LIB = {
  teachers: [
    { name: '陈玥见 博士 DMA', bio: '茱莉亚音乐学院音乐艺术博士，上海音乐学院管风琴艺术中心艺术家，美国C. V. Starr博士基金会成员，天津茱莉亚学院音乐理论系教师。' },
    { name: '张咏 博士 DMA', bio: '印第安纳大学音乐艺术博士（音乐键盘与音乐教育双专业），视唱练耳专业导师，枫琴申请主管。' },
    { name: 'Prof. Elizabeth Byrne', bio: '女高音歌唱家、伦敦大学皇家霍洛威学院现任声乐教授；曾执教于英国剑桥大学、剑桥表演艺术中心、安格利亚鲁斯金大学、伦敦音乐学校等高等学府。' },
    { name: 'Dr. Ingrid Surgenor MBE', bio: '英国皇家北方爱尔兰歌剧院声乐指导；英国皇家威尔士音乐与戏剧学院客座教授及歌剧指导；曾任九季德国拜罗伊特歌剧院声乐指导；2022年曾受邀作为评委参与评审上海音乐学院中国艺术歌曲国际声乐比赛。' },
    { name: 'Amber Chan 陈伟羽', bio: '音乐剧演员、编导；英国西伦敦大学伦敦音乐学院BFA，吉尔福德戏剧学院MFA；英国圣三一拉邦音乐剧考级系统导师；曾参演包括 Sunday in the Park with George、Amelie、The Witches of Eastwick 等十余部音乐剧制作，并参与 Alice in Wonderland 编舞，作为执行副导演指导 Oliver! 等音乐剧目。' },
    { name: '梁斯怡', bio: '枫琴音乐制作，独立音乐人、电子音乐EDM专项导师，伯克利Berklee音乐制作专业学士，纽约大学NYU音乐制作专业硕士。' },
    { name: '罗豪', bio: '作曲家与资深影视音乐制作人，无锡华莱坞原本工作室编曲师，英国皇家伯明翰音乐学院作曲专业硕士、音乐技术专业硕士，象山影视学院作曲专业教师。' },
    { name: '王子平', bio: '枫琴音乐制作专项导师，伯克利Berklee音乐制作专业学士，为爱奇艺、Netflix等大型视频平台剧集配乐。' },
    { name: '经笛', bio: '德国法兰克福音乐学院音乐表演本科、维也纳音乐学院音乐表演硕士；枫琴音乐理论学科助教。' },
    { name: '待定', bio: '上海音乐学院 / 上音歌剧院导师师资匹配。' }
  ],
  courses: [
    ['音乐理论与音乐英语', 'Music Terms and Theory'],
    ['音乐理论', 'Music Theory'],
    ['音乐理论基础 (I)', 'Music Theory (I)'],
    ['音乐理论基础 (II)', 'Music Theory (II)'],
    ['音乐理论与音乐英语 (II)', 'Music Theory and Terms (II)'],
    ['音乐理论课程', 'Music Theory Essential'],
    ['音乐理论与分析论文', 'Music Theory & Analytical Essays'],
    ['视唱练耳基础', 'Aural Skill & Ear Training Foundation'],
    ['视唱练耳', 'Aural Skill & Ear Training'],
    ['视唱练耳 (I)', 'Aural Skill & Ear Training (I)'],
    ['视唱练耳 (II)', 'Aural Skills & Ear Training (II)'],
    ['视唱练耳进阶', 'Aural Skills & Ear Training Advanced'],
    ['视唱与听音训练', 'Aural Skills Essential'],
    ['和声', 'Harmonization'],
    ['和声与音乐分析', 'Harmonization and Analysis'],
    ['谱面分析', 'Music Score Analysis'],
    ['音乐鉴赏', 'Music Appreciation'],
    ['音乐风格与鉴赏', 'Mock Interview and Music Appreciation'],
    ['声乐主课', 'Voice Core'],
    ['声乐辅导', 'Voice Tutorial (Bel Canto 歌剧与美声)'],
    ['艺术指导', 'Vocal Coaching'],
    ['语音、表演与台词', 'Diction, Performance & Monologue (音乐剧与综合表演)'],
    ['钢琴专业课', 'Piano Performance Lesson'],
    ['专业主课', 'Core Lesson'],
    ['歌曲创作', 'Songwriting'],
    ['音乐制作', 'Music Production'],
    ['DAW与电子音乐制作', 'DAW & Electronic Music Production'],
    ['基础作曲技法', 'Composition Essential'],
    ['作曲基础与电脑作曲', 'Composition & Computer Music'],
    ['影视配乐作曲', 'Film Scoring'],
    ['影视配乐作品集', 'Film Scoring Portfolio'],
    ['作品集与产业工作流', 'Portfolio & Industry Workflow'],
    ['作品集专项课程', 'Portfolio Project'],
    ['海外院校大师课', 'Master Classes'],
    ['面试课程', 'Audition / Interview'],
    ['面试与试镜模拟', 'Mock Interview / Audition Sessions'],
    ['音乐面试与英语沟通', 'Interview & English Communication']
  ],
  schools: [
    { r: '美国', cn: '伯克利音乐学院', en: 'Berklee College of Music', tag: '' },
    { r: '美国', cn: '伯克利波士顿音乐学院', en: 'Boston Conservatory at Berklee', tag: '' },
    { r: '美国', cn: '伯克利纽约校区', en: 'Berklee NYC', tag: '' },
    { r: '美国', cn: '茱莉亚音乐学院', en: 'The Juilliard School', tag: '' },
    { r: '美国', cn: '柯蒂斯音乐学院', en: 'Curtis Institute of Music', tag: '' },
    { r: '美国', cn: '约翰霍普金斯大学皮博迪音乐学院', en: 'Johns Hopkins University – Peabody Institute', tag: '' },
    { r: '美国', cn: '曼哈顿音乐学院', en: 'Manhattan School of Music', tag: '' },
    { r: '美国', cn: '曼尼斯音乐学院', en: 'Mannes School of Music – The New School', tag: '' },
    { r: '美国', cn: '印第安纳大学雅各布斯音乐学院', en: 'Indiana University – Jacobs School of Music', tag: '' },
    { r: '美国', cn: '辛辛那提大学音乐学院', en: 'University of Cincinnati College-Conservatory of Music', tag: '' },
    { r: '美国', cn: '南加州大学桑顿音乐学院', en: 'USC Thornton School of Music', tag: '' },
    { r: '美国', cn: '纽约大学', en: 'New York University', tag: '' },
    { r: '美国', cn: '波士顿大学', en: 'Boston University', tag: '' },
    { r: '美国', cn: '宾夕法尼亚州立大学', en: 'The Penn State University', tag: '' },
    { r: '美国', cn: '迈阿密大学', en: 'University of Miami', tag: '' },
    { r: '美国', cn: '洛杉矶音乐学院', en: 'Los Angeles College of Music (LACM)', tag: '' },
    { r: '英国', cn: '英国皇家音乐学院', en: 'Royal College of Music', tag: 'QS1' },
    { r: '英国', cn: '伦敦大学皇家音乐学院', en: 'University of London Royal Academy of Music', tag: 'QS2' },
    { r: '英国', cn: '市政厅音乐与戏剧学院', en: 'Guildhall School of Music & Drama', tag: 'QS4' },
    { r: '英国', cn: '皇家苏格兰音乐学院', en: 'Royal Conservatoire of Scotland', tag: 'QS6' },
    { r: '英国', cn: '皇家北方音乐学院', en: 'Royal Northern College of Music', tag: 'QS10' },
    { r: '英国', cn: '皇家威尔士音乐与戏剧学院', en: 'Royal Welsh College of Music & Drama', tag: '' },
    { r: '英国', cn: '皇家伯明翰音乐学院', en: 'Royal Birmingham Conservatoire', tag: '' },
    { r: '英国', cn: '利兹音乐学院', en: 'Leeds Conservatoire', tag: '' },
    { r: '英国', cn: '圣三一拉邦音乐舞蹈学院', en: 'Trinity Laban Conservatoire of Music & Dance', tag: '' },
    { r: '英国', cn: '中央演讲与戏剧学院', en: 'Royal Central School of Speech & Drama', tag: '' },
    { r: '英国', cn: '伦敦大学金史密斯学院', en: 'University of London Goldsmiths', tag: 'QS26' },
    { r: '英国', cn: '伦敦大学皇家霍洛威学院', en: 'University of London Royal Holloway', tag: 'QS30' },
    { r: '英国', cn: '爱丁堡大学音乐学院', en: 'University of Edinburgh', tag: 'QS34' },
    { r: '英国', cn: '曼彻斯特大学音乐学院', en: 'University of Manchester', tag: 'QS35' },
    { r: '英国', cn: '布里斯托大学音乐学院', en: 'University of Bristol', tag: 'QS51' },
    { r: '英国', cn: '伯明翰大学音乐学院', en: 'University of Birmingham', tag: 'QS76' },
    { r: '欧洲', cn: '伯克利瓦伦西亚校区', en: 'Berklee Valencia', tag: '' }
  ],
  titles: ['英美申请与学习规划', '英国申请与学习规划', '美国申请与学习规划', '课程与升学方案', '课程与申请方案', '培养计划与申请方案']
};

/* ===== 固定文案 ===== */
const TXT = {
  pathIntro: '为方便明确学习目标、申请计划和目标管理，建议备考学习划分为{阶段数}个阶段：',
  include: '本费用**包括**全周期内所有上述课程、辅导、咨询与规划、校区使用、申请咨询费用，**不包括**食宿费用、院校注册费、交通费用和缴纳到第三方机构/院校的其他费用。承诺无其他费用。',
  guarantee: '经学员评估与学员及家长达成一致，在申请合同中**包含保录取条款，保录取院校（至少一所院校录取）列表以申请合同为准。**',
  disclaimer: '枫琴艺术学院在保证课时和教学质量的前提下，有权根据校区排课与课程规划对课程表进行相应调整。',
  campusUse: '校区使用（下同）：练习可使用音乐制作室/录音厅，使用时间按表安排；不限时自由使用钢琴/自习办公室。',
  hlTitle: '2026申请季亮点',
  hlText: '我校邀请并举办**英国皇家北方音乐学院RNCM线下招生会与大师课**、**英国皇家威尔士音乐与戏剧学院授权中心与中国区面试点**、**英国利兹音乐学院中国区面试点**，并签订与**英国伦敦大学皇家霍洛威学院预科合作协议**。\n2026年夏，邀请来自美国、欧洲和奥克兰的30余名包括茱莉亚音乐学院、柯蒂斯音乐学院、伯克利音乐学院、大都会歌剧院、曼哈顿音乐学院和奥克兰爱乐乐团的艺术家来校开展**2026 Soundbox上海国际音乐夏令营**。\n25-26申请季斩获包括英国皇家类音乐学院、美国柯蒂斯、茱莉亚、伯克利、洛杉矶音乐学院等**一线顶级音乐院校**在内的Offer，并获**高额奖学金**。'
};

/* ===== 预设构造工具 ===== */
const C = (cn, en, every = 1, times = 1, per = 1, extra = {}) =>
  Object.assign({ cn, en, mode: 'weekly', every, times, per, min: 45, weeks: '', fixed: '', text: '', desc: '' }, extra);
const T = (name, tentative = false, bio) => {
  const lib = LIB.teachers.find(t => t.name === name);
  return { name, tentative, bio: bio != null ? bio : (lib ? lib.bio : '') };
};
const S = (cn, tag) => {
  const lib = LIB.schools.find(s => s.cn === cn);
  return { cn, en: lib ? lib.en : '', tag: tag != null ? tag : (lib ? lib.tag : '') };
};
const SEG = (start, end, bullets, extra = {}) => Object.assign({ start, end, tag: '', intro: '', bullets: bullets.join('\n') }, extra);
const PER = (title, start, end, weeks, mode, groups, note = '') => ({ title, start, end, weeks: String(weeks || ''), mode, groups, note });
const G = (name, courses) => ({ name, courses });

function baseState() {
  return {
    v: 1, id: '', presetKey: '', presetName: '',
    student: { name: '', majorCN: '', majorEN: '', title: '英美申请与学习规划', date: '' },
    cover: true,
    assessment: [],
    strategy: { on: false, title: '申请策略规划', bullets: '' },
    path: { intro: TXT.pathIntro, stages: [] },
    keyDates: { on: false, title: '申请节点', items: [] },
    plan: { on: true, stages: [] },
    teachers: [],
    fees: {
      mode: 'stages', stages: [], app: [], showTotal: true,
      pay: { on: false, early: false, earlyUntil: '', items: [] },
      packages: [],
      include: TXT.include,
      guarantee: { on: true, text: TXT.guarantee, extra: '' },
      disclaimer: TXT.disclaimer
    },
    schools: { majorCN: '', majorEN: '', country: '', note: '', groups: [] },
    extras: { timeline: false, songjiang: true, qingpu: true, apartment: true, highlights: true, soundbox: true, offers: true },
    highlights: { title: TXT.hlTitle, text: TXT.hlText },
    order: ['assessment', 'strategy', 'path', 'keyDates', 'plan', 'teachers', 'fees', 'schools', 'extras']
  };
}

/* ===== 预设（根据既往方案整理，学生姓名已清空） ===== */
const PRESETS = [
  {
    key: 'mt', name: '声乐 · 音乐剧 / 古典（英国）', desc: '三阶段 + 分期缴费，适合低龄起步的声乐/音乐剧学生',
    make() {
      const s = baseState();
      Object.assign(s.student, { majorCN: '音乐剧 / 古典声乐演唱', majorEN: 'Music Theatre / Classical Vocal Performance', title: '英国申请与学习规划' });
      s.assessment = [{ label: '', text: '学生目标为英国音乐剧/古典声乐方向院校，对于演唱有浓厚的兴趣。目前对于音乐理论具备一些基础知识，但由于并未接受过系统性训练，比较缺乏体系的把握，目前还停留在比较基础的阶段。考虑到学生希望未来进入专业音乐演唱或音乐剧方向领域的学习，在接下来的规划学习中，不仅要帮学生打下坚实的演唱、表演基础，同时也需要同步系统学习乐理、视唱、练耳等课程，提高音乐综合素养，为申请面试以及未来在英国的专业领域学习打下坚实的基础。' }];
      s.path.stages = [
        { title: '方向制定阶段', monthsOverride: '', segs: [SEG('2026-05', '2026-09', ['声乐基础期的训练，打下前期基础，寻找适合自己且感兴趣的方向', '基础乐理与视唱练耳的系统构建', '熟悉音乐英语术语', '建立音乐剧表演、古典声乐表演的基本概念与相关性', '**参加Soundbox上海国际音乐节，接触国际乐团与歌剧院艺术家与工作流，搭建国内+国际导师关系。**'])] },
        { title: '学习主要阶段', monthsOverride: '', segs: [SEG('2026-10', '2027-09', ['精进演唱技巧，在不同阶段做针对性提高', '继续音乐理论的学习，加强对于音乐的理解', '视唱练耳，强化对于音乐听辨的敏感度', '积累曲目量，了解不同风格的作品，增强音乐的整体理解与把握', '加强演唱技巧之外，同步增强表演与台词功底'], { tag: '包含春节假期' })] },
        { title: '线下集训期 + 作品集 + 28申请季申请', monthsOverride: '', segs: [
          SEG('2027-10', '2028-03', ['继续曲目量的积累，完善自身音乐技巧与演唱风格', '进一步加强精进演唱技巧', '保持音乐理论的学习，并且开始分析阶段，将学习的知识点融汇成可使用的工具', '加强视唱与听辨能力，包括读谱能力，对于旋律、节奏听辨的感知等']),
          SEG('2028-04', '2028-06', ['开始逐步为作品集做前期准备，查漏补缺', '明确个人擅长的风格与长处', '为作品集做积累与筛选工作，以方便最终确认作品集曲目']),
          SEG('2028-07', '2028-09', ['确定作品集最终作品', '打磨作品集', '开始进行面试培训与模拟，为面试周期做好准备'], { tag: '冲刺阶段' }),
          SEG('2028-10', '2028-11', ['模拟面试练习', '根据学校时间规定，进行最终线上/线下面试环节'], { tag: '申请与面试周期' })
        ] }
      ];
      s.plan.stages = [
        { note: '', periods: [
          PER('第一周期', '2026-05', '2026-06', 6, '线上 / 线下', [
            G('基础专业课程', [C('音乐理论与音乐英语', 'Music Terms and Theory'), C('视唱练耳基础', 'Aural Skill & Ear Training Foundation')]),
            G('核心专业课程', [C('声乐辅导', 'Voice Tutorial (Bel Canto 歌剧与美声)'), C('语音、表演与台词', 'Diction, Performance & Monologue (音乐剧与综合表演)')])
          ], TXT.campusUse),
          PER('第二周期', '2026-07', '2026-09', 12, '线上 / 线下', [
            G('基础专业课程', [C('音乐理论基础 (I)', 'Music Theory (I)'), C('视唱练耳 (I)', 'Aural Skill & Ear Training (I)')]),
            G('核心专业课程', [C('声乐辅导', 'Voice Tutorial (Bel Canto 歌剧与美声)'), C('语音、表演与台词', 'Diction, Performance & Monologue (音乐剧与综合表演)'), C('艺术指导', 'Vocal Coaching')])
          ])
        ] },
        { note: '', periods: [
          PER('第一周期', '2026-10', '2027-03', 24, '线上 / 线下', [
            G('基础专业进阶课程', [C('音乐理论基础 (II)', 'Music Theory (II)'), C('视唱练耳 (II)', 'Aural Skills & Ear Training (II)', 2)]),
            G('核心专业课程', [C('声乐辅导', 'Voice Tutorial (Bel Canto 歌剧与美声)'), C('语音、表演与台词', 'Diction, Performance & Monologue (音乐剧与综合表演)'), C('艺术指导', 'Vocal Coaching')])
          ]),
          PER('第二周期', '2027-04', '2027-09', 24, '线上 / 线下', [
            G('基础专业进阶课程', [C('音乐理论基础 (II)', 'Music Theory (II)'), C('视唱练耳 (II)', 'Aural Skills & Ear Training (II)', 2)]),
            G('核心专业进阶课程', [C('声乐辅导', 'Voice Tutorial (Bel Canto 歌剧与美声)'), C('语音、表演与台词', 'Diction, Performance & Monologue (音乐剧与综合表演)'), C('艺术指导', 'Vocal Coaching')])
          ])
        ] },
        { note: '备考强化集训阶段（线下集训），详细课程安排、内容与数量待定。', periods: [] }
      ];
      s.teachers = [
        { role: '声乐主专业导师', members: [T('Dr. Ingrid Surgenor MBE', true), T('Prof. Elizabeth Byrne', true), T('Amber Chan 陈伟羽')] },
        { role: '主学习规划与理论课程', members: [T('陈玥见 博士 DMA')] },
        { role: '音乐基础课专项研究与申请流程', members: [T('张咏 博士 DMA')] }
      ];
      s.fees.stages = [{ amount: '107940', mgmt: true, tbd: false, note: '' }, { amount: '277560', mgmt: true, tbd: false, note: '' }, { amount: '', mgmt: false, tbd: true, note: '' }];
      s.fees.app = [{ label: '英国院校申请费用（2028申请季）', amount: '18000' }];
      s.fees.pay = { on: true, early: false, items: [
        { deadline: '2026-05-20', parts: [{ src: 's0', split: '1/1' }], early: '' },
        { deadline: '2026-10-10', parts: [{ src: 's1', split: '1/2' }], early: '' },
        { deadline: '2027-04-10', parts: [{ src: 's1', split: '2/2' }], early: '' }
      ] };
      Object.assign(s.schools, { majorCN: '音乐剧 / 古典声乐表演', majorEN: 'Music Theatre / Classical Vocal Performance', country: '英国', groups: [
        { name: '英国院校', items: ['英国皇家音乐学院', '中央演讲与戏剧学院', '市政厅音乐与戏剧学院', '皇家威尔士音乐与戏剧学院', '皇家北方音乐学院', '皇家苏格兰音乐学院', '圣三一拉邦音乐舞蹈学院', '利兹音乐学院'].map(n => S(n)) }
      ] });
      return s;
    }
  },
  {
    key: 'prod', name: '音乐制作（英美联申）', desc: '试申请 + 夏校 + 正式申请，带早鸟价缴费表',
    make() {
      const s = baseState();
      Object.assign(s.student, { majorCN: '音乐制作方向（现代音乐创作 / 影视配乐 / 歌曲创作）', majorEN: 'Music Production (Contemporary Writing / Film Scoring / Songwriting)', title: '英美申请与学习规划' });
      s.assessment = [{ label: '', text: '学生目前为声乐表演专业背景，已具备一定的乐理、视唱练耳和和声的基础。但由于时隔较长，也缺乏对于理论相关知识的长期运用，因此对于音乐基础学科知识有所生疏。考虑到后期要从演奏专业转行到音乐制作专业，涉及大量创作相关内容，亟需增强理论以及创作基础。在后续课程中，会强化对应的训练，为作品集完成以及面试打下坚实基础，做好扎实的准备。' }];
      s.path.stages = [
        { title: '试申请阶段', monthsOverride: '', segs: [SEG('2025-10-13', '2026-01-10', ['和声、作曲基础，掌握创作基础', '基础乐理与视唱练耳的恢复与重塑，辅助创作相关课程', '熟悉音乐英语术语', '熟悉不同风格作品，包括影视配乐及流行音乐领域相关', '尝试制作部分学校相关作品集，进行2026申请季试申请'])] },
        { title: '2026年学习主要阶段', monthsOverride: '', segs: [SEG('2026-01', '2026-06', ['和声、作曲进阶，巩固基础，提升创作能力', '进阶音乐理论，加强创作基础', '视唱练耳，保持对于音乐听辨的敏感', '谱面作曲课程及知识点熟悉，了解器乐/声乐作曲、配器、爵士风格相关训练', '了解旋律写作、歌词创作、流行音乐风格的把握', '**申请2026伯克利流行音乐制作夏令营**'], { tag: '包含春节假期', intro: '试申请后，针对薄弱环节有针对性地进行加强训练，并开始准备26年伯克利夏令营作品。' })] },
        { title: '线下集训期 + 作品集制作 + 27申请季申请', monthsOverride: '5', segs: [
          SEG('2026-07', '2026-09', ['最终申请作品集计划方案敲定，开始制作', '进一步完善作曲技法', '强化音乐风格训练', '托福冲刺，需在12月1日前获得新托福成绩，**目标分数85**']),
          SEG('2026-10', '2026-11', ['作品集打磨', '熟悉自己的作品，能够清晰表达自己的创作理念与意图'], { tag: '冲刺阶段' }),
          SEG('2026-12', '2027-03', ['作品集最后润色完善', '面试模拟，熟悉面试环节，提高面试应变能力', '1–3月进行面试（线上/线下）'], { tag: '面试周期' }),
          SEG('2027-04', '2027-09', ['学习与考试周期结束', '4月收录取Offer，准备签证与入学事宜', '9月入学'])
        ] }
      ];
      s.plan.stages = [
        { note: '', periods: [PER('', '2025-10-13', '2026-01-10', 12, '线上 / 线下', [
          G('基础专业课程', [C('音乐理论与音乐英语', 'Music Terms and Theory'), C('视唱练耳', 'Aural Skill & Ear Training')]),
          G('核心专业课程', [C('基础作曲技法', 'Composition Essential', 1, 1, 2), C('和声', 'Harmonization', 1, 1, 2)])
        ], TXT.campusUse)] },
        { note: '', periods: [PER('', '2026-01', '2026-06', 20, '线上 / 线下', [
          G('基础专业进阶课程', [C('视唱练耳进阶', 'Aural Skills & Ear Training Advanced', 2)]),
          G('核心专业课程', [C('影视配乐作曲', 'Film Scoring', 1, 1, 2), C('和声与音乐分析', 'Harmonization and Analysis', 2, 1, 2), C('歌曲创作', 'Songwriting', 1, 1, 2)])
        ])] },
        { note: '', periods: [
          PER('集训阶段', '2026-07', '2026-09', 12, '线下集训', [G('核心专业课程', [C('影视配乐作品集', 'Film Scoring Portfolio', 1, 1, 2), C('歌曲创作', 'Songwriting', 1, 1, 2)])]),
          PER('集训冲刺', '2026-10', '2026-11', 8, '线下集训', [G('作品集与面试', [
            C('作品集专项课程', 'Portfolio Project', 1, 1, 1, { mode: 'open', text: '无课程数量限制，按项目需求' }),
            C('面试课程', 'Audition / Interview', 1, 1, 1, { mode: 'fixed', fixed: '4', desc: '具体上课时间机动安排' })
          ])])
        ] }
      ];
      s.teachers = [
        { role: '作曲与影视配乐导师', members: [T('罗豪', true)] },
        { role: '歌曲创作导师', members: [T('梁斯怡', true)] },
        { role: '影视配乐 / 歌曲创作导师', members: [T('王子平', true)] },
        { role: '主申请与理论课程', members: [T('陈玥见 博士 DMA')] },
        { role: '音乐理论专项研究', members: [T('张咏 博士 DMA')] }
      ];
      s.fees.stages = [{ amount: '104300', mgmt: true, tbd: false, note: '' }, { amount: '159600', mgmt: true, tbd: false, note: '' }, { amount: '88300', mgmt: true, tbd: false, note: '' }];
      s.fees.app = [{ label: '英国 + 美国混合申请费用（2026申请季试申请 + 2027伯克利夏校申请 + 2027申请季正式申请）', amount: '68000' }];
      s.fees.pay = { on: true, early: true, items: [
        { deadline: '2025-10-20', parts: [{ src: 's0', split: '1/1' }, { src: 'app', split: '1/1' }], early: '149000' },
        { deadline: '2026-01-10', parts: [{ src: 's1', split: '1/1' }], early: '138500' },
        { deadline: '2026-07-10', parts: [{ src: 's2', split: '1/1' }], early: '76000' }
      ] };
      Object.assign(s.schools, { majorCN: '音乐制作', majorEN: 'Music Production (Film Scoring / Songwriting)', country: '美国 / 英国', groups: [
        { name: '美国院校', items: ['伯克利纽约校区', '南加州大学桑顿音乐学院', '纽约大学', '约翰霍普金斯大学皮博迪音乐学院', '印第安纳大学雅各布斯音乐学院', '洛杉矶音乐学院', '迈阿密大学'].map(n => S(n)) },
        { name: '英国及欧洲院校', items: ['伯克利瓦伦西亚校区', '皇家伯明翰音乐学院', '利兹音乐学院'].map(n => S(n)) }
      ] });
      return s;
    }
  },
  {
    key: 'cmp', name: '现代音乐表演与创作', desc: '分校区上课、带学习策略，适合流行演唱 / 创作方向',
    make() {
      const s = baseState();
      Object.assign(s.student, { majorCN: '现代音乐表演与创作', majorEN: 'Contemporary Music Performance & Songwriting', title: '课程与升学方案' });
      s.assessment = [{ label: '', text: '学员有一定程度的音乐训练背景，尤其是声乐演唱技巧。尽管发声技巧尚不成熟，总体音准保持较好。听音和基础乐理知识的掌握较弱，专业的学习较为停留在模仿学习阶段，缺乏充分探索音乐的主观性和创作积极性，这一点在即兴演唱测试中有所体现。' }, { label: '', text: '学员在测试中同时体现了一些自信不足的情况，主要可能是由于过去的学习状态和环境的影响。建议学员在未来学习中更加注重表达和国际教育理念的侧重，外化兴趣，解放对音乐学习的固有心态，从而更好地提前适应海外音乐学院的学习方式和国际化的音乐表达。' }];
      s.strategy = { on: true, title: '学习策略规划', bullets: ['本学习规划为{规划起止}共{规划月数}个月的具体学习路径和策略。', '在这{规划月数}个月中，学习重点将从基础音乐素养的加强和细分方向的全面探索入手：一方面全面提高学生对于不同音乐风格、起源和理论知识的扎实培养，同时带领学生探索现代音乐与商业音乐版图内的各类音乐方向，包括表演、创作和独立音乐制作，帮学生充分了解现代音乐版图，完整知识结构，并在过程当中探索感兴趣的细分专业方向。', '学员在学习过程中，同时需要不断增强音乐表达能力，无论是音乐本身的表达力，还是用语言（中文与英文）对技法、风格和创作思维的表达和逻辑思辨能力。'].join('\n') };
      s.path.stages = [
        { title: '基础学习阶段与磨合期', monthsOverride: '', segs: [SEG('2026-10', '2026-11', ['声乐基础期的训练延续', '基础乐理与视唱练耳的系统构建', '熟悉音乐英语术语', '建立传统与现代声乐表演的基本概念与相关性'])] },
        { title: '学习主要阶段', monthsOverride: '', segs: [SEG('2026-12', '2027-10', ['精进演唱技巧，在不同阶段做针对性提高', '进入基础和声连接的学习，为即兴表演和创作建设理论基础', '强化听音和音高训练，加入风格训练，强化对于音乐听辨的敏感度', '积累曲目量，了解不同风格的作品，增强音乐的整体理解与把握', '**加入包括Songwriting歌曲创作、Music Production音乐制作的基础课程，搭建创制作知识框架**'], { tag: '包含春节假期与暑期集训期' })] },
        { title: '方向集中期', monthsOverride: '', segs: [SEG('2027-11', '2028-01', ['**聚焦兴趣方向，开始搭建自己的第一个艺术作品集Portfolio**', '继续曲目量的积累，完善自身音乐技巧与演唱风格', '**选定本科专业方向，加入本校开设的伯克利教授专项班的学习**'])] }
      ];
      s.plan.stages = [
        { note: '', periods: [PER('', '2026-10', '2026-11', 4, '杭州校区 · 线下', [
          G('基础专业课程', [C('音乐理论', 'Music Theory', 1, 1, 2), C('视唱练耳基础', 'Aural Skill & Ear Training Foundation', 1, 1, 2)]),
          G('核心专业课程', [C('声乐主课', 'Voice Core')])
        ])] },
        { note: '', periods: [
          PER('第一周期', '2026-12', '2027-06', 28, '杭州校区 · 线下（寒假部分课程在上海校区完成）', [
            G('基础专业进阶课程', [C('视唱练耳 (II)', 'Aural Skills & Ear Training (II)')]),
            G('核心专业课程', [C('声乐主课', 'Voice Core'), C('歌曲创作', 'Songwriting')])
          ]),
          PER('第二周期（暑期集训）', '2027-07', '2027-08', 8, '上海校区 · 线下', [
            G('基础专业进阶课程', [C('音乐理论与音乐英语 (II)', 'Music Theory and Terms (II)', 1, 1, 2), C('视唱练耳 (II)', 'Aural Skills & Ear Training (II)', 1, 1, 2)]),
            G('核心专业课程', [C('语音、表演与台词', 'Diction, Performance & Monologue (音乐剧与综合表演)', 1, 1, 2), C('音乐制作', 'Music Production', 1, 1, 2)])
          ])
        ] },
        { note: '', periods: [PER('', '2027-11', '2028-01', 12, '校区 · 线下', [
          G('基础专业课程', [C('音乐理论与音乐英语', 'Music Terms and Theory'), C('视唱练耳基础', 'Aural Skill & Ear Training Foundation')]),
          G('核心专业课程', [C('专业主课', 'Core Lesson')])
        ])] }
      ];
      s.teachers = [
        { role: '声乐主专业导师', members: [T('Prof. Elizabeth Byrne', true), T('Amber Chan 陈伟羽')] },
        { role: '主学习规划与理论课程', members: [T('陈玥见 博士 DMA')] },
        { role: '歌曲创作导师', members: [T('梁斯怡', true)] },
        { role: '理论课程助教', members: [T('经笛')] },
        { role: '视唱与听音课程', members: [T('张咏 博士 DMA')] }
      ];
      s.fees.stages = [{ amount: '48000', mgmt: false, tbd: false, note: '' }, { amount: '256400', mgmt: false, tbd: false, note: '' }, { amount: '76000', mgmt: false, tbd: false, note: '' }];
      s.fees.guarantee.extra = '申请合同签署时间为申请季当年6月。';
      Object.assign(s.schools, { majorCN: '现代音乐表演 / 声乐与歌曲创作', majorEN: 'Contemporary Music Performance / Vocal & Songwriting', country: '美国 / 英国', note: '由于学生申请尚早，本列表仅供专业选择和水平匹配预期参考。', groups: [
        { name: '北美院校', items: ['伯克利音乐学院', '伯克利波士顿音乐学院', '约翰霍普金斯大学皮博迪音乐学院', '纽约大学', '宾夕法尼亚州立大学'].map(n => S(n)) },
        { name: '英国院校', items: ['皇家北方音乐学院', '皇家威尔士音乐与戏剧学院', '皇家伯明翰音乐学院', '伦敦大学金史密斯学院', '伦敦大学皇家霍洛威学院'].map(n => S(n)) }
      ] });
      return s;
    }
  },
  {
    key: 'piano', name: '钢琴表演（英国本科）', desc: '线上为主 + 两次暑期集训，兼顾A-level学业',
    make() {
      const s = baseState();
      Object.assign(s.student, { majorCN: '音乐表演 - 钢琴表演 / 音乐方向', majorEN: 'Music Performance – Piano / Music', title: '培养计划与申请方案' });
      s.assessment = [{ label: '', text: '学员拥有较不错的钢琴专业演奏学习背景和成就，目前已完成ABRSM演奏级，并获得Merit。学生虽在学琴和考级过程中接触到基础的乐理，但还未系统性接受乐理与视唱练耳的训练；另外对于音乐鉴赏、各时代音乐作品及风格的了解还相对薄弱。因而在后期培训中，会加入乐理、视唱练耳、音乐鉴赏等相关内容，综合提升学生音乐专业能力。' }];
      s.strategy = { on: true, title: '申请策略规划', bullets: ['参考学员作品集培训策略、课程设置与专业老师、学员意见，初步确定**2028Fall秋季申请目标涵盖英国专业音乐学院及综合性大学，共约10所院校**。', '申请学位目标为本科学位：**Bachelor of Music（音乐学士学位）或 Bachelor of Arts（文学学士学位）**。', '英国院校方向，参考**QS排名前100名院校 + 英国6所皇家类/专业音乐学院**进行申请。', '本申请院校拟定名单与策略较为激进，最终定校将根据作品集情况进一步确定。'].join('\n') };
      s.path.stages = [
        { title: '基础课程与能力提升阶段', monthsOverride: '', segs: [SEG('2025-09', '2026-06', ['强化音乐理论与视唱能力，确保学生能够理解和应用音乐的核心概念', '为下一阶段的暑期集训与专业音乐学习准备打下扎实基础'], { tag: '线上为主', intro: '在演奏课程外主要集中提高音乐理论与综合音乐技能。本阶段原则是保持一定强度与专业度，但不影响学生原本的A-level学习和学术活动。' })] },
        { title: '专业提高阶段', monthsOverride: '', segs: [
          SEG('2026-07', '2026-08', ['提升钢琴演奏专业技巧，巩固基础曲目的曲目量和演奏技法', '培养从作曲家和产业角度思考理解行业，并开始接触音乐产业工作流', '强化音乐理论与视唱能力，使学生拥有理论分析曲目的能力', '通过模拟面试和音乐鉴赏，提升学生在真实面试中的自信与表现力'], { tag: '上海校区暑期集训', intro: '集中校区力量和资源做提升，结合上海音乐学院师资以及海外师资进行多方面辅导。' }),
          SEG('2026-09', '2027-06', ['继续正常的理论课程线上学习，并开始介入创作与作曲相关的学习内容', '加强音乐主动分析和专业演奏技巧能力'], { tag: '非集训期 · 线上' })
        ] },
        { title: '申请季冲刺阶段与线下集训', monthsOverride: '', segs: [
          SEG('2027-07', '2027-08', ['完成最终作品集录制', '完成院校安排的线上或线下面试，并确保符合目标院校的标准', '提高音乐演奏、面试与作品集展示能力，为正式面试做好准备'], { tag: '暑期集训', intro: '申请季学员在上海校区进行为期2个月的暑期集中集训，并完成作品集录制。' }),
          SEG('2027-09', '2027-11', ['院校申请递交与面试安排（具体规划待定）'], { tag: '申请季' })
        ] }
      ];
      s.plan.stages = [
        { note: '', periods: [PER('', '2025-09', '2026-06', 36, '线上，中英文授课', [
          G('专业课程', [C('钢琴专业课', 'Piano Performance Lesson', 2)]),
          G('基础专业课程', [
            C('音乐理论课程', 'Music Theory Essential', 1, 1, 1, { desc: '加强学生英文学习音乐理论基础，同时帮助全面理解运用欧美系统音乐语言；为LRSM及未来作品集的录制做理论准备。' }),
            C('视唱与听音训练', 'Aural Skills Essential', 2, 1, 1, { desc: '通过视唱与听音训练提升学生的音乐感知、听觉与识谱能力，辅助专业课学习。' })
          ])
        ])] },
        { note: '', periods: [
          PER('暑期集训', '2026-07', '2026-08', 8, '上海校区 · 线下，中英文', [G('集训课程', [
            C('钢琴专业课', 'Piano Performance Lesson'), C('音乐理论课程', 'Music Theory Essential'), C('视唱与听音训练', 'Aural Skills Essential', 2),
            C('音乐鉴赏', 'Music Appreciation'), C('作曲基础与电脑作曲', 'Composition & Computer Music', 1, 1, 1, { desc: '旋律写作、钢琴小品与歌曲写作；爵士和声与影视音乐基础；DAW与打谱软件使用基础（Logic Pro X / Sibelius）。' })
          ])], '集训期另收校区管理与使用费用1,500元/月。'),
          PER('线上培训', '2026-09', '2027-06', 40, '线上，中英文', [G('线上课程', [C('钢琴专业课', 'Piano Performance Lesson', 2), C('音乐理论课程', 'Music Theory Essential'), C('视唱与听音训练', 'Aural Skills Essential', 2)])])
        ] },
        { note: '2027年暑期集训课程包括：钢琴专业课程、乐理与视唱课程、音乐面试与英语沟通、谱面分析课程，具体课时待定。', periods: [] }
      ];
      s.teachers = [
        { role: '钢琴专业导师', members: [T('待定', false, '上海音乐学院钢琴系师资匹配。')] },
        { role: '主申请策略与理论课程', members: [T('陈玥见 博士 DMA')] },
        { role: '视唱练耳与申请流程', members: [T('张咏 博士 DMA')] }
      ];
      s.fees.stages = [{ amount: '90000', mgmt: false, tbd: false, note: '另收规划与跟进服务费用3,800元/季度' }, { amount: '144000', mgmt: false, tbd: false, note: '集训期44,000元 + 线上培训100,000元；另收规划与跟进服务费用3,800元/季度' }, { amount: '', mgmt: false, tbd: true, note: '' }];
      s.fees.guarantee.on = false;
      Object.assign(s.schools, { majorCN: '音乐表演', majorEN: 'Music Performance', country: '英国皇家/专业类音乐学院 + 综合类QS顶校', groups: [
        { name: '皇家类专业院校（表演艺术全球排名）', items: ['英国皇家音乐学院', '伦敦大学皇家音乐学院', '皇家北方音乐学院', '皇家苏格兰音乐学院', '皇家威尔士音乐与戏剧学院', '皇家伯明翰音乐学院', '利兹音乐学院'].map(n => S(n)) },
        { name: '综合类院校音乐系', items: [S('爱丁堡大学音乐学院'), S('曼彻斯特大学音乐学院'), S('布里斯托大学音乐学院'), S('伯明翰大学音乐学院'), S('伦敦大学金史密斯学院', '专业排名QS26'), S('伦敦大学皇家霍洛威学院', '专业排名QS30')] }
      ] });
      return s;
    }
  },
  {
    key: 'opera', name: '声乐 / 歌剧硕士（英美联申 · 套餐报价）', desc: '三个套餐让家长选，带申请节点时间线',
    make() {
      const s = baseState();
      Object.assign(s.student, { majorCN: '音乐表演 - 声乐 / 歌剧方向', majorEN: 'Music Performance – Voice / Opera', title: '课程与申请方案' });
      s.assessment = [
        { label: '专业导师反馈', text: '有一定的演唱嗓音条件和音乐的审美能力。希望以后通过学习：能掌握标准语言发音；训练完整流畅的声区，并掌握把控中高难度作品的歌唱技巧。希望通过与钢琴的配合，更加有能力驾驭音乐。音乐处理方面，加强音乐的动态表现和张力。' },
        { label: '基础与理论课导师', text: '待评测与反馈。' },
        { label: '申请团队反馈', text: '学生院校与GPA情况较好，综合GPA 3.36符合一线院校要求预期。设定目标院校定位较高，整体申请季节点需要严格把握。定校基于QS前30进行粗定，文书、作品集、推荐信和包装内容在第一学年结束后及时介入，做好套瓷工作。\n**具体择校列表仍需与学生沟通确定，以下列表为基于学生现有程度的参考。**' }
      ];
      s.strategy = { on: true, title: '申请策略规划', bullets: ['参考学员作品集培训策略、课程设置与专业老师、学员意见，初步确定**秋季申请目标涵盖北美6–8所院校、英国6–11所院校，共约13–18所院校申请**。', '申请学位目标为硕士学位：**Master of Music（音乐硕士学位）或 Master of Arts（文学硕士学位）**，专业方向为**音乐表演 - 声乐或歌剧方向**。', '英国院校方向，参考**QS表演艺术排名前30名院校 + 英国6所皇家类/专业音乐学院**进行申请。', '美国院校方向，参考**学员倾向与行业排名一线的8所院校**进行申请。', '**本申请院校拟定名单与策略较为激进，最终定校将根据作品集情况进一步确定，并拟定在申请合同中。**'].join('\n') };
      s.path.stages = [
        { title: '作品集课程与集训', monthsOverride: '', segs: [SEG('2026-03', '2026-09', ['音乐理论与分析论文 Music Theory & Analytical Essays', '视唱与听音 Aural Skills Essential', '声乐专业课程 Voice Core Lessons', '声乐指导课程 Vocal Coaching Sessions', '海外院校大师课 Master Classes', '面试专项课程 Mock Interview / Audition Sessions'], { tag: '线上 + 暑期线下集训', intro: '课程内容包括：' })] },
        { title: '申请与面试周期', monthsOverride: '', segs: [SEG('2026-10', '2027-04', ['英国皇家类院校作品集录制、申请递交与面试', '美国院校Pre-Screening作品集录制、申请递交与线下Auditions', 'Offer跟进、择校与入学准备'])] }
      ];
      s.keyDates = { on: true, title: '申请节点', items: [
        { date: '2026年10月1日', text: '英国皇家类音乐学院（UCAS Conservatoires）主轮申请截止，具体以各校官网为准' },
        { date: '2026年10–11月', text: '英国皇家类面试作品集录制；美国音乐学院 Pre-Screening 作品集录制' },
        { date: '2026年12月1日', text: '美国院校申请截止' },
        { date: '2026年12月', text: '参与英国皇家类院校在我校区或在线举办的 Auditions 与 Interviews；英国皇家类 Offer 陆续开始发放' },
        { date: '2027年2–3月', text: '美国一线院校线下 Auditions' },
        { date: '2027年4月初', text: '美国院校 Offer 陆续开始发放' }
      ] };
      s.plan.on = false;
      s.plan.stages = [{ note: '', periods: [] }, { note: '', periods: [] }];
      s.teachers = [
        { role: '专业主课导师', members: [T('待定')] },
        { role: '主申请策略、理论与论文', members: [T('陈玥见 博士 DMA', false, '北美/英国硕博规划总监，茱莉亚音乐学院音乐艺术博士，美国C. V. Starr博士基金会成员。')] },
        { role: '视唱技能、文书与申请流程管理', members: [T('张咏 博士 DMA', false, '印第安纳大学音乐艺术博士，研究员助教，枫琴课程总监。')] }
      ];
      s.fees.mode = 'packages';
      s.fees.stages = [{ amount: '', mgmt: false, tbd: false, note: '' }, { amount: '', mgmt: false, tbd: false, note: '' }];
      s.fees.guarantee.on = false;
      s.fees.packages = [
        { title: '计划一：上海校区全包英美保录计划（线上大师课 + 线下集训）', bullets: ['线上 + 线下全包式课程计划', '**上海音乐学院**顶尖师资 + **海外目标院校大师**专业课程', '校区集训 + 作品集录制 + **英国申请全包**（不包含美国）', '校区课程按个人学习进度安排，以结果导向，**无课时限制**', '保录拟申请院校**至少一所院校录取（皇家类 + 专业音乐学院）**：', '- 英国皇家音乐学院 Royal College of Music (QS1)', '- 伦敦大学皇家音乐学院 Royal Academy of Music (QS2)', '- 皇家北方音乐学院 Royal Northern College of Music (QS10)', '- 皇家苏格兰音乐学院 Royal Conservatoire of Scotland (QS6)', '- 皇家威尔士音乐与戏剧学院 Royal Welsh College of Music & Drama', '- 皇家伯明翰音乐学院 Royal Birmingham Conservatoire', '- 利兹音乐学院 Leeds Conservatoire', '- 伦敦大学皇家霍洛威学院 Royal Holloway (QS30)'].join('\n'), price: '全周期（至申请）计划费用 人民币38万元整' },
        { title: '计划二：上海校区英美名校冲刺计划', bullets: ['线上 + 线下作品集课程，包括：', '- 28节上音师资 + 艺术指导专业课程 1v1', '- 24节音乐理论课程 1v1', '- 24节视唱与听音课程 1v1', '- 10节面试与试镜模拟 1v1', '作品集录制 + 北美/英国联合**申请全包，保录取至少一所院校**：', '- 美国申请院校6–8所申请全包', '- 英国申请院校：6所皇家类与专业音乐学院 + 不超过5所综合类大学音乐系申请全包', '- 上海作品集录制场地12小时（不超过6次）录制、剪辑、提交与相关手续'].join('\n'), price: '课程计划费用 人民币19.8万元 + 申请全包费用 人民币6.8万元，共计 人民币26.6万元' },
        { title: '计划三：美国 / 英国联合申请包', bullets: ['作品集录制 + 北美/英国联合**申请全包**', '申请季规划管理', '美国申请院校6–8所申请全包', '英国申请院校：6所皇家类与专业音乐学院 + 不超过5所综合类大学音乐系申请全包', '上海作品集录制场地6小时（不超过3次）录制、剪辑、提交与相关手续', 'Audition模拟测试Session 2次 / 1小时'].join('\n'), price: '申请全包费用 人民币8.8万元' }
      ];
      Object.assign(s.schools, { majorCN: '音乐表演', majorEN: 'Music Performance', country: '英 / 美联合申请', groups: [
        { name: '北美院校', items: ['印第安纳大学雅各布斯音乐学院', '曼哈顿音乐学院', '约翰霍普金斯大学皮博迪音乐学院', '曼尼斯音乐学院', '辛辛那提大学音乐学院', '伯克利波士顿音乐学院', '纽约大学', '宾夕法尼亚州立大学', '波士顿大学'].map(n => S(n)) },
        { name: '英国院校', items: ['英国皇家音乐学院', '伦敦大学皇家音乐学院', '市政厅音乐与戏剧学院', '皇家北方音乐学院', '皇家苏格兰音乐学院', '皇家威尔士音乐与戏剧学院', '皇家伯明翰音乐学院', '利兹音乐学院', '伦敦大学金史密斯学院', '伦敦大学皇家霍洛威学院'].map(n => S(n)) }
      ] });
      s.order = ['assessment', 'strategy', 'schools', 'path', 'keyDates', 'plan', 'fees', 'teachers', 'extras'];
      return s;
    }
  },
  {
    key: 'blank', name: '空白方案', desc: '三个空阶段，从零开始填写',
    make() {
      const s = baseState();
      s.assessment = [{ label: '', text: '' }];
      s.path.stages = [1, 2, 3].map(() => ({ title: '', monthsOverride: '', segs: [SEG('', '', [])] }));
      s.plan.stages = [1, 2, 3].map(() => ({ note: '', periods: [PER('', '', '', '', '线上 / 线下', [G('基础专业课程', []), G('核心专业课程', [])])] }));
      s.teachers = [{ role: '主学习规划与理论课程', members: [T('陈玥见 博士 DMA')] }, { role: '视唱练耳与申请流程', members: [T('张咏 博士 DMA')] }];
      s.fees.stages = [1, 2, 3].map(() => ({ amount: '', mgmt: true, tbd: false, note: '' }));
      s.schools.groups = [{ name: '英国院校', items: [] }, { name: '美国院校', items: [] }];
      return s;
    }
  }
];

const mon=s=>s2Month(s),mstr=s2MonthStr,weeks=s2Weeks;
const TYPE_NAME=S2_STAGE_TYPES;
function intakeEnd(intake, rule) {
  const y = +((String(intake || '').match(/20\d\d/) || [])[0] || 0);
  if (!y) return null;
  const [s, e] = rule.app;
  return e < s ? y * 12 + (e - 1) : (y - 1) * 12 + (e - 1);
}
/* 按后台规则切分阶段：磨合期 → 每 3–4 个月一段；每年 7–8 月线下集训；最后一个申请季单独一段 */
function splitStages(rule, startS, endS) {
  const a = mon(startS), z = mon(endS);
  if (a === null || z === null || z < a) return [];
  const [ss, se] = rule.summer, appS = rule.septToApp ? Math.max(1, rule.app[0] - 1) : rule.app[0], appE = rule.app[1];
  const mm = m => m % 12 + 1;
  const type = new Array(z - a + 1).fill('free');
  // 最后一个与规划区间相交的申请季
  for (let y = Math.floor(z / 12) + 1; y >= Math.floor(a / 12) - 1; y--) {
    const bs = y * 12 + appS - 1, be = appE < appS ? (y + 1) * 12 + appE - 1 : y * 12 + appE - 1;
    if (be < a || bs > z) continue;
    for (let m = Math.max(bs, a); m <= Math.min(be, z); m++) type[m - a] = 'app';
    break;
  }
  for (let m = a; m <= z; m++) if (type[m - a] === 'free' && mm(m) >= ss && mm(m) <= se) type[m - a] = 'summer';
  const runs = [];
  for (let m = a; m <= z; m++) { const t = type[m - a], r = runs[runs.length - 1]; if (r && r.t === t) r.z = m; else runs.push({ t, a: m, z: m }); }
  const out = [], len = r => r.z - r.a + 1;
  const pushFree = (r, title) => {
    const L = len(r);
    let k = Math.max(1, Math.round(L / ((rule.lenMin + rule.lenMax) / 2)));
    while (L / k > rule.lenMax) k++;
    while (k > 1 && L / k < rule.lenMin) k--;
    let m = r.a;
    for (let i = 0; i < k; i++) { const size = Math.floor(L / k) + (i < L % k ? 1 : 0); out.push({ type: 'regular', title, a: m, z: m + size - 1 }); m += size; }
  };
  runs.forEach((r, i) => {
    if (i === 0) {
      if (r.t === 'free') {
        if (len(r) < rule.firstMin && runs[1]) { runs[1].a = r.a; runs[1].mergedFirst = true; return; }
        const f = Math.min(rule.first, len(r)), rest = len(r) - f;
        if (rest > 0 && rest < rule.lenMin) { out.push({ type: 'foundation', title: TYPE_NAME.foundation, a: r.a, z: r.z }); return; }
        out.push({ type: 'foundation', title: TYPE_NAME.foundation, a: r.a, z: r.a + f - 1 });
        if (rest > 0) pushFree({ a: r.a + f, z: r.z }, TYPE_NAME.regular);
        return;
      }
    }
    if (r.t === 'free') {
      const prev = out[out.length - 1];
      if (len(r) < rule.lenMin && prev && prev.type !== 'app' && runs[i + 1] && runs[i + 1].t === 'app') { runs[i + 1].a = r.a; return; }
      if (len(r) < rule.lenMin && prev && prev.type !== 'summer' && prev.type !== 'app') { prev.z = r.z; return; }
      pushFree(r, prev && prev.type === 'app' ? '面试与录取' : TYPE_NAME.regular);
      return;
    }
    const title = r.t === 'summer' ? (r.mergedFirst ? '磨合与基础 · 暑期线下集训' : TYPE_NAME.summer) : (r.mergedFirst ? '磨合与基础 · 申请季' : '申请季（作品集 · 提交 · 面试）');
    out.push({ type: r.t, title, a: r.a, z: r.z });
  });
  const reg = out.filter(s => s.type === 'regular' && s.title === TYPE_NAME.regular);
  if (reg.length > 1) reg.forEach((s, i) => { s.title = TYPE_NAME.regular + (i ? '（' + '二三四五六七八'[i - 1] + '）' : ''); });
  const sum = out.filter(s => s.type === 'summer');
  if (sum.length > 1) sum.forEach(s => { s.title = Math.floor(s.a / 12) + ' ' + s.title; });
  return out.map(s => ({ type: s.type, title: s.title, start: mstr(s.a), end: mstr(s.z), months: s.z - s.a + 1, weeks: weeks(s.a, s.z) }));
}


function metrics(state) {
  const num = v => { const n=parseFloat(String(v==null?'':v).replace(/[,，\s元¥]/g,''));return isFinite(n)?n:null; };
  const CN=['零','一','二','三','四','五','六','七','八','九','十'];
  const cnNum=n=>n<=10?CN[n]:String(n);
  const stageName=i=>'第'+cnNum(i+1)+'阶段';
  function pd(s) {
  if (!s) return null;
  const m = String(s).trim().match(/^(\d{4})\s*[-/.年]\s*(\d{1,2})(?:\s*[-/.月]\s*(\d{1,2}))?/);
  if (!m) return null;
  const y = +m[1], mo = +m[2], d = m[3] ? +m[3] : null;
  if (mo < 1 || mo > 12 || (d != null && (d < 1 || d > 31))) return null;
  return { y, m: mo, d };
}
const dim = (y, m) => new Date(y, m, 0).getDate();
const dkey = (o, end) => o.y * 10000 + o.m * 100 + (o.d || (end ? 31 : 1));
const fmtD = o => o.d ? `${o.y}年${o.m}月${o.d}日` : `${o.y}年${o.m}月`;
function fmtRange(a, b, rawA, rawB) {
  if (!a && !b) return [rawA, rawB].filter(Boolean).join(' – ');
  if (a && !b) return fmtD(a) + (rawB ? ' – ' + rawB : ' 起');
  if (!a && b) return (rawA ? rawA + ' – ' : '') + fmtD(b);
  if (a.y === b.y && !a.d && !b.d) return a.m === b.m ? fmtD(a) : `${a.y}年${a.m}月 – ${b.m}月`;
  return `${fmtD(a)} – ${fmtD(b)}`;
}
const shortD = o => o ? `${o.y}.${String(o.m).padStart(2, '0')}` : '';
function months(a, b) {
  if (!a || !b) return 0;
  if (a.d || b.d) {
    const da = new Date(a.y, a.m - 1, a.d || 1), db = new Date(b.y, b.m - 1, b.d || dim(b.y, b.m));
    return Math.max(1, Math.round(((db - da) / 864e5 + 1) / 30.44));
  }
  return Math.max(1, (b.y - a.y) * 12 + (b.m - a.m) + 1);
}
function weeksAuto(a, b) {
  if (!a || !b) return 0;
  if (a.d || b.d) {
    const da = new Date(a.y, a.m - 1, a.d || 1), db = new Date(b.y, b.m - 1, b.d || dim(b.y, b.m));
    return Math.max(1, Math.floor(((db - da) / 864e5 + 1) / 7));
  }
  return months(a, b) * 4;
}

  function stageRange(i) {
  const st = state.path.stages[i]; if (!st) return { a: null, b: null };
  let a = null, b = null;
  for (const sg of st.segs) {
    const x = pd(sg.start), y = pd(sg.end);
    if (x && (!a || dkey(x) < dkey(a))) a = x;
    if (y && (!b || dkey(y, 1) > dkey(b, 1))) b = y;
  }
  return { a, b };
}
function stageMonths(i) {
  const st = state.path.stages[i]; if (!st) return 0;
  if (num(st.monthsOverride)) return num(st.monthsOverride);
  const r = stageRange(i); return months(r.a, r.b);
}
function planRange() {
  let a = null, b = null;
  state.path.stages.forEach((_, i) => { const r = stageRange(i); if (r.a && (!a || dkey(r.a) < dkey(a))) a = r.a; if (r.b && (!b || dkey(r.b, 1) > dkey(b, 1))) b = r.b; });
  return { a, b };
}
const perWeeks = p => num(p.weeks) || weeksAuto(pd(p.start), pd(p.end));
function lessons(c, pw) {
  if (c.mode === 'open') return 0;
  if (c.mode === 'fixed') return num(c.fixed) || 0;
  const w = num(c.weeks) || pw || 0;
  return Math.ceil(w / (num(c.every) || 1)) * (num(c.times) || 1) * (num(c.per) || 1);
}
const perTotal = p => { const w = perWeeks(p); return p.groups.reduce((s, g) => s + g.courses.reduce((t, c) => t + lessons(c, w), 0), 0); };
const stagePlanTotal = i => (state.plan.stages[i] ? state.plan.stages[i].periods.reduce((s, p) => s + perTotal(p), 0) : 0);
const planTotal = () => state.show.plan ? state.path.stages.reduce((s, _, i) => s + stagePlanTotal(i), 0) : 0;
const schoolCount = () => state.schools.groups.reduce((s, g) => s + g.items.length, 0);
function stageFee(i) { const f = state.fees.stages[i]; if (!f || f.tbd) return null; return num(f.amount); }
const courseFeeTotal = () => state.fees.stages.reduce((s, _, i) => s + (stageFee(i) || 0), 0);
const appTotal = () => state.fees.app.reduce((s, a) => s + (num(a.amount) || 0), 0);
function partAmt(pt) {
  if (pt.split === 'custom') return num(pt.amount);
  const base = pt.src === 'app' ? appTotal() : stageFee(+String(pt.src).slice(1));
  if (base == null) return null;
  const [n, of] = String(pt.split || '1/1').split('/').map(Number);
  if (!Number.isInteger(n) || !Number.isInteger(of) || n < 1 || n > of) {
    return roundFee(base / (of || 1));
  }
  const cents = Math.round(base * 100);
  return (Math.round(cents * n / of) - Math.round(cents * (n - 1) / of)) / 100;
}
function partLabel(pt) {
  const nm = pt.src === 'app' ? '申请费用' : stageName(+String(pt.src).slice(1)) + '课程';
  if (pt.split === 'custom') return nm + (pt.note ? `（${pt.note}）` : '（部分）');
  const [n, of] = String(pt.split || '1/1').split('/').map(Number);
  return nm + (of > 1 ? `（分${cnNum(of)}期 · 第${cnNum(n)}期）` : '');
}
const instStd = it => it.parts.reduce((s, p) => s + (partAmt(p) || 0), 0);
const coveredAmt = src => state.fees.pay.items.reduce((t, it) => t + it.parts.reduce((u, pt) => u + (pt.src === src ? (partAmt(pt) || 0) : 0), 0), 0);
const hasPart = src => state.fees.pay.items.some(it => it.parts.some(pt => pt.src === src));
const roundFee = n => Math.round(n * 100) / 100;
const quoteDate = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai', year: 'numeric', month: 'numeric', day: 'numeric' });
function quoteDay() {
  const parts = Object.fromEntries(quoteDate.formatToParts(new Date()).map(({type, value}) => [type, +value]));
  return dkey({ y: parts.year, m: parts.month, d: parts.day });
}
function paymentDate(value, allowMonth = false) {
  const str = String(value || '').trim();
  if (!/^\d{4}\s*[-/.年]\s*\d{1,2}(?:\s*[-/.月]\s*\d{1,2}\s*日?|\s*月)?$/.test(str)) return null;
  const d = pd(str);
  if (!d || (d.d == null && !allowMonth) || d.d > dim(d.y, d.m)) return null;
  return { ...d, d: d.d || dim(d.y, d.m) };
}
function earlyOffer(it, sd, due, today) {
  const pay = state.fees.pay, price = num(it.early);
  if (!pay.early || !String(it.early ?? '').trim()) return { price: null };
  const globalSet = !!String(pay.earlyUntil || '').trim();
  const globalUntil = paymentDate(pay.earlyUntil);
  const until = globalSet && !globalUntil ? null :
    globalUntil && (!due || dkey(globalUntil) <= dkey(due)) ? globalUntil : due;
  if (price == null || price < 0 || roundFee(price) > roundFee(sd)) return { price: null, until, status: '金额无效' };
  if (!until) return { price: null, status: '待填有效期' };
  if (dkey(until) < today) return { price: null, until, status: '已截止' };
  return { price: roundFee(price), until };
}

  const key=x=>JSON.stringify(x);
  const pkey=p=>key([p.start,p.end,p.weeks]);
  const ckey=(c,w)=>key([c.mode,c.fixed,c.weeks,c.every,c.times,c.per,w]);
  const out={ranges:state.path.stages.map((_,i)=>stageRange(i)),months:state.path.stages.map((_,i)=>stageMonths(i)),range:planRange(),
    stageTotals:state.path.stages.map((_,i)=>stagePlanTotal(i)),total:planTotal(),stageFees:state.fees.stages.map((_,i)=>stageFee(i)),
    courseFees:courseFeeTotal(),appFees:appTotal(),weeks:{},lessons:{},periodTotals:{},parts:{},installments:{},offers:{},covered:{}};
  for(const st of state.plan.stages)for(const p of st.periods){
    const w=perWeeks(p);out.weeks[pkey(p)]=w;out.periodTotals[key(p)]=perTotal(p);
    for(const g of p.groups)for(const c of g.courses)out.lessons[ckey(c,w)]=lessons(c,w);
  }
  for(const it of state.fees.pay.items){
    for(const pt of it.parts)out.parts[key(pt)]=partAmt(pt);
    const sd=roundFee(instStd(it)),due=paymentDate(it.deadline,true);
    out.installments[key(it)]=instStd(it);out.offers[key(it)]=earlyOffer(it,sd,due,quoteDay());
  }
  for(const src of ['app',...state.fees.stages.map((_,i)=>'s'+i)])out.covered[src]=coveredAmt(src);
  return out;
}

return {presets:PRESETS,lib:LIB,intakeEnd,splitStages,metrics};
})();

/* Cloud workspaces: all authorization is enforced on the server, never by a client-side filter. */
