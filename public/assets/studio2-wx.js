/* 公众号助手：按类型起草 · 改写选中卡片 · 事实核对 · 配图 · 结构规则与自有图库 */
(async () => {
await window.FQCloud?.ready;
if(window.FQCloud)await window.FQCloud.bridgeReady();
'use strict';
const S2 = window.FQS2;
if (!S2 || S2.kind !== 'wx') return;
const { esc, list, clone, I, bridge } = S2;
const ready = () => { if (!bridge.ready()) throw Error('文章还没加载好，请稍等'); };
const doc = () => bridge.read();
const key = () => 'wx-' + (doc().id || 'cur');
const st = () => S2.store.get(key(), {});
const save = v => S2.store.set(key(), { ...st(), ...v });
const blockText = b => [b.title, b.text, ...(b.items || []).map(x => typeof x === 'string' ? x : [x.t, x.d].filter(Boolean).join('：')), ...(b.rows || []).map(r => r.join(' | '))].filter(Boolean).join('\n');
const NAMES = { p: '段落', h: '小标题', lead: '导语', table: '表格', keys: '划重点', list: '分条列表', quote: '金句', note: '小注', img: '图片', pair: '双图', cta: '咨询卡片', div: '分隔线' };
let schoolList = null;
let reqConnected = false;
async function schools() {
  if (!schoolList) {
    const res = await S2.get('schools');
    schoolList = res.schools || [];
    reqConnected = !!res.connected && schoolList.length > 0;
  }
  return schoolList;
}
async function rules() { return S2.get('wx/types'); }

S2.tabs([
  { id: 'draft', label: '起草', width: 620, render: renderDraft },
  { id: 'rewrite', label: '改写', width: 600, render: renderRewrite },
  { id: 'check', label: '事实核对', width: 600, render: renderCheck },
  { id: 'images', label: '配图', width: 680, render: renderImages }
]);

/* ================= 起草 ================= */
function renderDraft(body, foot) {
  body.innerHTML = '<p class="s2-muted">读取中…</p>';
  Promise.all([rules(), schools().catch(() => [])]).then(([R, SL]) => drawDraft(body, foot, R, SL)).catch(e => S2.note(e.message, 'err'));
}
function drawDraft(body, foot, R, SL) {
  const s = st();
  const type = R.types.find(t => t.id === s.type) || R.types[0];
  const brief = Object.assign({ audience: '家长', words: type.words, focus: '', extra: '', title: '' }, s.brief || {});
  const mat = Object.assign({ schools: [], pasted: '', links: [], useDb: reqConnected }, s.mat || {});
  const ol = s.outline;
  body.innerHTML = `<div class="s2-lab">文章类型 · 每类有自己的结构和必有小节</div>
  <div class="s2-types">${R.types.map(t => `<button type="button" class="s2-type${t.id === type.id ? ' on' : ''}" data-type="${t.id}" aria-pressed="${t.id === type.id}">${esc(t.name)}</button>`).join('')}</div>
  <div class="s2-grid3">
    ${reqConnected ? `<div class="s2-lab">院校（来自外部院校库）<div class="s2-sch">${mat.schools.map(id => { const x = SL.find(y => y.id === id); return `<span class="s2-tag">${esc(x ? x.zh : id)}<button type="button" data-unsch="${esc(id)}" aria-label="移除">${I.x}</button></span>`; }).join('')}
      <select data-sch aria-label="添加院校"><option value="">＋ 添加</option>${SL.filter(x => !mat.schools.includes(x.id)).map(x => `<option value="${esc(x.id)}">${esc(x.zh)} ${esc(x.abbr || '')}</option>`).join('')}</select></div></div>`
    : `<div class="s2-lab">外部院校库<div class="s2-muted" style="margin-top:6px">未对接（请在下方粘贴资料或链接）</div></div>`}
    <label class="s2-lab">主要读者<select data-b="audience">${['家长', '学生', '家长和学生', '合作机构'].map(a => `<option${a === brief.audience ? ' selected' : ''}>${a}</option>`).join('')}</select></label>
    <label class="s2-lab">长度（字）<input type="number" min="300" max="6000" step="100" data-b="words" value="${brief.words}"></label>
  </div>
  <label class="s2-lab">这篇想讲的重点（一句话）<input data-b="focus" value="${esc(brief.focus)}" placeholder="例如：声乐方向的录音和面试准备，什么时候开始来得及"></label>
  ${type.need ? `<label class="s2-lab">补充：${esc(type.need)}<textarea rows="2" data-b="extra" placeholder="时间、地点、嘉宾、课程信息等，AI 只用这里写的事实">${esc(brief.extra)}</textarea></label>` : ''}
  <div class="s2-lab">可用素材 · AI 只用勾选的素材写事实</div>
  <div class="s2-mats">
    ${reqConnected ? `<label class="s2-mat"><input type="checkbox" data-m="useDb"${mat.useDb ? ' checked' : ''}${mat.schools.length ? '' : ' disabled'}>外部院校库${mat.schools.length ? ' · ' + mat.schools.length + ' 所院校' : '（先选院校）'}</label>` : ''}
    <details class="s2-mat"${mat.pasted || !reqConnected ? ' open' : ''}><summary>粘贴资料${mat.pasted ? ' · ' + mat.pasted.length + ' 字' : ''}</summary><textarea rows="4" data-m="pasted" maxlength="8000" placeholder="录取案例（请去掉姓名）、院校申请要求、活动资料、课程介绍……">${esc(mat.pasted)}</textarea></details>
    <details class="s2-mat"${mat.links.length ? ' open' : ''}><summary>链接${mat.links.length ? ' · ' + mat.links.length : ''}</summary><textarea rows="2" data-m="links" placeholder="每行一个网址，最多 3 个">${esc(mat.links.join('\n'))}</textarea></details>
  </div>
  <div class="s2-row"><button type="button" class="s2-btn" data-ol data-busy="正在设计大纲…">${I.spark}${ol ? '重做大纲' : '生成大纲'}</button><span class="s2-muted s2-grow">${esc(type.name)}：必有 ${type.requiredCount} 节 · 共 ${type.min}–${type.max} 节</span></div>
  <div data-outline></div>`;
  body.querySelectorAll('[data-type]').forEach(b => b.onclick = () => { if (st().outline && !confirm('换文章类型会清空当前大纲，继续吗？')) return; save({ type: b.dataset.type, outline: null, brief: { ...brief, words: (R.types.find(t => t.id === b.dataset.type) || type).words } }); S2.show('draft'); });
  body.querySelectorAll('[data-b]').forEach(el => el.onchange = () => { brief[el.dataset.b] = el.dataset.b === 'words' ? +el.value : el.value.trim(); save({ brief }); });
  const schSel = body.querySelector('[data-sch]');
  if (schSel) schSel.onchange = e => { if (!e.target.value) return; mat.schools.push(e.target.value); mat.schools = mat.schools.slice(0, 4); save({ mat }); S2.show('draft'); };
  body.querySelectorAll('[data-unsch]').forEach(b => b.onclick = () => { mat.schools = mat.schools.filter(x => x !== b.dataset.unsch); save({ mat }); S2.show('draft'); });
  body.querySelectorAll('[data-m]').forEach(el => el.onchange = () => { const k = el.dataset.m; mat[k] = k === 'useDb' ? el.checked : k === 'links' ? el.value.split(/\s+/).filter(x => /^https:\/\//.test(x)).slice(0, 3) : el.value; save({ mat }); });
  body.querySelector('[data-ol]').onclick = e => S2.run(e.currentTarget, () => makeOutline(type, brief, mat));
  drawOutline();
  foot.append(S2.askBar('调整大纲，比如：加一节奖学金；把第 4 节去掉', [], ins => { if (!st().outline) throw Error('请先生成大纲'); return makeOutline(type, brief, mat, ins); }));
  const act = S2.h(`<div class="s2-acts"><button type="button" class="s2-btn" data-next disabled>生成下一节</button><button type="button" class="s2-btn ghost" data-all disabled>剩余几节一起生成</button><button type="button" class="s2-btn ghost" data-undo>${I.undo}撤销</button><span class="s2-muted s2-grow">每节单独生成 · 插入后可撤销</span></div>`);
  foot.append(act);
  act.querySelector('[data-next]').onclick = e => S2.run(e.currentTarget, async () => { const i = nextIndex(); if (i < 0) return; await genSection(i); });
  act.querySelector('[data-all]').onclick = e => S2.run(e.currentTarget, async () => { let i; let guard = 0; while ((i = nextIndex()) >= 0 && guard++ < 12) await genSection(i); });
  act.querySelector('[data-undo]').onclick = () => S2.undo();
  updateDraftActs();
}
const live = ol => ol.sections.filter(x => x.status !== 'remove');
function nextIndex() { const ol = st().outline; if (!ol) return -1; return ol.sections.findIndex(x => x.status !== 'remove' && !x.done && !x.draft); }
function updateDraftActs() {
  const ol = st().outline, a = S2.foot.querySelector('[data-next]'), b = S2.foot.querySelector('[data-all]');
  if (!a) return;
  const left = ol ? ol.sections.filter(x => x.status !== 'remove' && !x.done && !x.draft).length : 0;
  a.disabled = !left; b.disabled = left < 2; b.textContent = left > 1 ? '剩余 ' + left + ' 节一起生成' : '剩余几节一起生成';
}
async function makeOutline(type, brief, mat, instruction) {
  ready();
  const cur = st().outline;
  const res = await S2.post('wx/outline', { type: type.id, brief, materials: mat, current: instruction && cur ? live(cur) : [], instruction: instruction || '' });
  const keep = cur ? new Map(cur.sections.filter(x => x.done || x.draft).map(x => [x.t, x])) : new Map();
  res.sections.forEach(x => { const old = keep.get(x.t); if (old) Object.assign(x, { done: old.done, draft: old.draft, lastId: old.lastId }); x.decided = x.status === 'keep'; });
  save({ outline: { title: res.title, sections: res.sections, type: res.type }, refs: res.refs });
  if (res.title && !doc().title) S2.toast('建议标题：' + res.title);
  drawOutline(); updateDraftActs();
}
function drawOutline() {
  const el = S2.body.querySelector('[data-outline]'); if (!el) return;
  const s = st(), ol = s.outline;
  if (!ol) { el.innerHTML = ''; return; }
  const refs = new Map(list(s.refs).map(r => [r.ref, r]));
  const n = live(ol).length;
  el.innerHTML = `<div class="s2-card">
    <div class="s2-card-h"><b>大纲 · ${n} 节</b>${ol.title ? `<span class="s2-muted s2-ell">建议标题：${esc(ol.title)}</span><button type="button" class="s2-link" data-usetitle>用作标题</button>` : ''}</div>
    ${ol.sections.map((x, i) => {
      const tag = x.req ? '<span class="s2-req">必有</span>' : '<span class="s2-opt">可选</span>';
      if (x.status === 'add' && !x.decided) return `<div class="s2-sec add" data-i="${i}"><span class="s2-sn">+</span><span><b>${esc(x.t)}</b> ${tag}<span class="s2-why-t">AI 建议新增：${esc(x.reason || '素材支持')}</span></span><span class="s2-sa"><button type="button" class="s2-btn small" data-yes>加上</button><button type="button" class="s2-btn small ghost" data-no>不要</button></span></div>`;
      if (x.status === 'remove' && !x.decided) return `<div class="s2-sec rm" data-i="${i}"><span class="s2-sn">−</span><span><s>${esc(x.t)}</s> ${tag}<span class="s2-why-t">AI 建议删掉：${esc(x.reason || '素材里没有')}</span></span><span class="s2-sa"><button type="button" class="s2-btn small warnb" data-yes>删掉</button><button type="button" class="s2-btn small ghost" data-no>保留</button></span></div>`;
      if (x.status === 'remove') return '';
      const no = live(ol).indexOf(x) + 1;
      const stt = x.done ? '<span class="s2-st ok">已插入</span>' : x.draft ? '<span class="s2-st me">待确认</span>' : '<span class="s2-st">待生成</span>';
      const draft = x.draft && !x.done ? `<div class="s2-draft">${x.draft.blocks.map(b => `<div class="s2-db"><span class="s2-dbt">${NAMES[b.type] || b.type}</span>${esc(blockText(b)).replace(/\n/g, '<br>')}${b.refs.map(r => `<span class="s2-ref" title="${esc((refs.get(r) || {}).label || '')}">${esc(r)}</span>`).join('')}</div>`).join('')}
        ${x.draft.unsupported.length ? `<p class="s2-warn">没有素材支持、已避免写成事实：${x.draft.unsupported.map(esc).join('；')}</p>` : ''}
        <div class="s2-row"><button type="button" class="s2-btn small" data-ins>插入为卡片</button><button type="button" class="s2-btn small ghost" data-redo data-busy="重写中…">重写这节</button><button type="button" class="s2-btn small ghost" data-drop>不要这稿</button></div></div>` : '';
      return `<div class="s2-sec${x.draft && !x.done ? ' open' : ''}" data-i="${i}"><span class="s2-sn">${no}</span><span><input class="s2-sec-t" value="${esc(x.t)}" aria-label="小节标题"> ${tag}${x.goal ? `<span class="s2-why-t">${esc(x.goal)}</span>` : ''}${draft}</span>
        <span class="s2-sa">${stt}${!x.done && !x.draft ? `<button type="button" class="s2-btn small ghost" data-gen data-busy="生成中…">生成</button>` : ''}<button type="button" class="s2-icon" data-up aria-label="上移">${I.up}</button>${x.req ? '' : `<button type="button" class="s2-icon" data-del aria-label="删除这节">${I.x}</button>`}</span></div>`;
    }).join('')}
    ${list(s.refs).length ? `<details class="s2-refs"><summary>素材编号 ${s.refs.length} 条</summary>${s.refs.map(r => `<div><span class="s2-ref">${esc(r.ref)}</span>${esc(r.kind)} · ${r.url ? `<a href="${esc(r.url)}" target="_blank" rel="noopener">${esc(r.label)}</a>` : esc(r.label)}</div>`).join('')}</details>` : ''}
  </div>`;
  const upd = fn => { const o = st().outline; fn(o); save({ outline: o }); drawOutline(); updateDraftActs(); };
  el.querySelectorAll('.s2-sec').forEach(row => {
    const i = +row.dataset.i, q = s2 => row.querySelector(s2);
    if (q('[data-yes]')) q('[data-yes]').onclick = () => upd(o => { o.sections[i].decided = true; });
    if (q('[data-no]')) q('[data-no]').onclick = () => upd(o => { const x = o.sections[i]; x.decided = true; x.status = x.status === 'add' ? 'remove' : 'keep'; });
    if (q('.s2-sec-t')) q('.s2-sec-t').onchange = e => upd(o => { o.sections[i].t = e.target.value.trim() || o.sections[i].t; });
    if (q('[data-up]')) q('[data-up]').onclick = () => upd(o => { if (i > 0) { const [x] = o.sections.splice(i, 1); o.sections.splice(i - 1, 0, x); } });
    if (q('[data-del]')) q('[data-del]').onclick = () => upd(o => { o.sections[i].status = 'remove'; o.sections[i].decided = true; });
    if (q('[data-gen]')) q('[data-gen]').onclick = e => S2.run(e.currentTarget, () => genSection(i));
    if (q('[data-redo]')) q('[data-redo]').onclick = e => S2.run(e.currentTarget, () => genSection(i));
    if (q('[data-drop]')) q('[data-drop]').onclick = () => upd(o => { o.sections[i].draft = null; });
    if (q('[data-ins]')) q('[data-ins]').onclick = () => insertSection(i);
  });
  const ut = el.querySelector('[data-usetitle]');
  if (ut) ut.onclick = () => { try { S2.withUndo('使用建议标题', () => bridge.apply([{ op: 'title', block: { text: ol.title } }])); } catch (e) { S2.note(e.message, 'err'); } };
}
async function genSection(i) {
  ready();
  const s = st(), ol = s.outline, x = ol.sections[i];
  const secs = live(ol), at = secs.indexOf(x);
  const prev = secs.slice(0, at).map(y => y.t + '：' + (y.draft ? y.draft.blocks.map(blockText).join(' ') : '')).join('\n').slice(-2400);
  const res = await S2.post('wx/section', { type: ol.type.id, brief: s.brief || {}, materials: s.mat || {}, outline: secs.map(y => ({ t: y.t, goal: y.goal, words: y.words })), index: at, previous: prev });
  const o = st().outline; o.sections[i].draft = { blocks: res.blocks, unsupported: res.unsupported };
  save({ outline: o, refs: res.refs }); drawOutline(); updateDraftActs();
}
function insertSection(i) {
  try {
    ready();
    const o = st().outline, x = o.sections[i], d = doc();
    const secs = live(o), at = secs.indexOf(x);
    // 插在上一节已插入内容之后；没有的话，放在文末咨询卡片之前
    let anchor = '', position = 'end';
    for (let k = at - 1; k >= 0; k--) { const id = secs[k].lastId; if (id && d.blocks.some(b => b.id === id)) { anchor = id; position = 'after'; break; } }
    if (!anchor) { const lastCta = [...d.blocks].reverse().find(b => b.type === 'cta'); if (lastCta) { anchor = lastCta.id; position = 'before'; } }
    const ops = [{ op: 'add', anchor, position, block: { type: 'h', text: x.t } }, ...x.draft.blocks.map(b => ({ op: 'add', anchor, position, block: b, refs: b.refs }))];
    let ids = [];
    S2.withUndo('插入「' + x.t + '」', () => { ids = bridge.apply(ops) || []; });
    x.done = true; x.lastId = ids[ids.length - 1] || ''; x.draft = null;
    save({ outline: o }); drawOutline(); updateDraftActs();
  } catch (e) { S2.note(e.message, 'err'); }
}

/* ================= 改写选中卡片 ================= */
const ACTIONS = [['polish', '润色'], ['shorten', '缩短'], ['expand', '扩写'], ['table', '改成表格'], ['list', '改成要点列表'], ['warm', '更亲切'], ['pro', '更专业'], ['en', '英文版']];
let rw = { id: '', versions: [], cur: 0 }, rwTimer;
function renderRewrite(body, foot) {
  clearInterval(rwTimer);
  const draw = () => {
    let d; try { d = doc(); } catch (_) { return; }
    const b = d.blocks.find(x => x.id === d.selected);
    if (!b || ['img', 'pair', 'div'].includes(b.type)) {
      rw = { id: '', versions: [], cur: 0 };
      body.innerHTML = `<p class="s2-empty">在左侧卡片列表或手机预览里点选一张文字卡片（段落、小标题、表格、列表等），AI 只会改选中的这一张。</p>`;
      foot.innerHTML = ''; return;
    }
    if (rw.id !== b.id) rw = { id: b.id, versions: [{ label: '原文', block: { type: b.type, text: b.text, title: b.title, items: b.items, rows: b.rows } }], cur: 0, action: 'polish' };
    const v = rw.versions[rw.cur], base = rw.versions[0];
    body.innerHTML = `<div class="s2-sel"><span class="s2-muted">正在改</span><b>${esc(NAMES[b.type] || b.type)}</b><span class="s2-muted s2-ell">${esc(blockText(b).slice(0, 40))}</span><span class="s2-muted">· ${blockText(b).length} 字</span></div>
    <div class="s2-types">${ACTIONS.map(([k, n]) => `<button type="button" class="s2-type small${rw.action === k ? ' on' : ''}" data-a="${k}">${n}</button>`).join('')}</div>
    <div class="s2-row"><button type="button" class="s2-btn" data-go data-busy="改写中…">${I.spark}按「${esc((ACTIONS.find(a => a[0] === rw.action) || ['', '润色'])[1])}」改写</button></div>
    ${rw.versions.length > 1 ? `<div class="s2-row s2-vers"><span class="s2-muted">版本</span>${rw.versions.map((x, i) => `<button type="button" class="s2-chip${i === rw.cur ? ' on' : ''}" data-v="${i}">${esc(x.label)}</button>`).join('')}</div>
      <div class="s2-row s2-muted"><span>修改对比</span><del>删掉的</del><ins>新加的</ins>${v.block.type !== base.block.type ? '<span>（卡片类型改为' + esc(NAMES[v.block.type] || v.block.type) + '）</span>' : ''}</div>
      <div class="s2-diff">${rw.cur ? S2.diff(blockText(base.block), blockText(v.block)).replace(/\n/g, '<br>') : esc(blockText(v.block)).replace(/\n/g, '<br>')}</div>
      ${rw.cur ? (v.factsOk ? '<p class="s2-good">没有改动任何事实、数字和院校名</p>' : `<p class="s2-warn">请核对：${v.added.length ? '新出现 ' + v.added.map(esc).join('、') : ''}${v.lost.length ? ' 丢失 ' + v.lost.map(esc).join('、') : ''}</p>`) : ''}
      ${v.note ? `<p class="s2-muted">${esc(v.note)}</p>` : ''}` : ''}`;
    body.querySelectorAll('[data-a]').forEach(x => x.onclick = () => { rw.action = x.dataset.a; draw(); });
    body.querySelectorAll('[data-v]').forEach(x => x.onclick = () => { rw.cur = +x.dataset.v; draw(); });
    body.querySelector('[data-go]').onclick = e => S2.run(e.currentTarget, () => rewrite(rw.action, ''));
    foot.innerHTML = '';
    foot.append(S2.askBar('或者直接说怎么改，比如：开头别用“很多家长会问”，直接给结论', [], ins => rewrite('', ins)));
    const act = S2.h(`<div class="s2-acts"><button type="button" class="s2-btn" data-rep${rw.cur ? '' : ' disabled'}>替换这张卡片</button><button type="button" class="s2-btn ghost" data-below${rw.cur ? '' : ' disabled'}>插到下方</button><button type="button" class="s2-btn ghost" data-undo>${I.undo}撤销</button><span class="s2-muted s2-grow">只动选中的卡片</span></div>`);
    foot.append(act);
    act.querySelector('[data-rep]').onclick = () => putBlock(b, rw.versions[rw.cur].block, true);
    act.querySelector('[data-below]').onclick = () => putBlock(b, rw.versions[rw.cur].block, false);
    act.querySelector('[data-undo]').onclick = () => S2.undo();
  };
  async function rewrite(action, instruction) {
    ready();
    const res = await S2.post('wx/rewrite', { block: rw.versions[0].block, action, instruction });
    rw.versions.push({ label: 'v' + rw.versions.length + ' ' + (action ? (ACTIONS.find(a => a[0] === action) || [])[1] : instruction.slice(0, 8)), block: res.block, factsOk: res.factsOk, added: res.added, lost: res.lost, note: res.note });
    rw.cur = rw.versions.length - 1; draw();
  }
  draw();
  let last = '';
  rwTimer = setInterval(() => { if (S2.activeTab() !== 'rewrite' || !S2.root.classList.contains('open')) return; let sel = ''; try { sel = doc().selected || ''; } catch (_) {} if (sel !== last) { last = sel; if (!S2.busy()) draw(); } }, 700);
}
function putBlock(old, block, replace) {
  try {
    ready();
    const same = block.type === old.type;
    const ops = replace ? (same ? [{ op: 'update', id: old.id, block }] : [{ op: 'add', anchor: old.id, position: 'after', block }, { op: 'delete', id: old.id }]) : [{ op: 'add', anchor: old.id, position: 'after', block }];
    S2.withUndo(replace ? '替换卡片' : '插入新卡片', () => bridge.apply(ops));
    rw = { id: '', versions: [], cur: 0 };
  } catch (e) { S2.note(e.message, 'err'); }
}

/* ================= 事实核对 ================= */
let chk = null;
function renderCheck(body, foot) {
  const draw = () => {
    if (!chk) { body.innerHTML = `<p class="s2-muted">找出全文的日期、要求、数字和院校名，对照外部院校库或联网核对。发布前建议跑一次。</p>`; return; }
    const f = chk.facts, n = k => f.filter(x => x.status === k).length;
    const dbHint = chk.schools.length
      ? '，对照外部院校库：' + chk.schools.map(s => esc(s.zh)).join('、')
      : chk.reqConnected === false
        ? '（当前未对接外部院校库，可点击下方「联网核对」或人工核对）'
        : '（文章里没有识别到外部院校库中的院校）';
    body.innerHTML = `<p class="s2-muted">全文找到 ${f.length} 处可核对的事实${dbHint}</p>
    <div class="s2-sum"><div class="ok"><b>${n('match')}</b>与院校库一致</div><div class="diff"><b>${n('diff')}</b>与院校库不一样</div><div class="none"><b>${n('none')}</b>待核对</div></div>
    ${f.map((x, i) => x.status === 'match' && !x.show ? '' : `<div class="s2-fact ${x.status}${x.done ? ' done' : ''}" data-i="${i}">
      <div class="s2-fact-h"><b>${{ match: '一致', diff: '不一样', none: '待核对' }[x.status]}</b><span class="s2-muted">${esc(x.kind)}</span><span class="s2-grow"></span>${x.done ? `<span class="s2-st ok">${esc(x.done)}</span>` : ''}</div>
      <div class="s2-fact-g"><div><span class="s2-muted">文章里写</span><p>${esc(x.quote)}</p></div>${x.status !== 'none' ? `<div><span class="s2-muted">院校库${x.refLabel ? ' · ' + esc(x.refLabel) : ''}</span><p><b>${esc(x.db)}</b></p>${x.url ? `<a href="${esc(x.url)}" target="_blank" rel="noopener">官网原文</a>` : ''}</div>` : `<div><span class="s2-muted">未匹配到院校库条目</span>${x.web ? `<p>${x.web.found ? '参考原文：“' + esc(x.web.quote) + '”<br><b>' + esc(x.web.value) + '</b> <a href="' + esc(x.web.url) + '" target="_blank" rel="noopener">打开</a>' : esc(x.web.message)}</p>` : ''}</div>`}</div>
      ${x.done ? '' : `<div class="s2-row">${x.status === 'diff' && x.fix && x.exact ? '<button type="button" class="s2-btn small" data-fix>改成院校库的说法</button><button type="button" class="s2-btn small ghost" data-keep>保留原文</button>' : ''}
        ${x.status === 'none' ? `<button type="button" class="s2-btn small ghost" data-web data-busy="联网核对中…">联网核对</button>${x.exact ? '<button type="button" class="s2-btn small ghost" data-soft>加“以官网通知为准”</button>' : ''}<button type="button" class="s2-btn small ghost" data-ok>我确认没问题</button>` : ''}
        <button type="button" class="s2-btn small ghost" data-jump>定位到原文</button></div>`}</div>`).join('')}
    ${n('match') ? '<button type="button" class="s2-link" data-showok>显示一致的条目</button>' : ''}`;
    body.querySelectorAll('.s2-fact').forEach(row => {
      const x = f[+row.dataset.i], q = s => row.querySelector(s);
      const mark = t => { x.done = t; draw(); };
      if (q('[data-fix]')) q('[data-fix]').onclick = () => { try { let ok = false; S2.withUndo('按院校库修改', () => { ok = bridge.replaceText(x.block, x.quote, x.fix); }); if (!ok) throw Error('原文已改动，请定位后手动修改'); mark('已改'); } catch (e) { S2.note(e.message, 'err'); } };
      if (q('[data-keep]')) q('[data-keep]').onclick = () => mark('保留');
      if (q('[data-ok]')) q('[data-ok]').onclick = () => mark('已确认');
      if (q('[data-soft]')) q('[data-soft]').onclick = () => { try { let ok = false; S2.withUndo('加注“以官网通知为准”', () => { ok = bridge.replaceText(x.block, x.quote, x.quote + '（具体以学校官网通知为准）'); }); if (!ok) throw Error('原文已改动'); mark('已加注'); } catch (e) { S2.note(e.message, 'err'); } };
      if (q('[data-jump]')) q('[data-jump]').onclick = () => bridge.jump(x.block);
      if (q('[data-web]')) q('[data-web]').onclick = e => S2.run(e.currentTarget, async () => {
        const text = (doc().blocks.find(b => b.id === x.block) || {}).text || '';
        const sc = chk.schools.find(s => text.includes(s.zh)) || chk.schools[0];
        const payload = sc ? { school: sc.id, quote: x.quote } : { quote: x.quote };
        x.web = await S2.post('wx/checkweb', payload); draw();
      });
    });
    const so = body.querySelector('[data-showok]'); if (so) so.onclick = () => { f.forEach(x => { if (x.status === 'match') x.show = true; }); draw(); };
  };
  draw();
  const act = S2.h(`<div class="s2-acts"><button type="button" class="s2-btn" data-go data-busy="核对中…">${I.spark}${chk ? '重新核对全文' : '核对全文'}</button><button type="button" class="s2-btn ghost" data-undo>${I.undo}撤销</button><span class="s2-muted s2-grow">只改你点了的那一条</span></div>`);
  foot.append(act);
  act.querySelector('[data-go]').onclick = e => S2.run(e.currentTarget, async () => {
    ready();
    const d = doc();
    const blocks = [{ id: '__title', type: 'title', text: d.title || '' }, ...d.blocks.filter(b => !['img', 'pair', 'div'].includes(b.type)).map(b => ({ id: b.id, type: b.type, text: blockText(b) }))].filter(b => b.text);
    chk = await S2.post('wx/check', { blocks });
    chk.facts.forEach(x => { if (x.block === '__title') x.exact = false; });
    draw(); act.querySelector('[data-go]').innerHTML = I.spark + '重新核对全文';
  });
  act.querySelector('[data-undo]').onclick = () => S2.undo();
}

/* ================= 配图 ================= */
let img = null;
function imageSections() {
  const d = doc(), out = [{ key: 'cover', title: d.title || '封面', text: d.blocks.slice(0, 3).map(blockText).join(' ').slice(0, 400), label: '封面' }];
  let cur = null;
  for (const b of d.blocks) {
    if (b.type === 'h') { cur = { key: b.id, title: b.text, text: '', label: b.text }; out.push(cur); }
    else if (cur && !['img', 'pair'].includes(b.type)) cur.text = (cur.text + ' ' + blockText(b)).slice(0, 500);
  }
  return out.slice(0, 10);
}
const USE = { ok: 'ok', cc: 'cc', warn: 'warn' };
function renderImages(body, foot) {
  const src = Object.assign({ lib: true, web: true, wiki: true, stock: true }, S2.store.get('img-src', {}));
  const draw = () => {
    body.innerHTML = `<div class="s2-row s2-wrap"><span class="s2-muted">图片来源（按顺序优先）</span>${[['lib', '自有图库'], ['web', '院校官网'], ['wiki', 'Wikimedia'], ['stock', '免费图库 Pexels']].map(([k, n]) => `<label class="s2-chipc${src[k] ? ' on' : ''}"><input type="checkbox" data-src="${k}"${src[k] ? ' checked' : ''}>${n}</label>`).join('')}<span class="s2-grow"></span><button type="button" class="s2-link" data-lib>管理自有图库</button></div>
    <p class="s2-muted">AI 按每节内容给出搜图关键词，程序去各来源搜图；每张图都标出来源和能不能直接用。${S2.status && !S2.status.stock ? '（Pexels 还没配置密钥，免费图库暂不可用）' : ''}</p>
    ${img ? img.sections.map((g, gi) => `<div class="s2-card s2-ig"><div class="s2-card-h"><b>${esc(g.label || g.title)}</b><span class="s2-muted s2-ell">关键词：${esc(g.en)}${g.zh ? ' · ' + esc(g.zh) : ''}</span></div>
      <div class="s2-imgs">${g.items.length ? g.items.map((x, i) => `<button type="button" class="s2-im${g.pick === i ? ' on' : ''}" data-g="${gi}" data-i="${i}" aria-pressed="${g.pick === i}"><img src="${esc(x.thumb)}" alt="${esc(x.title)}" loading="lazy" referrerpolicy="no-referrer"><span class="s2-lic ${USE[x.use]}">${esc(x.license)}</span></button>`).join('') : '<span class="s2-muted">没有找到合适的图片</span>'}</div></div>`).join('') : ''}
    ${img && img.sections.some(g => g.items.some(x => x.use === 'warn')) ? '<p class="s2-warn">官网图片默认不预选：版权属于学院，公众号可能被投诉删文。确实要用的话，插入时会自动加“图源：学院官网”；最稳妥的是事先邮件取得授权。</p>' : ''}`;
    body.querySelectorAll('[data-src]').forEach(c => c.onchange = () => { src[c.dataset.src] = c.checked; S2.store.set('img-src', src); draw(); });
    body.querySelectorAll('.s2-im').forEach(b => b.onclick = () => { const g = img.sections[+b.dataset.g], i = +b.dataset.i; g.pick = g.pick === i ? -1 : i; draw(); count(); });
    body.querySelector('[data-lib]').onclick = () => S2.openSettings('lib');
  };
  const count = () => { const b = foot.querySelector('[data-ins]'); if (!b) return; const n = img ? img.sections.filter(g => g.pick >= 0).length : 0; b.disabled = !n; b.textContent = n ? '插入选中的 ' + n + ' 张' : '插入选中的图片'; };
  draw();
  const act = S2.h(`<div class="s2-acts"><button type="button" class="s2-btn ghost" data-find data-busy="找图中…">${I.spark}为全文找图</button><button type="button" class="s2-btn" data-ins disabled data-busy="正在转存…">插入选中的图片</button><button type="button" class="s2-btn ghost" data-undo>${I.undo}撤销</button><span class="s2-muted s2-grow">图片先存进编辑器，复制到公众号时不会因外链失效</span></div>`);
  foot.append(act);
  act.querySelector('[data-find]').onclick = e => S2.run(e.currentTarget, async () => {
    ready();
    const secs = imageSections();
    const res = await S2.post('wx/images', { sections: secs, sources: src });
    res.sections.forEach(g => { g.label = (secs.find(s => s.key === g.key) || {}).label; g.pick = g.items.findIndex(x => x.use !== 'warn'); });
    img = res; draw(); count();
  });
  act.querySelector('[data-ins]').onclick = e => S2.run(e.currentTarget, async () => {
    ready();
    const chosen = img.sections.filter(g => g.pick >= 0).map(g => ({ g, x: g.items[g.pick] }));
    const files = [];
    for (const { g, x } of chosen) {
      const res = x.src === 'lib' ? await S2.raw('lib/file?id=' + encodeURIComponent(x.id)) : await S2.raw('img', { method: 'POST', body: JSON.stringify({ url: x.url, school: x.school || '' }) });
      const blob = await res.blob();
      files.push({ g, x, file: new File([blob], 'image.' + (blob.type.split('/')[1] || 'jpg'), { type: blob.type }) });
    }
    const refs = [];
    for (const f of files) refs.push({ ...f, ref: await bridge.image(f.file) });
    S2.withUndo('插入 ' + refs.length + ' 张图片', () => {
      const ops = [];
      for (const r of refs) {
        if (r.g.key === 'cover') bridge.setHero(r.ref);
        else ops.push({ op: 'add', anchor: r.g.key, position: 'after', image: r.ref, credit: r.x.credit || '', source: r.x.page || '' });
      }
      if (ops.length) bridge.apply(ops);
    });
    img.sections.forEach(g => { g.pick = -1; }); draw(); count();
  });
  act.querySelector('[data-undo]').onclick = () => S2.undo();
  count();
}

/* ================= 设置：文章结构规则 / 自有图库 ================= */
let setTab = 'rules';
S2.openSettings = async tab => {
  setTab = tab || setTab;
  const f = S2.dialog('公众号助手设置', `<nav class="s2-dtabs"><button type="button" data-t="rules">文章结构规则</button><button type="button" data-t="lib">自有图库</button></nav><div data-pane><p class="s2-muted">读取中…</p></div>`, true);
  f.querySelectorAll('[data-t]').forEach(b => { b.classList.toggle('on', b.dataset.t === setTab); b.onclick = () => S2.openSettings(b.dataset.t); });
  const pane = f.querySelector('[data-pane]');
  try { if (setTab === 'lib') await libPane(pane); else await wxRulesPane(pane); } catch (e) { pane.innerHTML = `<p class="s2-bad">${esc(e.message)}</p>`; }
};
async function wxRulesPane(pane) {
  const cur = await S2.settings('wxrules', true), R = clone(cur.value);
  let at = 0;
  const draw = () => {
    const t = R.types[at];
    pane.innerHTML = `<p class="s2-muted">每类文章的必有 / 可选小节。AI 只能增删“可选”小节，并要说明依据；必有小节一定保留。${cur.isDefault ? '当前是示例结构，可按你们的写法修改后保存。' : '上次保存：' + esc(cur.updatedBy)}</p>
    <div class="s2-types">${R.types.map((x, i) => `<button type="button" class="s2-type${i === at ? ' on' : ''}" data-at="${i}">${esc(x.name)}</button>`).join('')}<button type="button" class="s2-type" data-addt>${I.plus}新类型</button></div>
    <div class="s2-grid4"><label class="s2-lab">名称<input data-t="name" value="${esc(t.name)}"></label><label class="s2-lab">最少节数<input type="number" min="1" max="15" data-t="min" value="${t.min}"></label><label class="s2-lab">最多节数<input type="number" min="1" max="20" data-t="max" value="${t.max}"></label><label class="s2-lab">默认字数<input type="number" min="200" max="6000" step="100" data-t="words" value="${t.words}"></label></div>
    <label class="s2-lab">需要顾问提供的信息（提示语）<input data-t="need" value="${esc(t.need || '')}"></label>
    <div class="s2-card">${t.sections.map((x, i) => `<div class="s2-wsec" data-i="${i}"><input data-s="t" value="${esc(x.t)}" aria-label="小节标题"><label class="s2-check"><input type="checkbox" data-s="req"${x.req ? ' checked' : ''}>必有</label><input data-s="hint" value="${esc(x.hint || '')}" placeholder="写给 AI 的提示" aria-label="提示"><button type="button" class="s2-icon" data-up aria-label="上移">${I.up}</button><button type="button" class="s2-icon" data-del aria-label="删除">${I.x}</button></div>`).join('')}
      <button type="button" class="s2-btn small ghost" data-adds>${I.plus}新增小节</button></div>
    <div class="s2-row"><button type="button" class="s2-btn" data-save>保存结构规则</button>${R.types.length > 1 ? '<button type="button" class="s2-btn ghost" data-delt>删除这个类型</button>' : ''}<button type="button" class="s2-btn ghost" data-def>恢复示例</button><span class="s2-muted" data-msg></span></div>`;
    pane.querySelectorAll('[data-at]').forEach(b => b.onclick = () => { at = +b.dataset.at; draw(); });
    pane.querySelector('[data-addt]').onclick = () => { R.types.push({ id: 't' + Date.now().toString(36), name: '新类型', min: 3, max: 6, words: 1000, need: '', sections: [{ t: '开头', req: true, hint: '' }] }); at = R.types.length - 1; draw(); };
    pane.querySelectorAll('[data-t]').forEach(inp => inp.onchange = () => { const k = inp.dataset.t; t[k] = inp.type === 'number' ? +inp.value : inp.value.trim(); if (k === 'name') draw(); });
    pane.querySelectorAll('.s2-wsec').forEach(row => {
      const i = +row.dataset.i, x = t.sections[i];
      row.querySelectorAll('[data-s]').forEach(inp => inp.onchange = () => { x[inp.dataset.s] = inp.type === 'checkbox' ? inp.checked : inp.value.trim(); });
      row.querySelector('[data-up]').onclick = () => { if (i) { t.sections.splice(i - 1, 0, t.sections.splice(i, 1)[0]); draw(); } };
      row.querySelector('[data-del]').onclick = () => { t.sections.splice(i, 1); draw(); };
    });
    pane.querySelector('[data-adds]').onclick = () => { t.sections.push({ t: '新小节', req: false, hint: '' }); draw(); };
    const dt = pane.querySelector('[data-delt]'); if (dt) dt.onclick = () => { R.types.splice(at, 1); at = 0; draw(); };
    pane.querySelector('[data-def]').onclick = () => { R.types = clone(cur.defaults.types); at = 0; draw(); pane.querySelector('[data-msg]').textContent = '已恢复示例，保存后生效'; };
    pane.querySelector('[data-save]').onclick = e => S2.run(e.currentTarget, async () => { const r = await S2.saveSettings('wxrules', R); Object.assign(cur, r); R.types = clone(r.value.types); draw(); pane.querySelector('[data-msg]').textContent = '已保存，所有同事立即生效'; });
  };
  draw();
}
async function libPane(pane) {
  const load = async (q = '') => {
    const r = await S2.get('lib' + (q ? '?q=' + encodeURIComponent(q) : ''));
    pane.innerHTML = `<p class="s2-muted">上传活动、校区、学员演出等自有照片，配图时优先使用。请给每批照片写几个标签（例如：录音棚 声乐 学员），AI 会按标签匹配。${r.storage ? '' : '<b class="s2-bad">工具站还没绑定 R2 存储 MEDIA，不能上传。</b>'}</p>
    <div class="s2-up"><input type="file" accept="image/jpeg,image/png,image/webp" multiple data-f aria-label="选择图片"><input data-tags placeholder="标签，空格分隔" aria-label="标签"><button type="button" class="s2-btn small" data-upl data-busy="上传中…">上传</button></div>
    <div class="s2-row"><input class="s2-filter" placeholder="按标签筛选" value="${esc(q)}" aria-label="按标签筛选"><span class="s2-muted">${r.items.length} 张</span></div>
    <div class="s2-lib">${r.items.map(x => `<figure><img src="/api/studio2/lib/file?id=${esc(x.id)}" alt="${esc(x.title)}" loading="lazy"><figcaption><b>${esc(x.title)}</b><span>${esc(x.tags)}</span></figcaption><button type="button" class="s2-icon" data-del="${esc(x.id)}" aria-label="删除">${I.x}</button></figure>`).join('') || '<p class="s2-empty">图库还是空的。</p>'}</div>`;
    pane.querySelector('[data-upl]').onclick = e => { const btn = e.currentTarget; S2.run(btn, async () => {
      const files = pane.querySelector('[data-f]').files; if (!files.length) throw Error('请选择图片');
      const fd = new FormData(); [...files].slice(0, 10).forEach(f => fd.append('file', f)); fd.append('tags', pane.querySelector('[data-tags]').value.trim());
      await S2.raw('lib', { method: 'POST', body: fd }); await load(q);
    }); };
    pane.querySelector('.s2-filter').onchange = e => load(e.target.value.trim());
    pane.querySelectorAll('[data-del]').forEach(b => b.onclick = () => { if (!confirm('从图库删除这张图片？已插入文章的不受影响。')) return; S2.raw('lib?id=' + encodeURIComponent(b.dataset.del), { method: 'DELETE' }).then(() => load(q)).catch(e => S2.note(e.message, 'err')); });
  };
  await load();
}
})();
