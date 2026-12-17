/* Cloud storage adapter v7.1: R2 + D1 persistence with default shared workspace (team-library) + manual personal workspace switch.
 * Local storage is strictly an account- & space-scoped cache/outbox, never a source of authorization. */
(() => {
  'use strict';
  const C = (window.FQCloud = {});
  const tool = location.pathname.split('/')[1];
  const raw = window.localStorage;
  const sess = window.sessionStorage;
  const collections = {
    'fq-proposals-v1': { tool: 'plan', array: false },
    'fq-wx-docs-v1': { tool: 'wx', array: true },
    'fq-offer-list-v1': { tool: 'offer', array: true },
  };
  const cache = new Map();
  const rows = new Map();
  const assets = new Map();
  let pending = {};
  let timer;
  let busy = false;
  let blocked = false;
  let space;
  let user;
  let prefix;
  let permission = 'read';
  let spaces = [];
  let adminSpaces = [];
  let personalId = '';
  let sharedId = 'team-library';
  let updatingStatus = false;
  let lastSavedDomText = '';
  let lastPillHtml = '';
  let lastSyncedAt = 0;

  function manualKey(uid) {
    return 'fq-manual-space:' + uid;
  }

  function setManualSpace(uid, targetSpace) {
    try {
      raw.removeItem('fq-cloud-space:' + uid);
      if (!targetSpace || targetSpace === sharedId) sess.removeItem(manualKey(uid));
      else sess.setItem(manualKey(uid), targetSpace);
    } catch (_) {}
  }

  function getManualSpace(uid) {
    try {
      raw.removeItem('fq-cloud-space:' + uid);
      return sess.getItem(manualKey(uid)) || '';
    } catch (_) {
      return '';
    }
  }

  function reload(nextSpace) {
    C.navigating = true;
    if (nextSpace) {
      const u = new URL(location.href);
      u.searchParams.delete('space');
      if (user) setManualSpace(user.id, nextSpace);
      location.href = u.toString();
      return;
    }
    location.reload();
  }

  const clone = (x) => JSON.parse(JSON.stringify(x));
  const key = (t, id) => t + '|' + id;
  const esc = (x) =>
    String(x ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function allKnownSpaces() {
    return [...spaces, ...adminSpaces];
  }

  function currentSpaceObj() {
    return allKnownSpaces().find((s) => s.id === space) || { id: space, name: space, kind: 'custom', permission };
  }

  function shortSpaceName(s) {
    if (!s) return '共享办公区';
    if (s.id === sharedId || s.kind === 'shared') return '共享办公区';
    if (s.kind === 'personal') return '个人工作空间';
    return s.name;
  }

  function spaceLabel(s) {
    if (!s) return '';
    if (s.id === sharedId || s.kind === 'shared') return '共享办公区（全体成员默认）';
    if (s.kind === 'personal') return '个人工作空间 · ' + s.name.replace(/ 的个人(?:工作)?空间$/, '');
    return '协作空间 · ' + s.name;
  }

  C.spaceLabel = () => shortSpaceName(currentSpaceObj());

  function permLabel(p) {
    return { owner: '所有者', write: '可编辑', read: '只读' }[p] || p;
  }

  function hhmm(ts) {
    if (!ts) return '';
    const d = new Date(ts);
    return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  }

  async function api(action, opt = {}) {
    const r = await fetch('/api/cloud/' + action, {
      credentials: 'same-origin',
      cache: 'no-store',
      signal: opt.keepalive ? undefined : AbortSignal.timeout(30000),
      ...opt,
      headers: {
        'x-fq': '1',
        'x-cloud-user': user ? String(user.id) : '',
        ...(opt.body && !(opt.body instanceof Blob) ? { 'content-type': 'application/json' } : {}),
        ...opt.headers,
      },
    });
    if (!r.ok) {
      const j = await r.json().catch(() => ({}));
      const e = Error(j.message || '云端请求失败');
      e.status = r.status;
      throw e;
    }
    return r;
  }

  const suffix = (t, id) =>
    '?space=' + encodeURIComponent(space) + '&tool=' + encodeURIComponent(t) + (id ? '&id=' + encodeURIComponent(id) : '');

  function ensurePill() {
    let el = document.getElementById('fq-cloud-pill');
    if (!el && document.body) {
      el = document.createElement('button');
      el.id = 'fq-cloud-pill';
      el.type = 'button';
      el.style.cssText =
        'position:fixed;bottom:14px;left:14px;z-index:2147483000;display:inline-flex;align-items:center;gap:8px;padding:7px 13px;background:#2b2040;color:#fff;border:1px solid rgba(255,255,255,.16);border-radius:999px;font:12.5px/1.2 -apple-system,"PingFang SC",sans-serif;cursor:pointer;box-shadow:0 4px 16px rgba(20,14,35,.22);max-width:88vw';
      el.onclick = () => C.manage();
      document.body.append(el);
    }
    return el;
  }

  function notice(message) {
    let e = document.getElementById('fq-cloud-status');
    if (!e && document.body) {
      e = document.createElement('div');
      e.id = 'fq-cloud-status';
      e.setAttribute('role', 'status');
      e.style.cssText =
        'position:fixed;bottom:54px;left:14px;z-index:2147483001;padding:9px 14px;background:#4a2b7c;color:white;border-radius:10px;font:13px/1.4 -apple-system,"PingFang SC",sans-serif;cursor:pointer;max-width:85vw;box-shadow:0 6px 20px rgba(20,14,35,.25)';
      e.onclick = () => C.manage();
      document.body.append(e);
    }
    if (!e) return;
    if (e.textContent !== message) e.textContent = message;
    clearTimeout(e._hide);
    if (!blocked && !/失败|冲突|更新/.test(message)) {
      e._hide = setTimeout(() => e.remove(), 4000);
    }
  }

  function status() {
    if (updatingStatus) return;
    updatingStatus = true;
    try {
      const count = Object.keys(pending).length;
      const sp = currentSpaceObj();
      const sName = shortSpaceName(sp);
      const tStr = hhmm(lastSyncedAt);
      const stateText =
        permission === 'read'
          ? '只读'
          : blocked
          ? '有冲突'
          : count || busy
          ? '自动保存中…'
          : '已自动保存' + (tStr ? ' ' + tStr : '');
      const nextSavedText = `${sName} · ${stateText}`;
      lastSavedDomText = nextSavedText;
      const el = document.getElementById('saved');
      if (el && el.textContent !== nextSavedText) {
        el.textContent = nextSavedText;
      }
      const pill = ensurePill();
      if (pill && space) {
        const icon = sp.id === sharedId ? '👥' : sp.kind === 'personal' ? '👤' : '📁';
        const dotColor = permission === 'read' ? '#b8afc7' : blocked ? '#ff7b7b' : count || busy ? '#f6b74a' : '#5ad69a';
        const nextPillHtml = `<span style="width:7px;height:7px;border-radius:50%;background:${dotColor};flex:none"></span><span>${icon} ${esc(
          sName
        )}</span><span style="opacity:.78">· ${esc(stateText)}</span><span style="opacity:.6">▾</span>`;
        if (lastPillHtml !== nextPillHtml) {
          lastPillHtml = nextPillHtml;
          pill.innerHTML = nextPillHtml;
        }
        const nextTitle = '当前保存空间：' + sName + '（' + permLabel(permission) + '），点击可手动切换个人工作空间或管理版本';
        if (pill.title !== nextTitle) pill.title = nextTitle;
      }
      if (blocked) notice('存在保存冲突，修改保留在本机，点击处理');
      C.state = { space, spaceName: sName, permission, pending: count, blocked, lastSyncedAt };
    } finally {
      updatingStatus = false;
    }
  }

  function persist() {
    try {
      raw.setItem(prefix + 'outbox', JSON.stringify(pending));
    } catch (_) {
      notice('本机缓存空间不足，请立即联网同步或导出待同步草稿，不要关闭页面。');
    }
    status();
  }

  function queue(t, id, data, deleted = false) {
    if (C.navigating) return false;
    if (permission === 'read') {
      notice('当前空间只有查看权限，修改不会同步。可切换到个人工作空间保存。');
      return false;
    }
    const k = key(t, id);
    const prev = pending[k];
    const row = rows.get(k);
    pending[k] = {
      tool: t,
      id,
      data: clone(data),
      deleted,
      op: crypto.randomUUID(),
      ancestors: prev ? [...(prev.ancestors || []), prev.op].slice(-100) : [],
      base: prev ? prev.base : row?.version || 0,
      conflict: prev?.conflict || false,
    };
    persist();
    clearTimeout(timer);
    timer = setTimeout(flush, 600);
    return true;
  }

  async function externalize(x) {
    if (typeof x === 'string' && x.startsWith('data:') && x.length > 12000) {
      const bytes = new TextEncoder().encode(x);
      const hash = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)))
        .map((n) => n.toString(16).padStart(2, '0'))
        .join('');
      const id = 'inline-' + hash;
      await putAsset('prefs', id, x);
      return assetURL('prefs', id);
    }
    if (Array.isArray(x)) return Promise.all(x.map(externalize));
    if (x && typeof x === 'object') {
      const o = {};
      for (const [k, v] of Object.entries(x)) o[k] = await externalize(v);
      return o;
    }
    return x;
  }

  async function flush(useKeepalive = false) {
    if (busy || !space || permission === 'read') return;
    if (!Object.values(pending).some((x) => !x.conflict)) return;
    busy = true;
    status();
    try {
      for (const [k, entry] of Object.entries(pending)) {
        if (entry.conflict) continue;
        try {
          if (entry.deleted && entry.base === 0) {
            delete pending[k];
            persist();
            continue;
          }
          const data = await externalize(entry.data);
          const bodyStr = JSON.stringify({ base: entry.base, data, op: entry.op });
          const keepalive = Boolean(useKeepalive && bodyStr.length < 58000);
          const result = await (
            await api('doc' + suffix(entry.tool, entry.id), {
              method: entry.deleted ? 'DELETE' : 'PUT',
              body: bodyStr,
              keepalive,
            })
          ).json();
          const now = Date.now();
          lastSyncedAt = now;
          rows.set(k, { ...entry, data, version: result.version, updated: result.updated || now, deleted: entry.deleted ? 1 : 0 });
          if (pending[k] === entry) delete pending[k];
          else pending[k].base = result.version;
          persist();
        } catch (e) {
          if (e.status === 409) {
            entry.conflict = true;
            blocked = true;
            persist();
            continue;
          }
          notice(e.message + '；未同步修改保留在本机，系统将自动重试');
          break;
        }
      }
    } finally {
      busy = false;
      status();
      if (Object.values(pending).some((x) => !x.conflict)) {
        clearTimeout(timer);
        timer = setTimeout(flush, 8000);
      }
    }
  }

  C.flush = async () => {
    if (!C.navigating && C.capture) C.capture();
    clearTimeout(timer);
    while (busy) await new Promise((r) => setTimeout(r, 25));
    await flush();
    if (Object.keys(pending).length) throw Error('还有未同步或冲突资料，请先在云端空间管理中处理');
  };

  C.switchSpace = async (targetSpace) => {
    if (!targetSpace || targetSpace === space) return;
    if (permission !== 'read') await C.flush();
    reload(targetSpace);
  };

  C.copyDoc = async (docId, toSpace) => {
    if (permission !== 'read') await C.flush();
    const res = await (
      await api('copy', {
        method: 'POST',
        body: JSON.stringify({ fromSpace: space, toSpace, tool, id: docId }),
      })
    ).json();
    return res;
  };

  function collectionValue(t, array) {
    const values = [...rows.values()]
      .filter((r) => r.tool === t && !r.deleted && r.id !== '$settings')
      .map((r) => clone(r.data));
    for (const p of Object.values(pending).filter((p) => p.tool === t)) {
      const i = values.findIndex((x) => String(x.id) === p.id);
      if (i >= 0) values.splice(i, 1);
      if (!p.deleted) values.push(clone(p.data));
    }
    return array ? values : Object.fromEntries(values.map((x) => [x.id, x]));
  }

  C.storage = {
    getItem(k) {
      if (collections[k]) {
        const m = collections[k];
        return JSON.stringify(collectionValue(m.tool, m.array));
      }
      if (cache.has(k)) return cache.get(k);
      return raw.getItem(prefix + 'cache:' + k);
    },
    setItem(k, v) {
      if (permission === 'read') {
        notice('当前空间只读，不能保存。请切换到个人空间后再编辑。');
        return false;
      }
      if (collections[k]) {
        const m = collections[k];
        const value = JSON.parse(v);
        const all = m.array ? value : Object.values(value);
        const keep = new Set();
        for (const d of all) {
          if (!d.id) throw Error('文档缺少编号');
          const id = String(d.id);
          const rk = key(m.tool, id);
          const current = pending[rk]?.data || rows.get(rk)?.data;
          keep.add(id);
          if (JSON.stringify(current) !== JSON.stringify(d) || pending[rk]?.deleted) {
            queue(m.tool, id, d);
          }
        }
        for (const row of [...rows.values(), ...Object.values(pending)]) {
          if (row.tool === m.tool && !row.deleted && !keep.has(row.id) && !pending[key(m.tool, row.id)]?.deleted) {
            queue(m.tool, row.id, row.data, true);
          }
        }
      } else {
        cache.set(k, v);
        raw.setItem(prefix + 'cache:' + k, v);
        if (!/current|cur-v|ui-v|model|tab/.test(k)) {
          const value = JSON.parse(v);
          const old = pending[key('prefs', k)]?.data || rows.get(key('prefs', k))?.data;
          if (JSON.stringify(old?.value) !== JSON.stringify(value)) queue('prefs', k, { value });
        }
      }
      return true;
    },
    removeItem(k) {
      cache.delete(k);
      raw.removeItem(prefix + 'cache:' + k);
    },
    clear() {
      throw Error('请在云端空间管理中删除资料');
    },
  };

  function assetURL(t, id) {
    return '/api/cloud/asset' + suffix(t, id);
  }

  async function putAsset(t, id, value) {
    let blob;
    let encoding;
    if (typeof value === 'string') {
      if (value.startsWith('data:')) {
        blob = await (await fetch(value)).blob();
        encoding = 'dataurl';
      } else {
        blob = new Blob([value], { type: 'text/plain' });
        encoding = 'text';
      }
    } else {
      blob = value;
      encoding = 'blob';
    }
    await api('asset' + suffix(t, id), {
      method: 'PUT',
      body: blob,
      headers: { 'content-type': blob.type || 'application/octet-stream', 'x-cloud-encoding': encoding },
    });
    assets.set(key(t, id), { id, tool: t, encoding, type: blob.type });
    return assetURL(t, id);
  }

  async function dataURL(blob) {
    return new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(r.result);
      r.onerror = reject;
      r.readAsDataURL(blob);
    });
  }

  C.media = (t) => ({
    ok: true,
    mem: new Map(),
    async open() {
      await C.ready;
      for (const a of assets.values()) {
        if (a.tool === t) {
          let v = assetURL(t, a.id);
          if (a.encoding === 'text') v = await (await api('asset' + suffix(t, a.id))).text();
          this.mem.set(a.id, v);
        }
      }
      this.ok = true;
    },
    async loadAll() {},
    async put(id, v) {
      if (permission === 'read') {
        this.mem.set(String(id), v);
        return false;
      }
      await putAsset(t, String(id), v);
      this.mem.set(String(id), typeof v === 'string' ? v : assetURL(t, id));
      return true;
    },
    async get(id) {
      if (this.mem.has(String(id))) {
        const v = this.mem.get(String(id));
        if (typeof v !== 'string' || !v.startsWith('/api/cloud/asset?')) return v;
      }
      const a = assets.get(key(t, String(id)));
      if (!a) return undefined;
      const r = await api('asset' + suffix(t, String(id)));
      if (a.encoding === 'text') return r.text();
      const b = await r.blob();
      return a.encoding === 'dataurl' ? dataURL(b) : b;
    },
    async keys() {
      return [...new Set([...assets.values()].filter((x) => x.tool === t).map((x) => x.id).concat([...this.mem.keys()]))];
    },
    del(id) {
      this.mem.delete(String(id));
    },
  });

  C.exportData = async function convert(x) {
    if (typeof x === 'string' && x.startsWith('/api/cloud/asset?')) {
      const r = await fetch(x, { credentials: 'same-origin' });
      if (!r.ok) {
        notice('导出失败：部分素材不可读取，请检查空间权限或 R2 绑定');
        throw Error('素材不可读取');
      }
      return dataURL(await r.blob());
    }
    if (Array.isArray(x)) return Promise.all(x.map(convert));
    if (x && typeof x === 'object') {
      const o = {};
      for (const [k, v] of Object.entries(x)) o[k] = await convert(v);
      return o;
    }
    return x;
  };

  C.bridgeReady = () =>
    new Promise((resolve) => {
      const check = () => (window.FQStudioBridge ? resolve() : setTimeout(check, 20));
      check();
    });

  async function allPages(action, t) {
    let after = '';
    const out = [];
    const seen = new Set();
    do {
      const r = await (await api(action + suffix(t) + (after ? '&after=' + encodeURIComponent(after) : ''))).json();
      out.push(...(r[action === 'docs' ? 'docs' : 'assets'] || []));
      if (!r.next || r.next === after || seen.has(r.next) || seen.size >= 500) break;
      seen.add(r.next);
      after = r.next;
    } while (after);
    return out;
  }

  C.ready = (async () => {
    const info = await (await api('spaces')).json();
    if (!info.storage) throw Error('请先在 Cloudflare 为当前环境绑定 R2 存储 MEDIA');
    user = info.user;
    spaces = info.spaces || [];
    adminSpaces = info.adminSpaces || [];
    personalId = info.personal;
    sharedId = info.shared || 'team-library';
    C.legacySpaces = info.legacySpaces || [];

    const urlSpace = new URLSearchParams(location.search).get('space');
    const manualSpace = getManualSpace(user.id);
    const known = allKnownSpaces();
    const urlMatched = urlSpace ? known.find((s) => s.id === urlSpace) : null;
    if (urlMatched) {
      setManualSpace(user.id, urlMatched.id);
    }
    const pick =
      urlMatched ||
      (manualSpace && known.find((s) => s.id === manualSpace)) ||
      known.find((s) => s.id === sharedId) ||
      known.find((s) => s.id === personalId) ||
      known[0];

    space = pick.id;
    permission = pick.permission;
    prefix = 'fq-cloud:' + user.id + ':' + space + ':';

    C.user = user;
    C.space = space;
    C.personal = personalId;
    C.shared = sharedId;
    C.spaces = spaces;
    C.adminSpaces = adminSpaces;
    C.permission = permission;

    for (const t of [tool, 'prefs']) {
      for (const row of await allPages('docs', t)) rows.set(key(t, row.id), { ...row, tool: t });
      for (const a of await allPages('assets', t)) assets.set(key(t, a.id), { ...a, tool: t });
    }
    const latestRowTs = [...rows.values()]
      .filter((r) => r.tool === tool && !r.deleted && r.updated)
      .reduce((mx, r) => Math.max(mx, Number(r.updated) || 0), 0);
    if (latestRowTs) lastSyncedAt = latestRowTs;
    for (const row of rows.values()) {
      if (row.tool === 'prefs' && !row.deleted) cache.set(row.id, JSON.stringify(row.data.value));
    }
    try {
      pending = JSON.parse(raw.getItem(prefix + 'outbox') || '{}');
    } catch (_) {
      throw Error('本机待同步草稿损坏，请先导出本机缓存');
    }
    for (const p of Object.values(pending)) {
      if (!rows.has(key(p.tool, p.id))) {
        try {
          const d = await (await api('doc' + suffix(p.tool, p.id))).json();
          rows.set(key(p.tool, p.id), { ...d, tool: p.tool });
        } catch (e) {
          if (e.status !== 404) throw e;
        }
      }
    }
    for (const p of Object.values(pending)) {
      const latest = rows.get(key(p.tool, p.id));
      if (latest && p.ancestors?.includes(latest.last_op)) p.base = latest.version;
    }
    for (const p of Object.values(pending)) {
      if (p.tool === 'prefs' && !p.deleted) cache.set(p.id, JSON.stringify(p.data.value));
    }
    const plans = collectionValue('plan', false);
    const current = raw.getItem(prefix + 'cache:fq-current-v1');
    cache.set(
      'fq-current-v1',
      current && plans[current]
        ? current
        : [...rows.values()]
            .filter((r) => r.tool === 'plan' && !r.deleted)
            .sort((a, b) => b.updated - a.updated)[0]?.id ||
            Object.keys(plans).at(-1) ||
            ''
    );
    blocked = Object.values(pending).some((x) => x.conflict);
    setTimeout(() => flush(false), 600);
    if (document.body) status();
    else document.addEventListener('DOMContentLoaded', status);
    return info;
  })().catch((e) => {
    const show = () => notice('云端初始化失败：' + e.message + '。点击可重试');
    if (document.body) show();
    else document.addEventListener('DOMContentLoaded', show);
    C.failed = e;
    throw e;
  });

  async function legacyImages(name, store) {
    if (indexedDB.databases) {
      const ds = await indexedDB.databases();
      if (!ds.some((x) => x.name === name)) return [];
    }
    return new Promise((resolve, reject) => {
      const q = indexedDB.open(name);
      q.onupgradeneeded = () => q.transaction.abort();
      q.onerror = () => resolve([]);
      q.onsuccess = () => {
        const db = q.result;
        if (!db.objectStoreNames.contains(store)) {
          db.close();
          return resolve([]);
        }
        const out = [];
        const r = db.transaction(store).objectStore(store).openCursor();
        r.onsuccess = () => {
          const c = r.result;
          if (c) {
            out.push([String(c.key), c.value]);
            c.continue();
          } else {
            db.close();
            resolve(out);
          }
        };
        r.onerror = () => {
          db.close();
          reject(r.error);
        };
      };
    });
  }

  async function existsInCurrentSpace(t, id) {
    const k = key(t, id);
    if (rows.has(k)) return true;
    try {
      const d = await (await api('doc' + suffix(t, id))).json();
      rows.set(k, { ...d, tool: t });
      return true;
    } catch (e) {
      if (e.status === 404) return false;
      throw e;
    }
  }

  async function migrateLocal() {
    await C.flush();
    if (!confirm('旧版本本机资料未按账号隔离。请确认你有权将这些资料导入当前空间。原资料不会删除。')) return;
    for (const t of ['plan', 'wx', 'offer']) {
      for (const row of await allPages('docs', t)) rows.set(key(t, row.id), { ...row, tool: t });
    }
    for (const [t, name, store] of [
      ['plan', 'fq-images', 'img'],
      ['wx', 'fq-wx', 'img'],
      ['offer', 'fq-offer-tool', 'files'],
    ]) {
      for (const [id, v] of await legacyImages(name, store)) await putAsset(t, id, v);
    }
    for (const [k, m] of Object.entries(collections)) {
      const rawValue = raw.getItem(k);
      if (!rawValue) continue;
      const parsed = JSON.parse(rawValue);
      const values = m.array ? parsed : Object.values(parsed);
      for (const d of values) {
        const existing = rows.get(key(m.tool, String(d.id)));
        if (existing && JSON.stringify(existing.data) !== JSON.stringify(await externalize(d))) {
          throw Error('旧资料与当前空间编号冲突；原资料保留，请先导出原稿再另存为新文档');
        }
        if (!existing) queue(m.tool, String(d.id), d);
      }
    }
    const oldLibrary = JSON.parse(raw.getItem('fq-library-v1') || 'null');
    for (const tpl of oldLibrary?.templates || []) {
      const id = 'local-template-' + tpl.id;
      if (await existsInCurrentSpace('plan', id)) continue;
      const data = clone(tpl.data);
      data.id = id;
      if (data.student) data.student.title = tpl.name || data.student.title;
      queue('plan', id, data);
    }
    const migrateSettings = confirm('是否同时迁移本机的品牌和资料设置？取消则只迁移文档和图片。');
    for (let i = 0; i < raw.length; i++) {
      const k = raw.key(i);
      if (!/^fq-(library|wx-brand|wx-tpls|offer-settings)/.test(k)) continue;
      const value = raw.getItem(k);
      if (migrateSettings) queue('prefs', k, { value: JSON.parse(value) });
    }
    C.navigating = true;
    while (busy) await new Promise((r) => setTimeout(r, 25));
    await flush();
    if (Object.keys(pending).length) {
      C.navigating = false;
      throw Error('还有资料未迁移成功，请稍后重试；原本机资料保留。');
    }
    alert('导入成功，原本机资料仍然保留。');
    reload();
  }

  async function importOldTeam() {
    if (!confirm('将旧版团队参考库（v5.4）中可读取的原稿复制到当前空间？原文件保留。')) return;
    await C.flush();
    const hash = async (x) =>
      Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(x))))
        .map((n) => n.toString(16).padStart(2, '0'))
        .join('')
        .slice(0, 40);
    for (const t of ['plan', 'wx']) {
      let after = '';
      do {
        const page = await (await api('legacy-team?kind=' + t + (after ? '&after=' + encodeURIComponent(after) : ''))).json();
        for (const entry of page.items) {
          const id = 'old-team-' + entry.id;
          if (await existsInCurrentSpace(t, id)) continue;
          const res = await fetch('/api/studio-ai/share?kind=' + t + '&id=' + encodeURIComponent(entry.id) + '&part=doc', {
            credentials: 'same-origin',
            headers: { 'x-fq': '1' },
          });
          if (!res.ok) throw Error('旧原稿不可读取：' + entry.title);
          const file = await res.json();
          const data = clone(t === 'wx' ? file.doc : file);
          if (!data || (t === 'plan' && !data.student) || (t === 'wx' && !Array.isArray(data.blocks))) {
            throw Error('旧原稿格式无效：' + entry.title);
          }
          const ids = new Map();
          for (const [old, value] of Object.entries(file.images || {})) {
            const next = 'old-' + (await hash(entry.id + old));
            await putAsset(t, next, value);
            ids.set(old, next);
          }
          const map = async (x) => {
            if (typeof x === 'string') {
              if (ids.has(x)) return ids.get(x);
              if (x.startsWith('/api/cloud/asset?')) return C.exportData(x);
              return x;
            }
            if (Array.isArray(x)) return Promise.all(x.map(map));
            if (x && typeof x === 'object') {
              const o = {};
              for (const [k, v] of Object.entries(x)) o[k] = await map(v);
              return o;
            }
            return x;
          };
          const imported = await map(data);
          imported.id = id;
          queue(t, id, imported);
        }
        if (!page.next || page.next === after) break;
        after = page.next;
      } while (after);
    }
    await C.flush();
  }

  C.manage = async () => {
    if (C.failed) {
      reload();
      return;
    }
    await C.ready;
    document.getElementById('fq-cloud-dialog')?.remove();
    const dialog = document.createElement('dialog');
    dialog.id = 'fq-cloud-dialog';
    dialog.style.cssText =
      'max-width:780px;width:92vw;max-height:86vh;overflow:auto;border:1px solid #ded8e8;border-radius:14px;padding:22px 24px;font:14px/1.65 -apple-system,"PingFang SC",sans-serif;color:#2b2040;background:#fff';
    document.body.append(dialog);

    const run = async (fn) => {
      try {
        await fn();
      } catch (e) {
        notice(e.message);
      }
    };

    const render = () => {
      const canEdit = permission !== 'read';
      const canManageMembers = permission === 'owner';
      const copyTarget = space === sharedId ? personalId : sharedId;
      const copyLabel = space === sharedId ? '复制到个人工作空间' : '发布到共享办公区';
      const targetCanWrite = ['owner', 'write'].includes(allKnownSpaces().find((s) => s.id === copyTarget)?.permission);

      const spaceOptions = [
        ...spaces.map((s) => `<option value="${esc(s.id)}"${s.id === space ? ' selected' : ''}>${esc(spaceLabel(s))}（${esc(permLabel(s.permission))}）</option>`),
        ...(adminSpaces.length
          ? [
              '<optgroup label="管理员 · 其他成员空间">',
              ...adminSpaces.map(
                (s) => `<option value="${esc(s.id)}"${s.id === space ? ' selected' : ''}>${esc(s.name)}（管理员）</option>`
              ),
              '</optgroup>',
            ]
          : []),
      ].join('');

      dialog.innerHTML = `
        <style>
          #fq-cloud-dialog h3{margin:0 0 6px;font-size:18px;color:#2b2040}
          #fq-cloud-dialog h4{margin:16px 0 8px;font-size:14.5px;color:#4a2b7c}
          #fq-cloud-dialog .row{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:8px 0}
          #fq-cloud-dialog select,#fq-cloud-dialog input{padding:6px 10px;border:1px solid #d5cce0;border-radius:8px;font:inherit}
          #fq-cloud-dialog button{padding:5px 11px;border:1px solid #d5cce0;border-radius:8px;background:#fff;color:#2b2040;cursor:pointer;font:13px inherit}
          #fq-cloud-dialog button.pri{background:#6e36b5;border-color:#6e36b5;color:#fff;font-weight:600}
          #fq-cloud-dialog button:disabled{opacity:.5;cursor:default}
          #fq-cloud-dialog .card{background:#f7f4fa;border-radius:10px;padding:12px 14px;margin:10px 0}
          #fq-cloud-dialog .doc-row{display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between;padding:7px 0;border-bottom:1px solid #ece6f3}
          #fq-cloud-dialog .muted{color:#6e6380;font-size:12.5px}
        </style>
        <h3>云端空间与资料管理（R2 + D1 自动保存）</h3>
        <div class="card">
          <div class="row">
            <strong>当前保存空间：</strong>
            <select data-space style="flex:1;min-width:220px">${spaceOptions}</select>
            <button data-switch class="pri">手动切换空间</button>
            ${space !== sharedId ? '<button data-back-shared>切回共享办公区</button>' : ''}
            ${user.role !== 'viewer' ? '<button data-new>＋ 新建协作空间</button>' : ''}
          </div>
          <div class="muted">
            权限：<b>${esc(permLabel(permission))}</b> · 待同步：<b>${Object.keys(pending).length}</b> 项 ·
            所有成员登录后默认自动保存到「共享办公区」；如需私人草稿可在此手动切换至自己的「个人工作空间」。
          </div>
        </div>
        <div class="row">
          <button data-sync class="pri" ${canEdit ? '' : 'disabled'}>立即保存同步</button>
          ${space !== sharedId && canEdit ? '<button data-sync-prefs>从共享办公区同步品牌与资料设置</button>' : ''}
          ${canEdit ? '<button data-import-local>导入旧浏览器资料</button>' : ''}
          ${canEdit ? '<button data-import-team>导入旧团队参考库</button>' : ''}
          <button data-backup>下载本机未同步草稿</button>
        </div>
        <div data-errors></div>
        <div data-members></div>
        <h4>当前空间文档、跨空间复制与历史版本</h4>
        <div data-docs></div>
        <div class="row" style="justify-content:flex-end;margin-top:16px"><button data-close>关闭</button></div>
      `;

      dialog.querySelector('[data-close]').onclick = () => dialog.close();
      dialog.querySelector('[data-sync]').onclick = () =>
        run(async () => {
          await C.flush();
          notice('已自动保存同步到「' + C.spaceLabel() + '」');
          render();
        });
      dialog.querySelector('[data-switch]').onclick = () =>
        run(async () => {
          const next = dialog.querySelector('[data-space]').value;
          await C.switchSpace(next);
        });
      const backSharedBtn = dialog.querySelector('[data-back-shared]');
      if (backSharedBtn) {
        backSharedBtn.onclick = () => run(() => C.switchSpace(sharedId));
      }
      const newBtn = dialog.querySelector('[data-new]');
      if (newBtn) {
        newBtn.onclick = () =>
          run(async () => {
            const name = prompt('请输入新协作空间名称（如：2027 声乐组）：');
            if (!name || !name.trim()) return;
            if (canEdit) await C.flush();
            const r = await (await api('spaces', { method: 'POST', body: JSON.stringify({ name: name.trim() }) })).json();
            reload(r.id);
          });
      }
      const syncPrefsBtn = dialog.querySelector('[data-sync-prefs]');
      if (syncPrefsBtn) {
        syncPrefsBtn.onclick = () =>
          run(async () => {
            if (!confirm('将「共享办公区」里的品牌与资料库设置同步复制到当前空间？（会覆盖同名设置，历史版本可恢复）')) return;
            await C.flush();
            const r = await (
              await api('sync-prefs', { method: 'POST', body: JSON.stringify({ fromSpace: sharedId, toSpace: space }) })
            ).json();
            alert('已同步 ' + r.synced + ' 项设置，即将刷新页面。');
            reload();
          });
      }
      const impLocal = dialog.querySelector('[data-import-local]');
      if (impLocal) impLocal.onclick = () => run(migrateLocal);
      const impTeam = dialog.querySelector('[data-import-team]');
      if (impTeam) {
        impTeam.onclick = () =>
          run(async () => {
            await importOldTeam();
            alert('旧团队资料已复制到当前空间，原文件保留。');
            reload();
          });
      }
      dialog.querySelector('[data-backup]').onclick = () => {
        const a = document.createElement('a');
        const u = URL.createObjectURL(
          new Blob(
            [
              JSON.stringify(
                {
                  user,
                  space,
                  pending,
                  allWorkspaceDrafts: Object.fromEntries(
                    Array.from({ length: raw.length }, (_, i) => raw.key(i))
                      .filter((k) => k.startsWith('fq-cloud:' + user.id + ':') && k.endsWith(':outbox'))
                      .map((k) => [k, JSON.parse(raw.getItem(k) || '{}')])
                  ),
                },
                null,
                2
              ),
            ],
            { type: 'application/json' }
          )
        );
        a.href = u;
        a.download = '云端未同步草稿.json';
        a.click();
        setTimeout(() => URL.revokeObjectURL(u), 1000);
      };

      // Conflicts
      const errs = dialog.querySelector('[data-errors]');
      for (const [k, p] of Object.entries(pending).filter(([, p]) => p.conflict)) {
        const item = document.createElement('div');
        item.className = 'card';
        item.style.background = '#fbeaea';
        item.innerHTML = `冲突：<b>${esc(p.tool + ' / ' + p.id)}</b> <button data-copy>另存为副本</button> <button data-server>使用云端版本</button>`;
        errs.append(item);
        item.querySelector('[data-copy]').onclick = () =>
          run(async () => {
            if (p.tool === 'prefs') throw Error('设置冲突请先下载本机草稿，再使用云端设置。');
            const id = crypto.randomUUID();
            const data = { ...p.data, id };
            queue(p.tool, id, data);
            delete pending[k];
            blocked = Object.values(pending).some((x) => x.conflict);
            persist();
            C.navigating = true;
            while (busy) await new Promise((r) => setTimeout(r, 25));
            await flush();
            if (Object.values(pending).some((x) => !x.conflict)) {
              C.navigating = false;
              throw Error('副本尚未同步，请重试');
            }
            reload();
          });
        item.querySelector('[data-server]').onclick = () => {
          if (confirm('放弃这项本机未同步修改，重新读取云端版本？建议先下载草稿。')) {
            delete pending[k];
            blocked = Object.values(pending).some((x) => x.conflict);
            persist();
            reload();
          }
        };
      }

      // Members & permissions
      const members = dialog.querySelector('[data-members]');
      if (canManageMembers) {
        const hint =
          space === sharedId
            ? '默认所有编辑可读写「共享办公区」；可在此针对特定同事设置单独的「只读」或「可编辑」覆盖权限。'
            : '可将同事加入此空间，分别授权「只读」或「可编辑」。';
        members.innerHTML = `<h4>空间成员权限</h4><p class="muted" style="margin:0 0 6px">${hint}</p>
          <div class="row"><input data-login placeholder="同事的登录账号"><select data-permission><option value="write">可编辑</option><option value="read">只读</option></select><button data-add>授权 / 更新</button></div>
          <div data-list class="muted">读取中…</div>`;
        members.querySelector('[data-add]').onclick = () =>
          run(async () => {
            await api('members?space=' + encodeURIComponent(space), {
              method: 'POST',
              body: JSON.stringify({
                login: members.querySelector('[data-login]').value,
                permission: members.querySelector('[data-permission]').value,
              }),
            });
            notice('成员权限已更新');
            render();
          });
        api('members?space=' + encodeURIComponent(space))
          .then((r) => r.json())
          .then((r) => {
            const list = members.querySelector('[data-list]');
            if (!r.members.length) {
              list.textContent = space === sharedId ? '暂无单独权限覆盖。' : '暂未邀请其他成员（仅所有者与管理员可见）。';
              return;
            }
            list.innerHTML = '';
            for (const m of r.members) {
              const p = document.createElement('div');
              p.className = 'row';
              p.innerHTML = `<span><b>${esc(m.login)}</b>${m.name ? '（' + esc(m.name) + '）' : ''} · ${esc(permLabel(m.permission))}</span>`;
              const b = document.createElement('button');
              b.textContent = '移除';
              b.onclick = () =>
                run(async () => {
                  await api('members?space=' + encodeURIComponent(space), {
                    method: 'DELETE',
                    body: JSON.stringify({ login: m.login }),
                  });
                  render();
                });
              p.append(b);
              list.append(p);
            }
          })
          .catch((e) => {
            members.querySelector('[data-list]').textContent = e.message;
          });
      }

      // Docs list
      const list = dialog.querySelector('[data-docs]');
      const docRows = [...rows.values()]
        .filter((r) => r.tool === tool)
        .sort((a, b) => (b.updated || 0) - (a.updated || 0));
      if (!docRows.length) {
        list.innerHTML = '<p class="muted">当前空间还没有文档。</p>';
      } else {
        for (const r of docRows) {
          const line = document.createElement('div');
          line.className = 'doc-row';
          const title = r.data.student?.name || r.data.meta?.title || r.data.title || r.data.fields?.student || r.data.name || r.id;
          const infoEl = document.createElement('div');
          infoEl.innerHTML = `${r.deleted ? '<span style="color:#9b2f2f">[已删除] </span>' : ''}<b>${esc(title)}</b> <span class="muted">· v${r.version}</span>`;
          const acts = document.createElement('div');
          acts.className = 'row';
          acts.style.margin = '0';

          if (!r.deleted && copyTarget && targetCanWrite) {
            const cpBtn = document.createElement('button');
            cpBtn.textContent = copyLabel;
            cpBtn.onclick = () =>
              run(async () => {
                const res = await C.copyDoc(r.id, copyTarget);
                notice(`已${copyLabel}（含 ${res.copiedAssets} 个素材）`);
              });
            acts.append(cpBtn);
          }

          const histBtn = document.createElement('button');
          histBtn.textContent = '历史与恢复';
          histBtn.disabled = !canEdit;
          histBtn.onclick = () =>
            run(async () => {
              const history = await (await api('versions' + suffix(r.tool, r.id))).json();
              const number = prompt(
                '版本记录：\n' +
                  history.versions
                    .map(
                      (v) =>
                        'v' +
                        v.version +
                        (v.deleted ? '（删除）' : '') +
                        ' · ' +
                        new Date(v.updated).toLocaleString() +
                        ' · ' +
                        (v.author || '账号#' + v.by_user)
                    )
                    .join('\n') +
                  '\n\n输入要恢复的版本号（数字）；取消可返回：'
              );
              if (!number) return;
              const v = await (
                await api('version' + suffix(r.tool, r.id) + '&version=' + encodeURIComponent(number.replace(/^v/i, '')))
              ).json();
              if (!confirm('将该版本恢复为新的最新版本？当前版本仍会保留在历史记录中。')) return;
              await C.flush();
              await api('doc' + suffix(r.tool, r.id), {
                method: 'PUT',
                body: JSON.stringify({ base: rows.get(key(r.tool, r.id)).version, data: v.data }),
              });
              reload();
            });
          acts.append(histBtn);

          if (r.deleted && canEdit) {
            const restoreBtn = document.createElement('button');
            restoreBtn.textContent = '恢复';
            restoreBtn.onclick = () =>
              run(async () => {
                await C.flush();
                await api('doc' + suffix(r.tool, r.id), {
                  method: 'PUT',
                  body: JSON.stringify({ base: rows.get(key(r.tool, r.id)).version, data: r.data }),
                });
                reload();
              });
            acts.append(restoreBtn);
          }

          line.append(infoEl, acts);
          list.append(line);
        }
      }
    };

    render();
    dialog.showModal();
  };

  function captureAndFlush(useKeepalive = false) {
    if (!space || C.navigating || permission === 'read') return;
    if (C.capture) {
      try {
        C.capture();
      } catch (_) {}
    }
    clearTimeout(timer);
    flush(useKeepalive);
  }

  // Periodic background auto-save capture + remote update check
  setInterval(async () => {
    if (!space || document.hidden || C.navigating) return;
    if (permission !== 'read' && C.capture) {
      try {
        C.capture();
      } catch (_) {}
    }
    if (Object.values(pending).some((x) => !x.conflict)) {
      flush(false);
      return;
    }
    if (busy || Object.keys(pending).length) return;
    try {
      const stamp = await (await api('stamp' + suffix(tool))).json();
      const known = [...rows.values()].filter((r) => r.tool === tool);
      if (stamp.n !== known.length || stamp.v !== known.reduce((n, r) => n + r.version, 0)) {
        notice('此空间有新的云端更新，点击刷新查看（未同步修改不会被覆盖）');
        const n = document.getElementById('fq-cloud-status');
        if (n) {
          n.onclick = () => {
            if (Object.keys(pending).length) {
              C.manage();
              return;
            }
            if (confirm('刷新读取云端最新资料？')) reload();
          };
        }
      }
    } catch (_) {}
  }, 15000);

  window.addEventListener('online', () => flush(false));
  window.addEventListener('pagehide', () => captureAndFlush(true));
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) captureAndFlush(true);
  });
  window.addEventListener('beforeunload', (e) => {
    if (C.navigating || !space || permission === 'read') return;
    if (C.capture) {
      try {
        C.capture();
      } catch (_) {}
    }
    const unsynced = Object.values(pending).filter((x) => !x.conflict);
    if (!unsynced.length) return;
    flush(true);
    const totalBytes = unsynced.reduce((n, x) => n + JSON.stringify(x.data || {}).length, 0);
    if (busy || totalBytes >= 55000) {
      e.preventDefault();
      e.returnValue = '';
    }
  });

  document.addEventListener('DOMContentLoaded', () => {
    const e = document.querySelector('.brand-s') || document.querySelector('.brand');
    if (e) {
      e.title = '点击手动切换共享办公区 / 个人工作空间、管理历史版本与权限';
      e.tabIndex = 0;
      e.setAttribute('role', 'button');
      e.onclick = () => C.manage();
      e.onkeydown = (x) => {
        if (x.key === 'Enter' || x.key === ' ') C.manage();
      };
    }
    const savedEl = document.getElementById('saved');
    if (savedEl) {
      new MutationObserver(() => {
        if (!prefix || updatingStatus) return;
        if (savedEl.textContent !== lastSavedDomText) status();
      }).observe(savedEl, { childList: true, characterData: true, subtree: true });
    }
    const b = document.getElementById('fq-save-offer');
    if (b) {
      b.onclick = async () => {
        try {
          await C.flush();
          notice('已保存到「' + C.spaceLabel() + '」');
        } catch (err) {
          notice(err.message);
        }
      };
      C.ready.then(() => (b.disabled = C.permission === 'read'));
    }
  });

  C.ready.then(() => {
    if (C.permission !== 'read') return;
    let lockRaf = 0;
    const lock = () => {
      lockRaf = 0;
      for (const e of document.querySelectorAll(
        '#editor input,#editor textarea,#editor select,#editor button,[data-act="modalSave"],[data-act="modalLib"],[data-act="modalNew"],[data-act="saveCloud"]'
      )) {
        if (!e.disabled) e.disabled = true;
      }
    };
    lock();
    new MutationObserver(() => {
      if (!lockRaf) lockRaf = requestAnimationFrame(lock);
    }).observe(document.body, { childList: true, subtree: true });
  });
})();
