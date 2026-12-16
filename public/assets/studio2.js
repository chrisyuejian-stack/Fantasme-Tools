/* 枫琴工具站 · AI 助手 v6（studio2）· 方案助手 / 公众号助手 */
(async () => {
await window.FQCloud?.ready;
if(window.FQCloud)await window.FQCloud.bridgeReady();
'use strict';
const bridge = window.FQStudioBridge;
if (!bridge || window.FQS2) return;
const S2 = window.FQS2 = { kind: bridge.kind, bridge };
const API = '/api/studio2/';
const esc = s => String(s ?? '').replace(/[&<>"']/g, x => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[x]));
const list = x => Array.isArray(x) ? x : [];
const clone = o => JSON.parse(JSON.stringify(o));
const money = n => n == null || !Number.isFinite(+n) ? '—' : '¥' + Math.round(+n).toLocaleString('en-US');
const ico = (d, fill) => `<svg viewBox="0 0 24 24" fill="${fill ? 'currentColor' : 'none'}" stroke="${fill ? 'none' : 'currentColor'}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
const I = {
  spark: ico('M12 2.5l1.9 5.6 5.6 1.9-5.6 1.9L12 17.5l-1.9-5.6L4.5 10l5.6-1.9zM19 15l.9 2.6 2.6.9-2.6.9L19 22l-.9-2.6-2.6-.9 2.6-.9z', true),
  close: ico('m6 6 12 12M18 6 6 18'), gear: ico('M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z'),
  send: ico('m4 12 16-8-6 16-2.5-6.5z', true), undo: ico('M9 14 4 9l5-5M4 9h11a5 5 0 0 1 0 10h-3'), up: ico('m6 15 6-6 6 6'), down: ico('m6 9 6 6 6-6'), x: ico('m7 7 10 10M17 7 7 17'), plus: ico('M12 5v14M5 12h14'), link: ico('M10 14a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1M14 10a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1')
};
Object.assign(S2, { esc, list, clone, money, I });

/* ---------- 网络 ---------- */
async function req(path, opt = {}) {
  const res = await fetch(API + path, { credentials: 'same-origin', ...opt, headers: { 'x-fq': '1', ...(opt.body && !(opt.body instanceof FormData) ? { 'content-type': 'application/json' } : {}), ...opt.headers } });
  if (!res.ok) { const e = await res.json().catch(() => ({})); const err = Error(e.message || '请求失败（' + res.status + '）'); err.status = res.status; throw err; }
  return res;
}
S2.get = async p => (await req(p)).json();
S2.post = async (p, data) => (await req(p, { method: 'POST', body: JSON.stringify({ ...data, model: S2.model }) })).json();
S2.put = async (p, data) => (await req(p, { method: 'PUT', body: JSON.stringify(data) })).json();
S2.raw = req;
const store = {
  get(k, d) { try { const v = window.FQCloud.storage.getItem('fq-s2-' + k); return v ? JSON.parse(v) : d; } catch (_) { return d; } },
  set(k, v) { try { window.FQCloud.storage.setItem('fq-s2-' + k, JSON.stringify(v)); } catch (_) {} }
};
S2.store = store;
const settingsCache = {};
S2.settings = async (k, fresh) => {
  if (!fresh && settingsCache[k]) return settingsCache[k];
  return settingsCache[k] = await S2.get('settings/' + k);
};
S2.saveSettings = async (k, value) => {
  const cur = settingsCache[k];
  const r = await S2.put('settings/' + k, { value, baseAt: cur && !cur.isDefault ? cur.updatedAt : undefined });
  settingsCache[k] = { ...cur, ...r, isDefault: false };
  return settingsCache[k];
};

/* ---------- 外壳 ---------- */
const wx = bridge.kind === 'wx';
const root = document.createElement('div');
root.className = 's2-root';
root.innerHTML = `<button class="s2-fab" type="button" aria-expanded="false">${I.spark}<span>AI 助手</span></button>
<section class="s2-panel" hidden aria-label="${wx ? '公众号助手' : '方案助手'}">
  <header class="s2-head">
    <div class="s2-mark">${I.spark}</div><b class="s2-title">${wx ? '公众号助手' : '方案助手'}</b>
    <nav class="s2-tabs" role="tablist"></nav>
    <div class="s2-model" role="group" aria-label="模型"><button type="button" data-model="flash">快速</button><button type="button" data-model="pro">深度</button></div>
    <button class="s2-icon" type="button" data-settings title="设置" aria-label="设置">${I.gear}</button>
    <button class="s2-icon" type="button" data-close title="收起" aria-label="收起">${I.close}</button>
  </header>
  <div class="s2-note" data-note hidden></div>
  <div class="s2-body" aria-live="polite"></div>
  <footer class="s2-foot"></footer>
</section>
<div class="s2-toast" hidden role="status"></div>
<dialog class="s2-dlg"><form method="dialog" class="s2-dlg-in"></form></dialog>`;
document.body.append(root);
const $ = s => root.querySelector(s);
const panel = $('.s2-panel'), body = $('.s2-body'), foot = $('.s2-foot'), tabsEl = $('.s2-tabs'), dlg = $('.s2-dlg');
S2.root = root; S2.body = body; S2.foot = foot; S2.dlg = dlg; S2.dlgIn = $('.s2-dlg-in');
const topBtn = document.createElement('button');
topBtn.type = 'button'; topBtn.className = 'btn s2-top'; topBtn.innerHTML = I.spark + 'AI 助手';
document.querySelector('.top .acts')?.prepend(topBtn);

S2.model = store.get('model', 'flash') === 'pro' ? 'pro' : 'flash';
function setModel(m) { S2.model = m; store.set('model', m); root.querySelectorAll('[data-model]').forEach(b => { b.classList.toggle('on', b.dataset.model === m); b.setAttribute('aria-pressed', String(b.dataset.model === m)); }); }
setModel(S2.model);
root.querySelectorAll('[data-model]').forEach(b => b.onclick = () => setModel(b.dataset.model));

let toastT;
S2.toast = (msg, action) => {
  const t = $('.s2-toast');
  t.innerHTML = `<span>${esc(msg)}</span>${action ? `<button type="button">${esc(action.label)}</button>` : ''}`;
  t.hidden = false; clearTimeout(toastT);
  if (action) t.querySelector('button').onclick = () => { t.hidden = true; action.run(); };
  toastT = setTimeout(() => { t.hidden = true; }, action ? 12000 : 3800);
};
S2.note = (msg, kind = 'warn') => { const n = $('[data-note]'); n.hidden = !msg; n.className = 's2-note ' + kind; n.textContent = msg || ''; };

/* 撤销：每次采用前存一份快照 */
const undoStack = [];
S2.withUndo = (label, fn) => {
  const snap = bridge.snapshot();
  fn();
  undoStack.push({ label, snap });
  if (undoStack.length > 10) undoStack.shift();
  S2.toast('已' + label, { label: '撤销', run: () => S2.undo() });
};
S2.undo = () => { const u = undoStack.pop(); if (!u) return S2.toast('没有可撤销的操作'); bridge.restore(u.snap); S2.toast('已撤销：' + u.label); S2.refresh(); };

let tabs = [], active = '', busy = false;
S2.tabs = def => { tabs = def; };
S2.busy = () => busy;
S2.run = async (btn, fn) => {
  if (busy) return;
  busy = true; S2.note('');
  const old = btn && btn.innerHTML;
  if (btn) { btn.disabled = true; btn.innerHTML = '<span class="s2-spin"></span>' + esc(btn.dataset.busy || '处理中…'); }
  try { await fn(); } catch (e) { S2.note(e.message || '出错了，请重试', 'err'); }
  finally { busy = false; if (btn && btn.isConnected) { btn.disabled = false; btn.innerHTML = old; } }
};
function renderTabs() {
  tabsEl.innerHTML = tabs.map(t => `<button type="button" role="tab" data-tab="${t.id}" aria-selected="${t.id === active}" class="${t.id === active ? 'on' : ''}">${esc(t.label)}</button>`).join('');
  tabsEl.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => S2.show(b.dataset.tab));
}
S2.show = id => {
  active = id; store.set(bridge.kind + '-tab', id); renderTabs(); S2.note('');
  const t = tabs.find(x => x.id === id) || tabs[0];
  panel.dataset.tab = t.id; panel.style.setProperty('--s2-w', (t.width || 560) + 'px');
  body.innerHTML = ''; foot.innerHTML = '';
  t.render(body, foot);
};
S2.refresh = () => { const t = tabs.find(x => x.id === active); if (t && t.refresh) t.refresh(); };
S2.activeTab = () => active;
function open(v) {
  panel.hidden = !v; $('.s2-fab').setAttribute('aria-expanded', String(v)); root.classList.toggle('open', v);
  if (v && !active) S2.show(store.get(bridge.kind + '-tab', tabs[0].id));
  if (v) status();
}
$('.s2-fab').onclick = () => open(panel.hidden);
topBtn.onclick = () => open(panel.hidden);
$('[data-close]').onclick = () => open(false);
$('[data-settings]').onclick = () => S2.openSettings && S2.openSettings();
let statusDone = false;
async function status() {
  if (statusDone) return;
  try {
    const s = await S2.get('status'); statusDone = true; S2.status = s;
    if (!s.enabled) S2.note('AI 还没启用：请在 Cloudflare 项目里添加 DEEPSEEK_API_KEY。价目表、规则和图库仍可使用。');
  } catch (e) { S2.note(e.status === 403 ? e.message : '无法连接助手：' + e.message, 'err'); }
}

/* 对话框 */
S2.dialog = (title, html, wide) => {
  S2.dlgIn.innerHTML = `<header class="s2-dlg-h"><b>${esc(title)}</b><button class="s2-icon" value="close" aria-label="关闭">${I.close}</button></header><div class="s2-dlg-b">${html}</div>`;
  dlg.classList.toggle('wide', !!wide);
  if (!dlg.open) dlg.showModal();
  return S2.dlgIn;
};
S2.closeDialog = () => dlg.open && dlg.close();

/* 输入条：每个窗口底部都能用一句话调整 */
S2.askBar = (placeholder, chips, onSend) => {
  const w = document.createElement('div'); w.className = 's2-ask';
  w.innerHTML = `${chips && chips.length ? `<div class="s2-chips">${chips.map(c => `<button type="button" class="s2-chip">${esc(c)}</button>`).join('')}</div>` : ''}
  <form class="s2-askf"><label class="s2-sr" for="s2ask-${placeholder.length}">用一句话调整本页</label><input id="s2ask-${placeholder.length}" maxlength="500" placeholder="${esc(placeholder)}" autocomplete="off"><button type="submit" class="s2-btn soft" data-busy="调整中…">${I.send}发送</button></form>`;
  const input = w.querySelector('input'), btn = w.querySelector('button[type=submit]');
  w.querySelectorAll('.s2-chip').forEach(c => c.onclick = () => { input.value = c.textContent; input.focus(); });
  w.querySelector('form').onsubmit = e => { e.preventDefault(); const v = input.value.trim(); if (!v) return input.focus(); S2.run(btn, async () => { await onSend(v); input.value = ''; }); };
  return w;
};
S2.h = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };

/* 简单字词级对比：中文按字，英文按词 */
S2.diff = (a, b) => {
  const tok = s => String(s).match(/[A-Za-z0-9]+|\s+|./gsu) || [];
  const x = tok(a).slice(0, 1600), y = tok(b).slice(0, 1600), n = x.length, m = y.length;
  const dp = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) dp[i][j] = x[i] === y[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  const out = []; let i = 0, j = 0;
  const push = (t, s) => { const l = out[out.length - 1]; if (l && l.t === t) l.s += s; else out.push({ t, s }); };
  while (i < n && j < m) { if (x[i] === y[j]) { push('=', x[i]); i++; j++; } else if (dp[i + 1][j] >= dp[i][j + 1]) push('-', x[i++]); else push('+', y[j++]); }
  while (i < n) push('-', x[i++]); while (j < m) push('+', y[j++]);
  return out.map(p => p.t === '=' ? esc(p.s) : `<${p.t === '-' ? 'del' : 'ins'}>${esc(p.s)}</${p.t === '-' ? 'del' : 'ins'}>`).join('');
};

root.addEventListener('keydown', e => { if (e.key === 'Escape' && !panel.hidden && !dlg.open) open(false); });
/* 助手里的点击、键盘、粘贴不传给编辑器页面，避免触发页面自己的快捷键和按钮 */
for (const ev of ['click', 'keydown', 'keyup', 'keypress', 'input', 'change', 'paste', 'copy', 'cut', 'drop', 'dragover']) root.addEventListener(ev, e => e.stopPropagation());
S2.dlgIn.addEventListener('submit', e => { if (!e.submitter || e.submitter.value !== 'close') e.preventDefault(); });
S2.open = open;
})();
