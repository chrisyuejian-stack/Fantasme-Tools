/* 方案助手：整理咨询记录 · 阶段与课程 · 报价 · 价目表与规则 */
(async () => {
await window.FQCloud?.ready;
if(window.FQCloud)await window.FQCloud.bridgeReady();
'use strict';
const S2 = window.FQS2;
if (!S2 || S2.kind !== 'plan') return;
const { esc, list, clone, money, I, bridge } = S2;
const TYPE_NAME = { foundation: '磨合与基础', regular: '专业提升', summer: '暑期线下集训', app: '申请季' };
const SRC = { rule: ['后台规则', 'rule'], case: ['参考案例', 'case'], ai: ['AI 判断', 'ai'] };

/* ---------- 工具 ---------- */
const mon = s => { const m = /^(\d{4})-(\d{1,2})/.exec(String(s || '')); return m ? +m[1] * 12 + (+m[2] - 1) : null; };
const mstr = n => Math.floor(n / 12) + '-' + String(n % 12 + 1).padStart(2, '0');
const mdot = s => String(s || '').replace('-', '.');
const nextMonth = () => { const d = new Date(); return mstr(d.getFullYear() * 12 + d.getMonth() + 1); };
const meta = () => { try { return bridge.getMeta() || {}; } catch (_) { return {}; } };
const setMeta = v => { try { bridge.setMeta(v); } catch (_) {} };
const restage = st => ({...st});

const tabs = [
  { id: 'fill', label: '整理咨询记录', width: 600, render: renderFill },
  { id: 'courses', label: '阶段与课程', width: 760, render: renderCourses },
  { id: 'quote', label: '报价', width: 560, render: renderQuote, refresh: () => S2.activeTab() === 'quote' && S2.show('quote') }
];
S2.tabs(tabs);
const ready = () => { if (!bridge.ready()) throw Error('方案还没加载好，请稍等'); };

/* ================= 整理咨询记录 ================= */
const FIELD_LIST = [['student.name', '学生姓名'], ['student.majorCN', '申请方向（中文）'], ['student.majorEN', '申请方向（英文）'], ['student.title', '方案标题'],
  ['schools.country', '目标国家'], ['schools.majorCN', '院校页 · 专业（中文）'], ['schools.majorEN', '院校页 · 专业（英文）'], ['strategy.bullets', '申请 / 学习策略（每行一条）'], ['schools.note', '院校页备注']];
function fillFields() {
  const r = bridge.read(), f = r.form, get = p => p.split('.').reduce((o, k) => o == null ? o : o[k], f);
  const out = FIELD_LIST.map(([path, label]) => ({ path, label, value: get(path) ?? '' }));
  const a = list(f.assessment);
  if (a.length) a.slice(0, 3).forEach((x, i) => out.push({ path: 'assessment.' + i + '.text', label: '学生测评反馈' + (a.length > 1 ? ' ' + (i + 1) : ''), value: x.text || '' }));
  else out.push({ path: 'assessment.+', label: '学生测评反馈', value: '' });
  return out;
}
let fillResult = null;
function renderFill(body, foot) {
  const m = meta();
  body.innerHTML = `<label class="s2-lab">咨询记录（粘贴聊天记录、会议纪要都可以）<textarea class="s2-notes" rows="7" maxlength="12000" placeholder="例如：孩子现在高二，学了 6 年古典声乐，去年开始喜欢音乐剧……家长希望英美都申，最好 2028 年秋天入学，课程这块预算 13 万左右……">${esc(m.notes || '')}</textarea></label>
  <div class="s2-row"><button type="button" class="s2-btn" data-go data-busy="正在整理…">${I.spark}整理成表单建议</button><span class="s2-muted" data-count></span></div>
  <div data-out></div>`;
  const ta = body.querySelector('textarea');
  const cnt = () => { body.querySelector('[data-count]').textContent = ta.value.trim() ? ta.value.trim().length + ' 字 · 只发送给 AI，不会自动改表' : ''; };
  ta.oninput = () => { cnt(); setMeta({ notes: ta.value }); }; cnt();
  body.querySelector('[data-go]').onclick = e => S2.run(e.currentTarget, () => runFill(ta.value));
  if (fillResult) drawFill();
  foot.append(S2.askBar('用一句话调整，比如：申请方向保留古典，音乐剧作为第二方向', [], v => runFill(ta.value, v)));
  const act = S2.h(`<div class="s2-acts"><button type="button" class="s2-btn" data-apply disabled>采用选中的建议</button><button type="button" class="s2-btn ghost" data-undo>${I.undo}撤销</button><span class="s2-muted s2-grow">不会自动改表 · 采用后可撤销</span></div>`);
  foot.append(act);
  act.querySelector('[data-apply]').onclick = applyFill;
  act.querySelector('[data-undo]').onclick = () => S2.undo();
}
async function runFill(notes, instruction) {
  ready();
  if (String(notes || '').trim().length < 10) throw Error('请先粘贴咨询记录');
  const fields = fillFields();
  const res = await S2.post('plan/fill', { notes, fields: fields.map(f => ({ ...f, path: f.path })), instruction, previous: fillResult ? fillResult.items.map(x => ({ path: x.path, value: x.value })) : [] });
  res.items.forEach(x => { x.on = x.sure; });
  res.extraOn = { budget: !!res.extra.budget, start: !!res.extra.start, intake: !!res.extra.intake };
  fillResult = res; drawFill();
}
function drawFill() {
  const out = S2.body.querySelector('[data-out]'); if (!out || !fillResult) return;
  const r = fillResult, sure = r.items.filter(x => x.sure).length, ex = r.extra;
  const extraRows = [['budget', '目标课程总费用', ex.budget ? money(ex.budget) + '（严格上限）' : '', ex.budgetQuote, ex.budgetSure ? '' : '“左右 / 大概”的说法，请确认是否就按这个数封顶'],
    ['start', '签单 / 开课', ex.start ? mdot(ex.start) : '', ex.startQuote, ''], ['intake', '目标入学', ex.intake, ex.intakeQuote, '']].filter(x => x[2]);
  out.innerHTML = `<div class="s2-card">
    <div class="s2-card-h"><b>建议填写 ${r.items.length} 项</b><span class="s2-muted">· ${r.items.length - sure} 项需你确认</span><span class="s2-grow"></span><button type="button" class="s2-link" data-all>全选</button></div>
    ${r.items.length ? r.items.map((x, i) => `<label class="s2-fill${x.sure ? '' : ' unsure'}"><input type="checkbox" data-i="${i}"${x.on ? ' checked' : ''}><span class="s2-fl">${esc(x.label)}</span><span class="s2-fv"><span class="s2-old">${x.before === '' || x.before == null ? '（空）' : esc(String(x.before).slice(0, 80))}</span><span class="s2-new">${esc(String(x.value))}</span>${x.quote ? `<span class="s2-quote">原话：“${esc(x.quote)}”</span>` : ''}${x.note ? `<span class="s2-warn">${esc(x.note)}</span>` : ''}</span></label>`).join('') : '<p class="s2-empty">没有可以填进表单的新信息。</p>'}
  </div>
  ${extraRows.length ? `<div class="s2-card"><div class="s2-card-h"><b>用于生成课程</b><span class="s2-muted">· 采用后填到「阶段与课程」</span></div>${extraRows.map(([k, label, v, q, w]) => `<label class="s2-fill${w ? ' unsure' : ''}"><input type="checkbox" data-x="${k}"${r.extraOn[k] ? ' checked' : ''}><span class="s2-fl">${label}</span><span class="s2-fv"><span class="s2-new">${esc(v)}</span>${q ? `<span class="s2-quote">原话：“${esc(q)}”</span>` : ''}${w ? `<span class="s2-warn">${esc(w)}</span>` : ''}</span></label>`).join('')}</div>` : ''}
  ${r.missing.length ? `<div class="s2-card soft"><b>还需要问清楚</b><ul>${r.missing.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>` : ''}
  ${r.reply ? `<p class="s2-muted">${esc(r.reply)}</p>` : ''}`;
  out.querySelectorAll('[data-i]').forEach(c => c.onchange = () => { r.items[+c.dataset.i].on = c.checked; count(); });
  out.querySelectorAll('[data-x]').forEach(c => c.onchange = () => { r.extraOn[c.dataset.x] = c.checked; count(); });
  out.querySelector('[data-all]').onclick = () => { r.items.forEach(x => x.on = true); drawFill(); };
  count();
}
function count() {
  const r = fillResult, b = S2.foot.querySelector('[data-apply]'); if (!b || !r) return;
  const n = r.items.filter(x => x.on).length + Object.entries(r.extraOn).filter(([k, v]) => v && r.extra[k]).length;
  b.disabled = !n; b.textContent = n ? '采用选中的 ' + n + ' 项' : '采用选中的建议';
}
function applyFill() {
  const r = fillResult; if (!r) return;
  try {
    ready();
    const edits = [];
    for (const x of r.items.filter(x => x.on)) {
      if (x.path === 'assessment.+') edits.push({ op: 'append', path: 'assessment', value: { label: '', text: String(x.value) }, label: x.label });
      else edits.push({ op: 'set', path: x.path, value: x.value, label: x.label });
      if (x.path === 'strategy.bullets') { edits.push({ op: 'set', path: 'strategy.on', value: true, label: '显示策略' }); edits.push({ op: 'set', path: 'show.strategy', value: true, label: '显示策略' }); }
    }
    const ex = {};
    if (r.extraOn.budget && r.extra.budget) ex.budget = r.extra.budget;
    if (r.extraOn.start && r.extra.start) ex.start = r.extra.start;
    if (r.extraOn.intake && r.extra.intake) ex.intake = r.extra.intake;
    S2.withUndo('采用 ' + (edits.length + Object.keys(ex).length) + ' 项建议', () => {
      if (edits.length) bridge.applyPlan(null, null, null, edits, []);
      if (Object.keys(ex).length) setMeta({ inputs: { ...(meta().inputs || {}), ...ex, stages: null } });
    });
    r.items = r.items.filter(x => !x.on);
    for (const k of Object.keys(ex)) r.extra[k] = k === 'budget' ? null : '';
    drawFill();
  } catch (e) { S2.note(e.message, 'err'); }
}

/* ================= 阶段与课程 ================= */
let rulesCache = null, proposal = null, pick = 0;
async function loadRules() { await refreshStages(); return rulesCache; }
let stageResult={stages:[],end:'',mode:'ai'},stageVersion=0;
async function refreshStages(){
  const version=++stageVersion;
  const r=await S2.post('plan/stages',inputs());
  if(version!==stageVersion)return;
  stageResult=r;rulesCache={mode:r.mode,stage:null};
}
function inputs() {
  const m = meta().inputs || {};
  return { start: m.start || nextMonth(), intake: m.intake || '', end: m.end || '', budget: m.budget || '', mode: m.mode || (rulesCache && rulesCache.mode) || 'ai', stages: m.stages || null };
}
function saveInputs(v) { setMeta({ inputs: { ...(meta().inputs || {}), ...v } }); }
function currentStages() { return stageResult.stages; }

function renderCourses(body, foot) {
  body.innerHTML = '<p class="s2-muted">正在读取规则…</p>';
  loadRules().then(() => drawCourses(body, foot)).catch(e => S2.note(e.message, 'err'));
}
function drawCourses(body, foot) {
  const v = inputs();
  const autoEnd = stageResult.end;
  body.innerHTML = `<div class="s2-grid4">
    <label class="s2-lab">签单 / 开课<input type="month" data-k="start" value="${esc(v.start)}"></label>
    <label class="s2-lab">目标入学<input data-k="intake" value="${esc(v.intake)}" placeholder="如 2028 秋"></label>
    <label class="s2-lab">规划到<input type="month" data-k="end" value="${esc(v.end || (autoEnd != null ? autoEnd : ''))}"></label>
    <label class="s2-lab"><span>目标课程总费用 <b class="s2-strict">严格上限</b></span><input type="number" min="0" step="1000" data-k="budget" value="${esc(v.budget)}" placeholder="元"></label>
  </div>
  <div class="s2-row"><span class="s2-muted">选课方式</span><div class="s2-seg"><button type="button" data-mode="rules">只按后台规则</button><button type="button" data-mode="ai">规则 + AI 判断（参考模版案例）</button></div><span class="s2-grow"></span><button type="button" class="s2-link" data-rules>阶段与选课规则</button></div>
  <div data-tl></div>
  <div class="s2-row"><button type="button" class="s2-btn" data-gen data-busy="正在生成…">${I.spark}${proposal ? '重新生成课程' : '生成阶段与课程'}</button><span class="s2-muted s2-grow">金额由程序按共享价目表计算，AI 只负责选课和课时</span></div>
  <div data-res></div>`;
  body.querySelectorAll('[data-k]').forEach(el => el.onchange = async () => {
    const k = el.dataset.k, val = k === 'budget' ? (el.value ? Math.round(+el.value) : '') : el.value.trim();
    const patch = { [k]: val };
    if (k !== 'budget') patch.stages = null;
    if (k === 'intake') patch.end = '';
    saveInputs(patch); try { await refreshStages(); if(k==='intake') { saveInputs({end:stageResult.end}); body.querySelector('[data-k=end]').value=stageResult.end; } drawTimeline(); } catch(e) { S2.note(e.message,'err'); } if (proposal && k === 'budget') S2.note('目标总费用改了，请点「重新生成课程」或用下方输入框让 AI 调整。', 'info');
  });
  const seg = body.querySelectorAll('[data-mode]');
  const setSeg = m => seg.forEach(b => { b.classList.toggle('on', b.dataset.mode === m); b.setAttribute('aria-pressed', String(b.dataset.mode === m)); });
  setSeg(v.mode); seg.forEach(b => b.onclick = () => { saveInputs({ mode: b.dataset.mode }); setSeg(b.dataset.mode); });
  body.querySelector('[data-rules]').onclick = () => S2.openSettings('rules');
  body.querySelector('[data-gen]').onclick = e => S2.run(e.currentTarget, () => generate());
  drawTimeline();
  if (proposal) drawProposal();
  foot.append(S2.askBar('用一句话调整本页，比如：给第 2 阶段加视唱练耳课', ['把暑期线下集训和专业提升阶段合并', '给第 2 阶段加视唱练耳课', '磨合期缩成 2 个月'], ins => generate(ins)));
  const act = S2.h(`<div class="s2-acts"><button type="button" class="s2-btn" data-apply disabled>替换阶段与课程</button><label class="s2-check"><input type="checkbox" data-fees checked>同时写入费用与分期</label><button type="button" class="s2-btn ghost" data-undo>${I.undo}撤销</button><span class="s2-muted s2-grow">采用前不动方案 · 可撤销</span></div>`);
  foot.append(act);
  act.querySelector('[data-apply]').onclick = applyProposal;
  act.querySelector('[data-undo]').onclick = () => S2.undo();
  updateApply();
}
const TL_CLS = { foundation: 'f', regular: 'r', summer: 's', app: 'a' };
function drawTimeline() {
  const el = S2.body.querySelector('[data-tl]'); if (!el) return;
  const st = proposal ? proposal.variants[pick].stages : currentStages();
  if (!st.length) { el.innerHTML = '<p class="s2-empty">填写开课时间和目标入学（或「规划到」）后，会按后台规则自动划分阶段。</p>'; return; }
  const custom = !!inputs().stages;
  el.innerHTML = `<div class="s2-tl-h"><span class="s2-muted">阶段划分 · ${custom ? '已手动调整' : '按后台规则自动切分'}</span><span class="s2-grow"></span>${custom ? '<button type="button" class="s2-link" data-reset>按规则重新划分</button>' : ''}<button type="button" class="s2-link" data-edit>调整阶段日期</button></div>
  <div class="s2-tl" style="grid-template-columns:${st.map(s => s.months + 'fr').join(' ')}">${st.map((s, i) => `<div class="s2-tlb ${TL_CLS[s.type]}" title="${esc(s.title)}">${'①②③④⑤⑥⑦⑧⑨⑩'[i] || i + 1} ${esc(s.title.replace(/（.*）/, ''))} · ${s.months}月/${s.weeks}周</div>`).join('')}</div>
  <div class="s2-tl s2-tl-d" style="grid-template-columns:${st.map(s => s.months + 'fr').join(' ')}">${st.map(s => `<span>${mdot(s.start)}</span>`).join('')}</div><div data-ed></div>`;
  el.querySelector('[data-edit]').onclick = () => editStages(el.querySelector('[data-ed]'), st);
  const rs = el.querySelector('[data-reset]'); if (rs) rs.onclick = () => { saveInputs({ stages: null }); refreshStages().then(drawTimeline).catch(e=>S2.note(e.message,'err')); };
}
function editStages(box, st) {
  if (box.innerHTML) { box.innerHTML = ''; return; }
  const rows = st.map(s => ({ type: s.type, title: s.title, start: s.start, end: s.end }));
  const draw = () => {
    box.innerHTML = `<div class="s2-card"><div class="s2-card-h"><b>阶段日期</b><span class="s2-muted">· 首尾要相接</span></div>${rows.map((r, i) => `<div class="s2-st-row" data-i="${i}">
      <input aria-label="阶段名称" data-f="title" value="${esc(r.title)}">
      <select aria-label="阶段类型" data-f="type">${Object.entries(TYPE_NAME).map(([k, n]) => `<option value="${k}"${k === r.type ? ' selected' : ''}>${n}</option>`).join('')}</select>
      <input type="month" aria-label="开始" data-f="start" value="${r.start}"><input type="month" aria-label="结束" data-f="end" value="${r.end}">
      <button type="button" class="s2-icon" data-merge title="与下一阶段合并" aria-label="与下一阶段合并"${i === rows.length - 1 ? ' disabled' : ''}>${I.down}</button></div>`).join('')}
      <div class="s2-row"><button type="button" class="s2-btn small" data-ok>使用这些阶段</button><span class="s2-muted" data-err></span></div></div>`;
    box.querySelectorAll('[data-f]').forEach(inp => inp.onchange = () => { rows[+inp.closest('[data-i]').dataset.i][inp.dataset.f] = inp.value; });
    box.querySelectorAll('[data-merge]').forEach(b => b.onclick = () => { const i = +b.closest('[data-i]').dataset.i; rows[i].end = rows[i + 1].end; rows[i].title = rows[i].title + ' + ' + rows[i + 1].title.replace(/（.*）/, ''); rows.splice(i + 1, 1); draw(); });
    box.querySelector('[data-ok]').onclick = async () => {
      const ok = rows.every(r => mon(r.start) != null && mon(r.end) != null && mon(r.end) >= mon(r.start)) && rows.every((r, i) => !i || mon(r.start) === mon(rows[i - 1].end) + 1);
      if (!ok) { box.querySelector('[data-err]').textContent = '日期不连续或有误：每个阶段的开始应是上一阶段结束的下个月'; return; }
      saveInputs({ stages: rows.map(restage) }); try { await refreshStages(); proposal = null; box.innerHTML = ''; drawTimeline(); drawProposal(); updateApply(); } catch(e) { S2.note(e.message,'err'); }
    };
  };
  draw();
}
async function generate(instruction) {
  ready();
  await bridge.sync();
  await loadRules();
  const v = inputs(), r = bridge.read();
  const stages = instruction && proposal ? proposal.variants[pick].stages : currentStages();
  if (!stages.length) throw Error('请先填写开课时间和目标入学');
  if (!v.budget) S2.note('没有填写目标课程总费用：会按建议课时生成，不做预算约束。', 'info');
  const res = await S2.post('plan/courses', {
    budget: v.budget || null, mode: v.mode, stages: stages.map(s => ({ type: s.type, title: s.title, start: s.start, end: s.end })),
    student: { major: r.form.student.majorCN, majorEN: r.form.student.majorEN, assessment: r.assessment, strategy: r.form.strategy && r.form.strategy.bullets, notes: (meta().notes || '').slice(0, 2500), schools: r.schools, intake: v.intake },
    catalog: r.courseCatalog, templates: bridge.templates(r.form.student.majorCN || ''),
    current: instruction && proposal ? { stages: proposal.variants[pick].stages } : null, instruction: instruction || ''
  });
  proposal = res; pick = 0;
  if (instruction) { const st = res.variants[0].stages; const cur = currentStages(); if (st.length !== cur.length || st.some((s, i) => !cur[i] || s.start !== cur[i].start || s.end !== cur[i].end)) saveInputs({ stages: st.map(s => ({ type: s.type, title: s.title, start: s.start, end: s.end, months: s.months, weeks: s.weeks })) }); }
  drawTimeline(); drawProposal(); updateApply();
  if (instruction && res.reply) S2.toast(res.reply);
}
function drawProposal() {
  const el = S2.body.querySelector('[data-res]'); if (!el) return;
  if (!proposal) { el.innerHTML = ''; return; }
  const p = proposal, vr = p.variants[pick], budget = p.budget;
  const over = budget && vr.total > budget, left = budget ? budget - vr.total : null;
  el.innerHTML = `<div class="s2-card">
    <div class="s2-card-h"><span class="s2-muted">选课依据</span><b>${esc(p.rule)}</b><span class="s2-grow"></span><span class="s2-legend"><i class="ai"></i>AI 判断 <i class="case"></i>参考案例 <i class="rule"></i>后台规则 <i class="off"></i>线下</span></div>
    ${vr.stages.map((s, i) => `<div class="s2-stage"><div class="s2-stage-t"><b>${'①②③④⑤⑥⑦⑧⑨⑩'[i] || i + 1} ${esc(s.title)}</b><span>${mdot(s.start)} – ${mdot(s.end)}</span><span class="s2-mw">${s.months} 个月 · ${s.weeks} 周</span></div>
      <div class="s2-cs">${s.groups.flatMap(g => g.courses.map(c => `<span class="s2-c ${c.src}${s.type === 'summer' ? ' off' : ''}${c.price == null ? ' np' : ''}" title="${esc(g.name)} · ${c.pkg ? '按期' : c.min + ' 分钟 · ' + (c.price != null ? '单价 ' + money(c.price) : '未定价')}">${esc(c.cn)} ${c.pkg ? '1 期' : c.lessons}${c.locked ? '（指定）' : ''}</span>`)).join('') || '<span class="s2-muted">（本阶段没有安排课程）</span>'}</div>
      <b class="s2-amt">${money(s.amount)}</b></div>`).join('')}
  </div>
  ${p.missing.length && !vr.total ? `<div class="s2-total over"><span>价目表里还没有这些课程的单价，无法核算总费用，也无法按目标总费用调整课时。</span></div>` : `<div class="s2-total${over ? ' over' : ''}"><span>${p.missing.length ? '已定价课程合计' : '课程合计'} <b>${money(vr.total)}</b></span>${budget ? `<span class="s2-muted">/ 目标 ${money(budget)}</span><span class="s2-grow"></span><b class="${over ? 's2-bad' : 's2-good'}">${over ? '超出 ' + money(-left) : '不超上限 · 余 ' + money(left)}</b>` : '<span class="s2-grow"></span><span class="s2-muted">未设目标总费用</span>'}</div>`}
  ${p.missing.length ? `<div class="s2-card warn"><b>${p.missing.length} 门课没有单价，没计入合计：</b>${p.missing.map(esc).join('、')}<div><button type="button" class="s2-link" data-prices>去价目表填写</button></div></div>` : ''}
  ${p.warn.map(w => `<div class="s2-card warn">${esc(w)}</div>`).join('')}
  ${p.reasons.length ? `<div class="s2-card soft"><b>为什么这样配课</b>${p.reasons.map(r => `<div class="s2-why"><span class="s2-src ${r.src}">${SRC[r.src][0]}</span><span>${esc(r.text)}</span></div>`).join('')}</div>` : ''}
  ${p.variants.length > 1 ? `<div class="s2-vars">${p.variants.map((x, i) => `<label class="s2-var${i === pick ? ' on' : ''}"><input type="radio" name="s2var" value="${i}"${i === pick ? ' checked' : ''}><span><b>${esc(x.label)}</b><br>${esc(x.desc)}<br><b class="${budget && x.total > budget ? 's2-bad' : ''}">${money(x.total)}</b></span></label>`).join('')}</div>` : ''}`;
  el.querySelectorAll('[name=s2var]').forEach(r => r.onchange = () => { pick = +r.value; drawTimeline(); drawProposal(); });
  const pr = el.querySelector('[data-prices]'); if (pr) pr.onclick = () => S2.openSettings('prices');
}
function updateApply() { const b = S2.foot.querySelector('[data-apply]'); if (b) { b.disabled = !proposal; b.textContent = proposal ? '用「' + proposal.variants[pick].label + '」替换阶段与课程' : '替换阶段与课程'; } }
function toPlan(vr) {
  return vr.stages.map(s => ({
    path: { title: s.title, monthsOverride: '', segs: [{ start: s.start, end: s.end, tag: s.type === 'summer' ? '线下集训' : s.type === 'app' ? '申请季' : '', intro: '', bullets: list(s.goal).join('\n') }] },
    plan: { note: '', periods: [{ title: '', start: s.start, end: s.end, weeks: String(s.weeks), mode: s.type === 'summer' ? '线下' : '线上 / 线下', note: '',
      groups: s.groups.map(g => ({ name: g.name, courses: g.courses.map(c => c.pkg ? { cn: c.cn, en: c.en, mode: 'open', every: 1, times: 1, per: 1, min: 45, weeks: '', fixed: '', text: '按期 · 1 期', desc: '' } : { cn: c.cn, en: c.en, mode: 'fixed', every: 1, times: 1, per: 1, min: c.min || 45, weeks: '', fixed: String(c.lessons), text: '', desc: '' }) })) }] },
    amount: s.groups.some(g => g.courses.some(c => c.price == null)) ? null : s.amount
  }));
}
function applyProposal() {
  if (!proposal) return;
  try {
    ready();
    const vr = proposal.variants[pick], fees = S2.foot.querySelector('[data-fees]').checked;
    if (proposal.budget && vr.total > proposal.budget && !confirm('这个配法超过目标总费用，仍要采用吗？')) return;
    const st = toPlan(vr);
    S2.withUndo('替换阶段与课程', () => bridge.applyS2(st, fees ? st.map(x => x.amount) : null, fees));
  } catch (e) { S2.note(e.message, 'err'); }
}

/* ================= 报价（按价目表统一核算，不在这里调价） ================= */
function renderQuote(body, foot) {
  body.innerHTML = '<p class="s2-muted">正在读取价目表…</p>';
  bridge.sync().then(()=>S2.post('plan/quote',{stages:bridge.read().stages})).then(result => {
    ready();
    const target=(meta().inputs||{}).budget,st=result.stages,total=result.total,missing=result.missing;
    body.innerHTML = `<p class="s2-muted">按共享价目表统一核算当前方案的课程，写入方案的费用与分期；优惠和改价由顾问在方案里手动处理。</p>
    ${st.length ? st.map((s, i) => `<div class="s2-card"><div class="s2-card-h"><b>${'①②③④⑤⑥⑦⑧⑨⑩'[i] || i + 1} ${esc(s.title || '第' + (i + 1) + '阶段')}</b><span class="s2-muted">${mdot(s.start)} – ${mdot(s.end)}</span><span class="s2-grow"></span><b>${money(s.amount)}</b></div>
      <table class="s2-tbl"><thead><tr><th>课程</th><th class="r">课时 × 时长</th><th class="r">单价</th><th class="r">小计</th></tr></thead><tbody>${s.rows.map(c => `<tr${c.price == null ? ' class="np"' : ''}><td>${esc(c.name)}</td><td class="r">${c.lessons} × ${c.minutes}′</td><td class="r">${c.price == null ? '未定价' : money(c.price)}</td><td class="r">${money(c.amount)}</td></tr>`).join('') || '<tr><td colspan="4" class="s2-muted">本阶段没有计课时的课程</td></tr>'}</tbody></table></div>`).join('') : '<p class="s2-empty">方案里还没有课程计划。</p>'}
    <div class="s2-total${target && total > target ? ' over' : ''}"><span>课程总费用 <b>${money(total)}</b></span>${target ? `<span class="s2-muted">/ 目标 ${money(target)}</span>` : ''}</div>
    ${missing.length ? `<div class="s2-card warn"><b>${missing.length} 门课没有单价：</b>${[...new Set(missing.map(c => c.name + ' · ' + c.minutes + '分钟'))].map(esc).join('、')}<div><button type="button" class="s2-link" data-prices>去价目表填写</button></div></div>` : ''}`;
    const pr = body.querySelector('[data-prices]'); if (pr) pr.onclick = () => S2.openSettings('prices');
    const act = S2.h(`<div class="s2-acts"><button type="button" class="s2-btn" data-w${st.length ? '' : ' disabled'}>写入方案的费用</button><label class="s2-check"><input type="checkbox" data-pay checked>按阶段生成分期</label><button type="button" class="s2-btn ghost" data-undo>${I.undo}撤销</button><button type="button" class="s2-link" data-prices2>价目表</button></div>`);
    foot.append(act);
    act.querySelector('[data-w]').onclick = () => { try { ready(); S2.withUndo('写入费用', () => bridge.setFees(st.map(s => s.missing.length ? null : Math.round(s.amount * 100) / 100), act.querySelector('[data-pay]').checked)); } catch (e) { S2.note(e.message, 'err'); } };
    act.querySelector('[data-undo]').onclick = () => S2.undo();
    act.querySelector('[data-prices2]').onclick = () => S2.openSettings('prices');
  }).catch(e => S2.note(e.message, 'err'));
}

/* ================= 设置：价目表 / 阶段与选课规则 ================= */
let setTab = 'prices';
S2.openSettings = async (tab) => {
  setTab = tab || setTab;
  const f = S2.dialog('方案助手设置', `<nav class="s2-dtabs"><button type="button" data-t="prices">共享价目表</button><button type="button" data-t="rules">阶段与选课规则</button></nav><div data-pane><p class="s2-muted">读取中…</p></div>`, true);
  f.querySelectorAll('[data-t]').forEach(b => b.onclick = () => { setTab = b.dataset.t; S2.openSettings(setTab); });
  f.querySelectorAll('[data-t]').forEach(b => b.classList.toggle('on', b.dataset.t === setTab));
  const pane = f.querySelector('[data-pane]');
  try { if (setTab === 'prices') await pricePane(pane); else await rulesPane(pane); } catch (e) { pane.innerHTML = `<p class="s2-bad">${esc(e.message)}</p>`; }
};
async function pricePane(pane) {
  const cur = await S2.settings('prices', true);
  const rows = clone(cur.value.items || []);
  const catalog = bridge.ready() ? bridge.read().courseCatalog : [];
  const draw = () => {
    pane.innerHTML = `<p class="s2-muted">原则价 · 全员共用，保存在服务器上 · 只在工具站内部使用。${cur.updatedAt ? '上次保存：' + esc(cur.updatedBy) + ' · ' + new Date(cur.updatedAt).toLocaleString('zh-CN') : '还没有保存过'}</p>
    <div class="s2-row"><button type="button" class="s2-btn small ghost" data-add>${I.plus}新增课程</button><button type="button" class="s2-btn small ghost" data-cat>从课程库补齐课程名</button><button type="button" class="s2-btn small ghost" data-old>导入本机旧单价</button><span class="s2-grow"></span><input class="s2-filter" placeholder="筛选课程" aria-label="筛选课程"></div>
    <div class="s2-ptbl-w"><table class="s2-ptbl"><thead><tr><th>课程</th><th>英文名</th><th>计价</th><th class="r">45 分钟</th><th class="r">60 分钟</th><th class="r">90 分钟 / 每期</th><th>备注</th><th></th></tr></thead><tbody>
    ${rows.map((r, i) => `<tr data-i="${i}"><td><input data-f="cn" value="${esc(r.cn)}" aria-label="课程名"></td><td><input data-f="en" value="${esc(r.en)}" aria-label="英文名"></td>
      <td><select data-f="unit" aria-label="计价方式"><option value="lesson"${r.unit !== 'package' ? ' selected' : ''}>按课时</option><option value="package"${r.unit === 'package' ? ' selected' : ''}>按期打包</option></select></td>
      ${r.unit === 'package' ? `<td></td><td></td><td><input class="r" data-p="pkg" inputmode="decimal" value="${esc(Object.values(r.prices || {})[0] ?? '')}" aria-label="每期价格"></td>` : ['45', '60', '90'].map(m => `<td><input class="r" data-p="${m}" inputmode="decimal" value="${esc(r.prices && r.prices[m] != null ? r.prices[m] : '')}" aria-label="${m}分钟单价"></td>`).join('')}
      <td><input data-f="note" value="${esc(r.note || '')}" aria-label="备注"></td><td><button type="button" class="s2-icon" data-del aria-label="删除">${I.x}</button></td></tr>`).join('')}
    </tbody></table></div>
    <div class="s2-row"><button type="button" class="s2-btn" data-save>保存价目表</button><span class="s2-muted" data-msg></span></div>`;
    pane.querySelectorAll('tr[data-i]').forEach(tr => {
      const r = rows[+tr.dataset.i];
      tr.querySelectorAll('[data-f]').forEach(inp => inp.onchange = () => { r[inp.dataset.f] = inp.value.trim(); if (inp.dataset.f === 'unit') { r.prices = {}; draw(); } });
      tr.querySelectorAll('[data-p]').forEach(inp => inp.onchange = () => { r.prices = r.prices || {}; const v = inp.value.replace(/[,，\s¥元]/g, ''); const k = inp.dataset.p === 'pkg' ? '0' : inp.dataset.p; if (v === '') delete r.prices[k]; else r.prices[k] = +v; });
      tr.querySelector('[data-del]').onclick = () => { rows.splice(+tr.dataset.i, 1); draw(); };
    });
    pane.querySelector('.s2-filter').oninput = e => { const q = e.target.value.trim().toLowerCase(); pane.querySelectorAll('tr[data-i]').forEach(tr => { const r = rows[+tr.dataset.i]; tr.hidden = q && !(r.cn + ' ' + r.en).toLowerCase().includes(q); }); };
    pane.querySelector('[data-add]').onclick = () => { rows.push({ cn: '', en: '', unit: 'lesson', prices: {}, note: '' }); draw(); const ins = pane.querySelectorAll('[data-f=cn]'); ins[ins.length - 1].focus(); };
    pane.querySelector('[data-cat]').onclick = () => { let n = 0; for (const c of catalog) if (!rows.some(r => r.cn === c.cn)) { rows.push({ cn: c.cn, en: c.en, unit: 'lesson', prices: {}, note: '' }); n++; } draw(); pane.querySelector('[data-msg]').textContent = n ? '已补齐 ' + n + ' 门课程，填好单价后保存' : '课程库里的课程都已在表中'; };
    pane.querySelector('[data-old]').onclick = () => {
      const old = bridge.rates ? bridge.rates() : {}; let n = 0;
      for (const [k, v] of Object.entries(old || {})) {
        const [cn, min] = k.split('|'); const price = +v; if (!cn || !Number.isFinite(price)) continue;
        let r = rows.find(x => x.cn === cn); if (!r) rows.push(r = { cn, en: (catalog.find(c => c.cn === cn) || {}).en || '', unit: 'lesson', prices: {}, note: '' });
        if (r.prices[min || '45'] == null) { r.prices[min || '45'] = price; n++; }
      }
      draw(); pane.querySelector('[data-msg]').textContent = n ? '已导入本机保存过的 ' + n + ' 个单价（v5.5 存在这台电脑浏览器里的），确认后保存' : '这台电脑没有旧的单价记录';
    };
    pane.querySelector('[data-save]').onclick = e => S2.run(e.currentTarget, async () => {
      const r = await S2.saveSettings('prices', { items: rows.filter(x => x.cn) });
      cur.updatedAt = r.updatedAt; cur.updatedBy = r.updatedBy; rows.splice(0, rows.length, ...clone(r.value.items)); draw();
      pane.querySelector('[data-msg]').textContent = '已保存，所有同事立即生效'; S2.refresh();
    });
  };
  if (!rows.length && catalog.length) { for (const c of catalog) rows.push({ cn: c.cn, en: c.en, unit: 'lesson', prices: {}, note: '' }); }
  draw();
}
async function rulesPane(pane) {
  const cur = await S2.settings('planrules', true);
  const R = clone(cur.value);
  const templates = bridge.ready() ? bridge.templates('').map(t => t.title) : [];
  const csv = a => list(a).join('、');
  const parse = s => String(s || '').split(/[、,，;；\n]+/).map(x => x.trim()).filter(Boolean);
  const draw = () => {
    const st = R.stage;
    pane.innerHTML = `<p class="s2-muted">生成方案时由程序按这些规则切分阶段，AI 不改阶段边界（顾问可以在方案里再调整）。${cur.isDefault ? '当前是示例规则，请按实际修改后保存。' : '上次保存：' + esc(cur.updatedBy) + ' · ' + new Date(cur.updatedAt).toLocaleString('zh-CN')}</p>
    <div class="s2-card"><div class="s2-card-h"><b>阶段划分规则</b></div><div class="s2-grid4">
      <label class="s2-lab">磨合期与基础阶段（月）<input type="number" min="1" max="6" data-s="first" value="${st.first}"></label>
      <label class="s2-lab">时间短时最短（月）<input type="number" min="1" max="6" data-s="firstMin" value="${st.firstMin}"></label>
      <label class="s2-lab">之后每阶段最短（月）<input type="number" min="1" max="8" data-s="lenMin" value="${st.lenMin}"></label>
      <label class="s2-lab">之后每阶段最长（月）<input type="number" min="1" max="12" data-s="lenMax" value="${st.lenMax}"></label>
      <label class="s2-lab">线下集训期（月 – 月）<span class="s2-pair"><input type="number" min="1" max="12" data-s="summer0" value="${st.summer[0]}" aria-label="集训开始月"><input type="number" min="1" max="12" data-s="summer1" value="${st.summer[1]}" aria-label="集训结束月"></span></label>
      <label class="s2-lab">申请季（月 – 次年月）<span class="s2-pair"><input type="number" min="1" max="12" data-s="app0" value="${st.app[0]}" aria-label="申请季开始月"><input type="number" min="1" max="12" data-s="app1" value="${st.app[1]}" aria-label="申请季结束月"></span></label>
      <label class="s2-check" style="grid-column:span 2"><input type="checkbox" data-s="septToApp"${st.septToApp ? ' checked' : ''}>集训后到申请季之间的月份（如 9 月）并入申请季</label>
    </div></div>
    <div class="s2-card"><div class="s2-card-h"><b>选课规则</b><span class="s2-muted">· 课程名用「、」分隔，必须和课程库 / 价目表里的名字一致</span><span class="s2-grow"></span><button type="button" class="s2-btn small ghost" data-adddir>${I.plus}新增方向</button></div>
      <div class="s2-rule-h"><span>申请方向 / 识别关键词</span><span>必选</span><span>推荐（AI 按学生情况取舍）</span><span>不用</span><span>参考模版</span><span></span></div>
      ${R.dirs.map((d, i) => `<div class="s2-rule" data-i="${i}"><span><input data-d="name" value="${esc(d.name)}" aria-label="方向名称"><input data-d="keys" value="${esc(d.keys)}" placeholder="关键词，空格分隔" aria-label="识别关键词"></span>
        <textarea data-d="must" rows="2" aria-label="必选课">${esc(csv(d.must))}</textarea><textarea data-d="rec" rows="2" aria-label="推荐课">${esc(csv(d.rec))}</textarea><textarea data-d="no" rows="2" aria-label="不用的课">${esc(csv(d.no))}</textarea>
        <select data-d="template" aria-label="参考模版"><option value="">（不指定）</option>${[...new Set([d.template, ...templates].filter(Boolean))].map(t => `<option${t === d.template ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select>
        <button type="button" class="s2-icon" data-deldir aria-label="删除方向">${I.x}</button></div>`).join('')}
      <div class="s2-rule gen"><span><b>通用规则</b><input data-g="note" value="${esc(R.general.note || '')}" placeholder="写给 AI 的补充说明" aria-label="通用说明"></span>
        <textarea data-g="must" rows="2" aria-label="通用必选">${esc(csv(R.general.must))}</textarea><textarea data-g="rec" rows="2" aria-label="通用推荐">${esc(csv(R.general.rec))}</textarea><textarea data-g="no" rows="2" aria-label="通用不用">${esc(csv(R.general.no))}</textarea><span></span><span></span></div>
    </div>
    <div class="s2-card"><div class="s2-card-h"><b>AI 选课方式（默认）</b></div>
      <label class="s2-check"><input type="radio" name="s2rm" value="rules"${R.mode === 'rules' ? ' checked' : ''}>只按后台规则：只用必选和推荐课，AI 只定课时和写说明</label>
      <label class="s2-check"><input type="radio" name="s2rm" value="ai"${R.mode !== 'rules' ? ' checked' : ''}>规则 + AI 判断：必选不能删，AI 参考模版和既往方案，可从整个课程库补充；总费用由程序最后校验</label></div>
    <div class="s2-row"><button type="button" class="s2-btn" data-save>保存规则</button><button type="button" class="s2-btn ghost" data-def>恢复示例规则</button><span class="s2-muted" data-msg></span></div>`;
    pane.querySelectorAll('[data-s]').forEach(inp => inp.onchange = () => {
      const k = inp.dataset.s, v = inp.type === 'checkbox' ? inp.checked : +inp.value;
      if (k === 'summer0') st.summer[0] = v; else if (k === 'summer1') st.summer[1] = v; else if (k === 'app0') st.app[0] = v; else if (k === 'app1') st.app[1] = v; else st[k] = v;
    });
    pane.querySelectorAll('.s2-rule[data-i]').forEach(row => {
      const d = R.dirs[+row.dataset.i];
      row.querySelectorAll('[data-d]').forEach(inp => inp.onchange = () => { const k = inp.dataset.d; d[k] = ['must', 'rec', 'no'].includes(k) ? parse(inp.value) : inp.value.trim(); });
      row.querySelector('[data-deldir]').onclick = () => { R.dirs.splice(+row.dataset.i, 1); draw(); };
    });
    pane.querySelectorAll('[data-g]').forEach(inp => inp.onchange = () => { const k = inp.dataset.g; R.general[k] = k === 'note' ? inp.value.trim() : parse(inp.value); });
    pane.querySelectorAll('[name=s2rm]').forEach(r => r.onchange = () => { R.mode = r.value; });
    pane.querySelector('[data-adddir]').onclick = () => { R.dirs.push({ name: '新方向', keys: '', must: [], rec: [], no: [], template: '' }); draw(); };
    pane.querySelector('[data-def]').onclick = () => { Object.assign(R, clone(cur.defaults)); draw(); pane.querySelector('[data-msg]').textContent = '已恢复示例，保存后生效'; };
    pane.querySelector('[data-save]').onclick = e => S2.run(e.currentTarget, async () => {
      const r = await S2.saveSettings('planrules', R);
      Object.assign(cur, r); rulesCache = r.value; Object.assign(R, clone(r.value)); draw(); pane.querySelector('[data-msg]').textContent = '已保存，所有同事立即生效';
      if (S2.activeTab() === 'courses') S2.show('courses');
    });
  };
  draw();
}

})();
