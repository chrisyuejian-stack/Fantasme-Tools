/* 官网后台扩展 · site-2.1：线索（AI 分拣 + 通知状态）、线索通知设置、校区管理、联系二维码。
 * 只调用 /api/admin/fq-* 与原有 /api/admin/leads、/api/admin/upload；不修改原后台脚本。 */
(function () {
  'use strict';
  const main = document.querySelector('#app main'); if (!main) return;
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const toast = t => { const d = document.createElement('div'); d.className = 'toast'; d.textContent = t; document.body.appendChild(d); setTimeout(() => d.remove(), 2600); };
  async function api(path, method, body) {
    const r = await fetch('/api/admin/' + path, { method: method || 'GET', credentials: 'same-origin', cache: 'no-store', headers: { 'Content-Type': 'application/json', 'X-FQ-Admin': '1' }, body: body ? JSON.stringify(body) : undefined });
    const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || '请求失败 ' + r.status); return j;
  }
  const bj = t => { if (!t) return ''; const d = new Date(String(t).replace(' ', 'T') + (String(t).includes('Z') || String(t).includes('+') ? '' : 'Z')); return isNaN(d) ? t : d.toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai', hour12: false }).slice(0, 16); };
  const copy = (text, btn) => { (navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject()).then(() => { const o = btn.textContent; btn.textContent = '已复制'; setTimeout(() => { btn.textContent = o; }, 1300); }, () => toast('复制失败，请手动选择')); };
  const style = document.createElement('style');
  style.textContent = `
  .fql-bar{display:flex;flex-wrap:wrap;gap:8px;align-items:center}.fql-bar select,.fql-bar input{width:auto;padding:8px 11px;font-size:14px}.fql-bar input{min-width:180px}
  .fql-list{display:flex;flex-direction:column;gap:10px}.fql-item{border:1px solid #EEE7F2;border-radius:16px;padding:14px 16px;display:grid;grid-template-columns:44px minmax(0,1fr) auto;gap:12px;align-items:start}
  .fql-item.new{border-color:#E7C9E0;background:#FFFBFE}
  .fql-g{width:40px;height:40px;border-radius:12px;display:grid;place-items:center;font-weight:700;font-size:17px;background:#EFE8F3;color:#7A3FC0}.fql-g.A{background:#FDE7E6;color:#C02A24}.fql-g.B{background:#FFF1DE;color:#A35208}.fql-g.C{background:#EFEDF2;color:#8E8798}.fql-g.p{font-size:12px;color:#8E8798}
  .fql-main{display:flex;flex-direction:column;gap:4px;min-width:0}.fql-h{display:flex;flex-wrap:wrap;gap:6px 10px;align-items:baseline}.fql-h b{font-size:16px}.fql-h .note{font-size:12.5px}
  .fql-sum{font-size:14px;line-height:1.6}.fql-sum em{font-style:normal;color:#7A3FC0;font-weight:600;margin-right:6px}
  .fql-meta{font-size:12.5px;color:#6E6482;line-height:1.6}.fql-side{display:flex;flex-direction:column;align-items:flex-end;gap:8px}
  .fql-side select{width:auto;padding:6px 10px;font-size:13px}.fql-ch{display:flex;gap:6px;font-size:12px}.fql-ch span{padding:2px 8px;border-radius:999px;background:#EAF5EE;color:#2F7D4F}.fql-ch span.bad{background:#FBEAEC;color:#A52F38}.fql-ch span.muted{background:#F0EDF3;color:#8E8798}
  .fql-more{grid-column:2/-1;border-top:1px dashed #E4DCE8;padding-top:10px;display:flex;flex-direction:column;gap:8px;font-size:14px;line-height:1.7}
  .fql-more .draft{background:#F7F3FA;border-radius:12px;padding:10px 12px;white-space:pre-wrap}.fql-acts{display:flex;flex-wrap:wrap;gap:8px}.btn.small{padding:6px 14px;font-size:13px}
  .fqn-row{display:grid;grid-template-columns:150px minmax(0,1fr) auto auto;gap:8px;align-items:center}.fqn-row.mail{grid-template-columns:minmax(0,1fr) auto auto}
  .fqn-env{display:flex;flex-wrap:wrap;gap:8px}.fqn-env span{font-size:13px;padding:5px 12px;border-radius:999px;background:#EAF5EE;color:#2F7D4F}.fqn-env span.bad{background:#FFF1DE;color:#A35208}
  .fqc-card{border:1px solid #EEE7F2;border-radius:18px;padding:18px;display:flex;flex-direction:column;gap:12px}.fqc-card h3{margin:0;font-size:18px;font-weight:500;display:flex;gap:10px;align-items:center}
  .fqc-g2{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px}
  .fqc-ph{display:flex;flex-wrap:wrap;gap:10px}.fqc-ph figure{margin:0;width:150px;display:flex;flex-direction:column;gap:6px}.fqc-ph img{width:150px;height:100px;object-fit:cover;border-radius:10px;background:#F0EBF4}
  .fqc-ph input{font-size:12.5px;padding:6px 8px}.fqc-ph .x{font-size:12px;color:#A52F38;background:none;border:0;cursor:pointer;align-self:flex-start;padding:0}
  .fqc-up{width:150px;height:100px;border:1.5px dashed #CDBFDA;border-radius:10px;display:grid;place-items:center;color:#7A3FC0;font-size:13px;cursor:pointer;background:#FBF8FD}
  .fqs-st{font-size:13px;color:#6E6482}
  @media(max-width:760px){.fql-item{grid-template-columns:36px minmax(0,1fr)}.fql-side{grid-column:2;align-items:flex-start}.fqn-row{grid-template-columns:1fr}}`;
  document.head.appendChild(style);

  /* ================= 线索 ================= */
  const oldLeads = $('#leads');
  const leads = document.createElement('section'); leads.className = 'card'; leads.id = 'leads';
  leads.innerHTML = `<div class="inline" style="justify-content:space-between;align-items:flex-start"><div><h2>咨询线索</h2><p class="sub">官网所有表单提交的信息（北京时间）。提交后系统自动做 AI 分级与摘要，并推送到下方设置的企业微信群和邮箱。AI 内容只在后台和内部通知里显示。</p></div>
    <a class="btn small" href="/api/admin/leads.csv">导出 Excel（CSV）</a></div>
    <div class="fql-bar"><select id="fqlStatus" aria-label="状态"><option value="">全部状态</option><option value="new">新线索</option><option value="contacted">已联系</option><option value="done">已转化</option><option value="invalid">无效</option></select>
    <select id="fqlGrade" aria-label="AI 分级"><option value="">全部分级</option><option value="A">A 优先</option><option value="B">B 普通</option><option value="C">C 信息少</option></select>
    <select id="fqlCampus" aria-label="意向校区"><option value="">全部校区</option></select>
    <input id="fqlQ" type="text" placeholder="搜索姓名、联系方式、留言"><button class="btn small" id="fqlReload" type="button">刷新</button><span class="fqs-st" id="fqlCount"></span></div>
    <div class="fql-list" id="fqlList"><p class="note">加载中…</p></div>
    <div hidden><select id="leadFilter"><option value=""></option></select><table><tbody id="leadRows"></tbody></table></div>`;
  if (oldLeads) oldLeads.replaceWith(leads); else main.appendChild(leads);
  const ST = { new: '新线索', contacted: '已联系', done: '已转化', invalid: '无效' };
  let items = [], campuses = [], open = new Set();
  const campusName = id => (campuses.find(c => c.id === id) || {}).short || id || '';
  function chHTML(r) {
    if (!r.notify) return r.ai_status === 'pending' ? '<span class="muted">处理中</span>' : '';
    return r.notify.map(x => x.ch === 'skip' ? '<span class="muted" title="' + esc(x.error) + '">未推送</span>' : `<span class="${x.ok ? '' : 'bad'}" title="${esc(x.to + (x.error ? '：' + x.error : ''))}">${x.ch === 'wecom' ? '企业微信' : '邮件'}${x.ok ? ' ✓' : ' ✗'}</span>`).join('') || '<span class="muted" title="没有设置接收渠道">未设置通知</span>';
  }
  function itemHTML(r) {
    const ai = r.ai, g = ai ? ai.grade : (r.ai_status === 'pending' ? 'p' : '');
    const src = [r.source, r.utm ? Object.values(r.utm).join(' / ') : '', r.referrer ? '来自 ' + r.referrer.replace(/^https?:\/\//, '').split('/')[0] : ''].filter(Boolean).join(' · ');
    const more = open.has(r.id) ? `<div class="fql-more">
      ${r.note ? `<div><b>留言 / 咨询</b><br>${esc(r.note).replace(/\n/g, '<br>')}</div>` : ''}
      ${ai ? `<div><b>建议下一步</b>：${esc(ai.next)}</div>${ai.questions && ai.questions.length ? `<div><b>首次沟通可以问</b>：${ai.questions.map(esc).join('　')}</div>` : ''}${ai.wechat ? `<div><b>首条微信草稿</b>（请修改后再发）<div class="draft">${esc(ai.wechat)}</div></div>` : ''}` : `<div class="note">AI 状态：${esc({ off: '未启用（在“线索通知”里打开）', limit: '今日 AI 次数已用完', pending: '处理中' }[r.ai_status] || r.ai_status || '未分析')}</div>`}
      <div class="note">页面：${esc(r.page || '')}${r.landing ? ' · 首次进入：' + esc(r.landing) : ''}${r.dup_of ? ` · <b>重复提交</b>（之前的线索 #${r.dup_of}）` : ''} · 编号 #${r.id}</div>
      <div class="fql-acts">${ai && ai.wechat ? `<button class="btn small" type="button" data-copy-draft="${r.id}">复制微信草稿</button>` : ''}<button class="btn small" type="button" data-copy-contact="${r.id}">复制联系方式</button><button class="btn small" type="button" data-ai="${r.id}">重新 AI 分析</button><button class="btn small" type="button" data-notify="${r.id}">重新发送通知</button></div></div>` : '';
    return `<div class="fql-item ${r.status === 'new' ? 'new' : ''}" data-id="${r.id}">
      <div class="fql-g ${g}" title="${g === 'p' ? '分析中' : 'AI 分级'}">${g === 'p' ? '…' : esc(g || '–')}</div>
      <div class="fql-main"><div class="fql-h"><b>${esc(r.name)}</b>${r.org ? `<span class="note">${esc(r.org)}</span>` : ''}<span>${esc(r.contact)}</span><span class="note">${esc(bj(r.created_at))}</span>${r.dup_of ? '<span class="tag">重复</span>' : ''}</div>
        <div class="fql-meta">${esc([r.stage, r.direction, r.campus ? '意向 ' + campusName(r.campus) : ''].filter(Boolean).join(' · '))}</div>
        ${ai ? `<div class="fql-sum"><em>${esc(ai.label)}</em>${esc(ai.summary)}</div>` : r.note ? `<div class="fql-sum">${esc(r.note.slice(0, 80))}</div>` : ''}
        <div class="fql-meta">来源：${esc(src || '—')}</div></div>
      <div class="fql-side"><select data-status="${r.id}" aria-label="状态">${Object.keys(ST).map(k => `<option value="${k}"${r.status === k ? ' selected' : ''}>${ST[k]}</option>`).join('')}</select>
        <div class="fql-ch">${chHTML(r)}</div><button class="btn small" type="button" data-open="${r.id}">${open.has(r.id) ? '收起' : '详情'}</button></div>${more}</div>`;
  }
  function render() { $('#fqlList').innerHTML = items.length ? items.map(itemHTML).join('') : '<p class="note">暂无线索</p>'; $('#fqlCount').textContent = items.length + ' 条'; }
  let timer = null;
  async function loadLeads() {
    const q = new URLSearchParams({ status: $('#fqlStatus').value, grade: $('#fqlGrade').value, campus: $('#fqlCampus').value, q: $('#fqlQ').value.trim() });
    try { items = (await api('fq-leads?' + q)).items || []; render(); }
    catch (e) { $('#fqlList').innerHTML = '<p class="note">' + esc(e.message) + '</p>'; }
    clearTimeout(timer); if (items.some(r => r.ai_status === 'pending')) timer = setTimeout(loadLeads, 6000);
  }
  ['#fqlStatus', '#fqlGrade', '#fqlCampus'].forEach(s => $(s).addEventListener('change', loadLeads));
  $('#fqlQ').addEventListener('keydown', e => { if (e.key === 'Enter') loadLeads(); });
  $('#fqlReload').addEventListener('click', loadLeads);
  $('#fqlList').addEventListener('change', async e => {
    const s = e.target.closest('[data-status]'); if (!s) return;
    try { await api('leads', 'PATCH', { id: Number(s.dataset.status), status: s.value }); const r = items.find(x => x.id == s.dataset.status); if (r) r.status = s.value; toast('状态已更新'); render(); } catch (er) { toast(er.message); }
  });
  $('#fqlList').addEventListener('click', async e => {
    const b = e.target.closest('button'); if (!b) return;
    const id = Number(b.dataset.open || b.dataset.ai || b.dataset.notify || b.dataset.copyDraft || b.dataset.copyContact); const r = items.find(x => x.id === id);
    if (b.dataset.open) { open.has(id) ? open.delete(id) : open.add(id); return render(); }
    if (b.dataset.copyDraft && r?.ai) return copy(r.ai.wechat, b);
    if (b.dataset.copyContact && r) return copy(r.contact, b);
    if (b.dataset.ai || b.dataset.notify) {
      b.disabled = true; b.textContent = b.dataset.ai ? '分析中…' : '发送中…';
      try {
        const j = await api('fq-lead', 'POST', { id, action: b.dataset.ai ? 'ai' : 'notify' });
        if (b.dataset.notify) { const bad = (j.notify || []).filter(x => !x.ok); toast(!(j.notify || []).length ? '没有可用的通知渠道' : bad.length ? '部分失败：' + bad.map(x => x.error).join('；') : '已重新发送'); }
        else toast(j.ai ? 'AI 分析完成' : 'AI 未启用或未配置');
        await loadLeads();
      } catch (er) { toast(er.message); b.disabled = false; }
    }
  });

  /* ================= 线索通知设置 ================= */
  const nt = document.createElement('section'); nt.className = 'card'; nt.id = 'fq-notify';
  nt.innerHTML = `<div><h2>线索通知</h2><p class="sub">有人提交表单后，系统会把线索（含 AI 分级与摘要）推送到这里设置的企业微信群和邮箱。保存后立即生效，不需要点右上角“发布”。</p></div>
    <div class="fqn-env" id="fqnEnv"></div>
    <div><h3 style="margin:0 0 8px;font-size:16px;font-weight:500">企业微信群机器人</h3><p class="note">在企业微信群里：右上角 ··· → 添加群机器人 → 新创建一个机器人 → 复制 Webhook 地址粘贴到这里。最多 5 个群。</p><div id="fqnWecom" style="display:flex;flex-direction:column;gap:8px;margin-top:8px"></div><button class="btn small" type="button" id="fqnAddW" style="margin-top:8px">＋ 添加群</button></div>
    <div><h3 style="margin:0 0 8px;font-size:16px;font-weight:500">接收邮箱</h3><p class="note">最多 10 个。通过 Cloudflare 邮件服务发送：收件邮箱需要先在 Cloudflare 里验证，或者完成发件域名接入。</p><div id="fqnMail" style="display:flex;flex-direction:column;gap:8px;margin-top:8px"></div><button class="btn small" type="button" id="fqnAddM" style="margin-top:8px">＋ 添加邮箱</button>
    <div class="fqc-g2" style="margin-top:12px"><label class="field">发件地址（需是已接入 Cloudflare 邮件服务的域名）<input type="text" id="fqnFrom" placeholder="例如 notify@fantasmearts.com"></label><label class="field">发件人名称<input type="text" id="fqnFromName" placeholder="枫琴官网"></label></div></div>
    <div class="blocks" style="display:flex;flex-direction:column">
      <label class="switch"><span>AI 自动分级、摘要并起草首条微信（使用申请系统同一个 DeepSeek Key）</span><input type="checkbox" id="fqnAi"><span class="tr"></span></label>
      <label class="switch"><span>通知里显示完整联系方式（关闭后中间几位用 * 代替）</span><input type="checkbox" id="fqnFull"><span class="tr"></span></label>
      <label class="switch"><span>同一联系方式重复提交时也推送</span><input type="checkbox" id="fqnDup"><span class="tr"></span></label></div>
    <div class="inline"><button class="btn primary" type="button" id="fqnSave">保存通知设置</button><button class="btn" type="button" id="fqnTest">发送测试消息</button><span class="fqs-st" id="fqnSt"></span></div>`;
  leads.after(nt);
  let ns = null, nbase = null;
  const wRow = w => `<div class="fqn-row"><input type="text" data-w="name" value="${esc(w.name || '')}" placeholder="群名称，如“顾问群”"><input type="text" data-w="url" value="${esc(w.url || '')}" placeholder="https://qyapi.weixin.qq.com/cgi-bin/webhook/send?key=…"><label class="switch"><input type="checkbox" data-w="on" ${w.on !== false ? 'checked' : ''}><span class="tr"></span></label><button class="btn small" type="button" data-del>删除</button></div>`;
  const mRow = m => `<div class="fqn-row mail"><input type="text" data-m="addr" value="${esc(m.addr || '')}" placeholder="name@example.com"><label class="switch"><input type="checkbox" data-m="on" ${m.on !== false ? 'checked' : ''}><span class="tr"></span></label><button class="btn small" type="button" data-del>删除</button></div>`;
  function nFill() { $('#fqnWecom').innerHTML = (ns.wecom || []).map(wRow).join(''); $('#fqnMail').innerHTML = (ns.emails || []).map(mRow).join(''); $('#fqnFrom').value = ns.from || ''; $('#fqnFromName').value = ns.fromName || ''; $('#fqnAi').checked = ns.ai !== false; $('#fqnFull').checked = ns.fullContact !== false; $('#fqnDup').checked = ns.sendDup !== false; }
  function nRead() {
    return { wecom: $$('#fqnWecom .fqn-row').map(r => ({ name: $('[data-w=name]', r).value.trim(), url: $('[data-w=url]', r).value.trim(), on: $('[data-w=on]', r).checked })).filter(w => w.url || w.name),
      emails: $$('#fqnMail .fqn-row').map(r => ({ addr: $('[data-m=addr]', r).value.trim(), on: $('[data-m=on]', r).checked })).filter(m => m.addr),
      from: $('#fqnFrom').value.trim(), fromName: $('#fqnFromName').value.trim(), ai: $('#fqnAi').checked, fullContact: $('#fqnFull').checked, sendDup: $('#fqnDup').checked };
  }
  nt.addEventListener('click', e => { const d = e.target.closest('[data-del]'); if (d) d.closest('.fqn-row').remove(); });
  $('#fqnAddW').onclick = () => { if ($$('#fqnWecom .fqn-row').length >= 5) return toast('最多 5 个群'); $('#fqnWecom').insertAdjacentHTML('beforeend', wRow({ on: true })); };
  $('#fqnAddM').onclick = () => { if ($$('#fqnMail .fqn-row').length >= 10) return toast('最多 10 个邮箱'); $('#fqnMail').insertAdjacentHTML('beforeend', mRow({ on: true })); };
  async function nLoad() { try { const j = await api('fq-notify'); ns = j.settings; nbase = j.updatedAt; nFill(); $('#fqnSt').textContent = nbase ? '已读取' : '还没有保存过通知设置'; } catch (e) { $('#fqnSt').textContent = e.message; } }
  $('#fqnSave').onclick = async () => { const b = $('#fqnSave'); b.disabled = true; try { const j = await api('fq-notify', 'PUT', { settings: nRead(), base: nbase }); ns = j.settings; nbase = j.updatedAt; nFill(); $('#fqnSt').textContent = '已保存，立即生效'; toast('通知设置已保存'); } catch (e) { $('#fqnSt').textContent = e.message; toast(e.message); } finally { b.disabled = false; } };
  $('#fqnTest').onclick = async () => {
    const b = $('#fqnTest'); b.disabled = true; $('#fqnSt').textContent = '发送中…';
    try { const j = await api('fq-notify-test', 'POST', { settings: nRead() }); const r = j.results || [];
      $('#fqnSt').innerHTML = r.length ? r.map(x => `${x.ch === 'wecom' ? '企业微信 · ' + esc(x.to) : '邮件'}：${x.ok ? '<b style="color:#2F7D4F">已送达</b>' : '<b style="color:#A52F38">失败</b> ' + esc(x.error)}`).join('<br>') : '没有启用的接收渠道';
    } catch (e) { $('#fqnSt').textContent = e.message; } finally { b.disabled = false; }
  };

  /* ================= 校区管理 ================= */
  const cs = document.createElement('section'); cs.className = 'card'; cs.id = 'fq-campus';
  cs.innerHTML = `<div class="inline" style="justify-content:space-between;align-items:flex-start"><div><h2>校区管理</h2><p class="sub">官网“校区”页面（/campus）的内容。状态选“开放”后，文字和照片会在官网显示，并出现在各表单的“意向校区”里；“筹备中”只显示一张预告卡片。保存后约 1 分钟内生效。</p></div><a class="btn small" href="/campus" target="_blank" rel="noopener">预览校区页</a></div>
    <div id="fqcList" style="display:flex;flex-direction:column;gap:14px"><p class="note">加载中…</p></div>
    <div class="inline"><button class="btn small" type="button" id="fqcAdd">＋ 新增校区</button><button class="btn primary" type="button" id="fqcSave">保存校区</button><span class="fqs-st" id="fqcSt"></span></div>`;
  nt.after(cs);
  let cdata = null, cbase = null, hasMedia = false;
  const F = (c, k, label, ph, wide) => `<label class="field"${wide ? ' style="grid-column:1/-1"' : ''}>${label}<input type="text" data-c="${k}" value="${esc(c[k] || '')}" placeholder="${esc(ph || '')}"></label>`;
  const cCard = (c, i) => `<div class="fqc-card" data-i="${i}">
    <h3>${esc(c.name || '新校区')}<select data-c="status" style="width:auto;padding:6px 10px;font-size:13px"><option value="open"${c.status === 'open' ? ' selected' : ''}>开放（官网显示）</option><option value="soon"${c.status === 'soon' ? ' selected' : ''}>筹备中（显示预告）</option><option value="hidden"${c.status === 'hidden' ? ' selected' : ''}>隐藏</option></select></h3>
    <div class="fqc-g2">${F(c, 'name', '校区全称', '如：杭州西湖校区')}${F(c, 'short', '简称（表单选项里显示）', '如：杭州校区')}${F(c, 'city', '城市', '杭州')}${F(c, 'tag', '英文城市名（标题装饰）', 'Hangzhou')}${F(c, 'id', '编号（网址 #后面的部分，小写英文）', 'hangzhou')}
    ${F(c, 'address', '地址', '')}${F(c, 'hours', '开放时间', '周二至周日 10:00–20:00')}${F(c, 'partner', '合作方（可不填）', '如：杭州艺唐音乐')}${F(c, 'email', '邮箱', '')}${F(c, 'map', '地图链接（高德 / 百度地图分享链接，可不填）', 'https://')}</div>
    <label class="field">介绍<textarea data-c="intro" rows="3">${esc(c.intro || '')}</textarea></label>
    <label class="field">交通指引（可不填）<textarea data-c="transport" rows="2">${esc(c.transport || '')}</textarea></label>
    <label class="field">设施亮点（每行一个，如“三角钢琴琴房”）<textarea data-c="highlights" rows="3">${esc((c.highlights || []).join('\n'))}</textarea></label>
    <div><div class="field" style="margin-bottom:6px">照片（第一张为大图；上传时自动压缩为 WebP，最长边 1920 像素）</div><div class="fqc-ph">${(c.photos || []).map((p, k) => `<figure data-k="${k}"><img src="${esc(p.src)}" alt=""><input type="text" data-p="caption" value="${esc(p.caption || '')}" placeholder="图片标签（可不填）"><input type="text" data-p="alt" value="${esc(p.alt || '')}" placeholder="图片描述（给搜索引擎）"><button class="x" type="button" data-pdel="${k}">删除</button></figure>`).join('')}<label class="fqc-up">＋ 上传照片<input type="file" accept="image/jpeg,image/png,image/webp" multiple hidden data-up></label></div></div>
    ${i > 2 ? '<button class="btn small" type="button" data-cdel style="align-self:flex-start">删除这个校区</button>' : ''}</div>`;
  function cRender() { $('#fqcList').innerHTML = cdata.list.map(cCard).join(''); }
  function cRead() {
    $$('#fqcList .fqc-card').forEach(card => {
      const c = cdata.list[+card.dataset.i];
      $$('[data-c]', card).forEach(el => { c[el.dataset.c] = el.dataset.c === 'highlights' ? el.value.split('\n').map(s => s.trim()).filter(Boolean) : el.value.trim(); });
      $$('figure[data-k]', card).forEach(fig => { const p = c.photos[+fig.dataset.k]; if (p) { p.caption = $('[data-p=caption]', fig).value.trim(); p.alt = $('[data-p=alt]', fig).value.trim(); } });
    });
  }
  async function compress(file) {
    const url = URL.createObjectURL(file); const im = new Image();
    try { im.src = url; await im.decode(); const r = Math.min(1, 1920 / Math.max(im.width, im.height)); const cv = document.createElement('canvas'); cv.width = Math.round(im.width * r); cv.height = Math.round(im.height * r); cv.getContext('2d').drawImage(im, 0, 0, cv.width, cv.height);
      const blob = await new Promise(res => cv.toBlob(res, 'image/webp', 0.78)); return blob && blob.type === 'image/webp' ? blob : file; } finally { URL.revokeObjectURL(url); }
  }
  cs.addEventListener('change', async e => {
    const up = e.target.closest('[data-up]'); if (!up) return;
    if (!hasMedia) { toast('尚未绑定 R2 存储桶（MEDIA），无法上传照片'); up.value = ''; return; }
    cRead(); const c = cdata.list[+up.closest('.fqc-card').dataset.i];
    for (const f of Array.from(up.files).slice(0, 12)) {
      if (f.size > 30 * 1024 * 1024) { toast(f.name + ' 超过 30 MB'); continue; }
      $('#fqcSt').textContent = '正在压缩并上传 ' + f.name + '…';
      try { const blob = await compress(f); const name = f.name.replace(/\.[^.]+$/, '') + (blob.type === 'image/webp' ? '.webp' : '');
        const r = await fetch('/api/admin/upload?name=' + encodeURIComponent(name), { method: 'POST', credentials: 'same-origin', headers: { 'content-type': blob.type || f.type, 'x-fq-admin': '1' }, body: blob });
        const j = await r.json().catch(() => ({})); if (!r.ok || !j.url) throw new Error(j.error || '上传失败');
        c.photos.push({ src: j.url, alt: c.name, caption: '' });
      } catch (er) { toast(er.message); }
    }
    up.value = ''; cRender(); $('#fqcSt').textContent = '照片已上传，记得点“保存校区”';
  });
  cs.addEventListener('click', e => {
    const pd = e.target.closest('[data-pdel]'); if (pd) { cRead(); const c = cdata.list[+pd.closest('.fqc-card').dataset.i]; c.photos.splice(+pd.dataset.pdel, 1); cRender(); return; }
    const cd = e.target.closest('[data-cdel]'); if (cd) { cRead(); cdata.list.splice(+cd.closest('.fqc-card').dataset.i, 1); cRender(); }
  });
  $('#fqcAdd').onclick = () => { cRead(); cdata.list.push({ id: 'campus' + (cdata.list.length + 1), status: 'hidden', name: '', short: '', city: '', tag: '', intro: '', address: '', partner: '', phone: '', email: '', hours: '', transport: '', map: '', highlights: [], photos: [] }); cRender(); };
  async function cLoad() { try { const j = await api('fq-campuses'); cdata = j.campuses; cbase = j.updatedAt; campuses = cdata.list; cRender(); $('#fqlCampus').innerHTML = '<option value="">全部校区</option>' + campuses.map(c => `<option value="${esc(c.id)}">${esc(c.short)}</option>`).join(''); $('#fqcSt').textContent = cbase ? '已读取' : '当前显示默认内容（上海、杭州艺唐校区已开放，深圳筹备中），保存后即为在线版本'; } catch (e) { $('#fqcList').innerHTML = '<p class="note">' + esc(e.message) + '</p>'; } }
  $('#fqcSave').onclick = async () => {
    cRead(); const b = $('#fqcSave'); b.disabled = true;
    try { const j = await api('fq-campuses', 'PUT', { campuses: cdata, base: cbase }); cdata = j.campuses; cbase = j.updatedAt; campuses = cdata.list; cRender(); $('#fqcSt').textContent = '已保存，官网约 1 分钟内更新'; toast('校区已保存'); }
    catch (e) { $('#fqcSt').textContent = e.message; toast(e.message); } finally { b.disabled = false; }
  };

  /* ================= 联系二维码 ================= */
  const qs = document.createElement('section'); qs.className = 'card'; qs.id = 'fq-contact';
  qs.innerHTML = `<div><h2>联系二维码</h2><p class="sub">官网所有“联系顾问”的位置（顶栏、页脚、手机底部按钮、校区页、课程页、机构合作页）统一显示这张二维码。换码后点“保存”，约 1 分钟内全站生效。</p></div>
    <div class="inline" style="align-items:center;gap:18px"><img id="fqqImg" alt="当前二维码" style="width:140px;height:140px;object-fit:contain;border:1px solid #EEE7F2;border-radius:12px;background:#fff">
    <div style="display:flex;flex-direction:column;gap:10px;min-width:240px"><label class="field">二维码下方的说明<input type="text" id="fqqLabel" maxlength="30"></label>
    <div class="inline"><label class="btn small" style="cursor:pointer">上传新二维码<input type="file" accept="image/*" id="fqqUp" hidden></label><button class="btn small" type="button" id="fqqReset">恢复默认</button><button class="btn primary" type="button" id="fqqSave">保存</button></div><span class="fqs-st" id="fqqSt"></span></div></div>`;
  cs.after(qs);
  let qdata = null, qbase = null;
  const qFill = () => { $('#fqqImg').src = qdata.qr; $('#fqqLabel').value = qdata.label || ''; };
  async function qLoad() { try { const j = await api('fq-contact'); qdata = j.contact; qbase = j.updatedAt; qFill(); $('#fqqSt').textContent = qbase ? '已读取' : '当前为默认二维码（顾问企业微信）'; } catch (e) { $('#fqqSt').textContent = e.message; } }
  $('#fqqUp').onchange = async e => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    if (!hasMedia) return toast('尚未绑定 R2 存储桶（MEDIA），无法上传');
    try { $('#fqqSt').textContent = '正在上传…';
      const r = await fetch('/api/admin/upload?name=' + encodeURIComponent('contact-qr-' + Date.now() + (f.name.match(/\.[a-z0-9]+$/i) || ['.png'])[0]), { method: 'POST', credentials: 'same-origin', headers: { 'content-type': f.type || 'image/png', 'x-fq-admin': '1' }, body: f });
      const j = await r.json().catch(() => ({})); if (!r.ok || !j.url) throw new Error(j.error || '上传失败');
      qdata.qr = j.url; qFill(); $('#fqqSt').textContent = '已上传，确认无误后点“保存”';
    } catch (er) { $('#fqqSt').textContent = er.message; }
  };
  $('#fqqReset').onclick = () => { qdata.qr = '/assets/img/wecom-qr.png'; qFill(); $('#fqqSt').textContent = '已恢复默认，点“保存”生效'; };
  $('#fqqSave').onclick = async () => {
    qdata.label = $('#fqqLabel').value.trim(); const b = $('#fqqSave'); b.disabled = true;
    try { const j = await api('fq-contact', 'PUT', { contact: qdata, base: qbase }); qdata = j.contact; qbase = j.updatedAt; qFill(); $('#fqqSt').textContent = '已保存'; toast('二维码已保存'); }
    catch (e) { $('#fqqSt').textContent = e.message; } finally { b.disabled = false; }
  };

  /* ---------- 导航与启动 ---------- */
  const nav = $('#app .side nav');
  if (nav) { const a = $('a[href="#leads"]', nav); if (a) a.insertAdjacentHTML('afterend', '<a href="#fq-notify">线索通知</a><a href="#fq-campus">校区管理</a><a href="#fq-contact">联系二维码</a>'); }
  let started = false;
  async function start() {
    if (started || $('#app').hidden) return; started = true;
    try { const s = await api('fq-status'); hasMedia = s.media;
      $('#fqnEnv').innerHTML = `<span class="${s.ai ? '' : 'bad'}">${s.ai ? 'AI 分拣：已配置 DeepSeek' : 'AI 分拣：未配置 DEEPSEEK_API_KEY'}</span><span class="${s.email ? '' : 'bad'}">${s.email ? '邮件：已配置 Cloudflare 邮件服务' : '邮件：未配置 CF_ACCOUNT_ID / CF_EMAIL_TOKEN'}</span>`;
    } catch (_) {}
    await cLoad(); loadLeads(); nLoad(); qLoad();
  }
  new MutationObserver(start).observe($('#app'), { attributes: true, attributeFilter: ['hidden'] });
  start();
})();
