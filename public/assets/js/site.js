/* 枫琴国际艺术 官网 · 前台脚本
   读取后台配置（/api/config），控制首屏视频、区块显示、系统链接、表单提交等。 */
(function () {
  'use strict';

  var DEFAULTS = {
    announcement: '2027 Fall 申请季进行中',
    links: { assessment: 'https://selftest.fantasmearts.com', application: 'https://apply.fantasmearts.com/login', academic: 'https://edu.fantasmearts.com/login' },
    hero: {
      first: 'platform',
      platform: { enabled: true, video: '', poster: '' },
      assess: { enabled: true, image: '' }
    },
    platformVideo: { src: '', poster: '' },
    platformImages: { act1: '', act2: '', act3: '', act4: '', scene1: '', scene2: '', ctaBg: '' },
    blocks: { stats: true, majors: true, offers: true, partners: true, events: true, faculty: false, tools: true, contact: true }
  };

  function merge(base, extra) {
    if (!extra || typeof extra !== 'object') return base;
    var out = Array.isArray(base) ? base.slice() : Object.assign({}, base);
    Object.keys(extra).forEach(function (k) {
      var v = extra[k];
      if (v && typeof v === 'object' && !Array.isArray(v) && base && typeof base[k] === 'object') out[k] = merge(base[k], v);
      else if (v !== undefined && v !== null) out[k] = v;
    });
    return out;
  }
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

  /* ---------- 导航 ---------- */
  function initNav() {
    var page = document.body.getAttribute('data-page');
    $$('[data-nav]').forEach(function (a) { if (a.getAttribute('data-nav') === page) a.setAttribute('aria-current', 'page'); });
    $$('.fq-nav').forEach(function (nav) {
      var btn = $('.fq-burger', nav);
      if (!btn) return;
      btn.addEventListener('click', function () {
        var open = nav.classList.toggle('is-open');
        btn.setAttribute('aria-expanded', open ? 'true' : 'false');
        btn.setAttribute('aria-label', open ? '关闭菜单' : '打开菜单');
      });
      $$('.fq-menu a', nav).forEach(function (a) {
        a.addEventListener('click', function () { nav.classList.remove('is-open'); btn.setAttribute('aria-expanded', 'false'); });
      });
    });
  }

  /* Start the existing login form immediately, independently of website settings. */
  var loginFrame=document.getElementById('fq-login-frame');
  var loginOrigin=loginFrame?new URL(loginFrame.src || DEFAULTS.links.application,location.origin).origin:null;
  if(loginFrame) window.addEventListener('message',function(event){
    if(event.source!==loginFrame.contentWindow||event.origin!==loginOrigin||!event.data)return;
    if(event.data.type==='fq-login-height'&&Number.isFinite(event.data.height)) loginFrame.style.height=Math.min(1300,Math.max(350,event.data.height))+'px';
    if(event.data.type==='fq-login-success')location.assign(loginOrigin+'/');
  });
  /* ---------- 配置应用 ---------- */
  function applyLinks(cfg) {
    if(loginFrame) {
      var login;
      try{login=new URL((cfg.links&&cfg.links.application)||DEFAULTS.links.application,location.origin);}catch(err){login=new URL(DEFAULTS.links.application);}
      if(!/^https?:$/.test(login.protocol)||login.pathname.indexOf('/portal')===0)login=new URL(DEFAULTS.links.application);
      loginOrigin=login.origin;
      var loginURL=loginOrigin+'/embed-login';
      // Do not reload the frame after a slow config response or erase typed input.
      if(loginFrame.src!==loginURL)loginFrame.src=loginURL;
    }

    $$('[data-link]').forEach(function (a) {
      var key = a.getAttribute('data-link');
      var url = cfg.links && cfg.links[key];
      if (key === 'application' || key === 'academic') {
        try { var target = new URL(url || DEFAULTS.links[key],location.origin);
          if(target.pathname.indexOf('/portal')===0) target=new URL(DEFAULTS.links[key]);
          if(target.pathname==='/' || target.pathname==='/index.html') target.pathname='/login';
          url=target.href;
        } catch(err) { url=DEFAULTS.links[key]; }
      }
      if (url) {
        a.setAttribute('href', url);
        if (/^https?:/i.test(url) && url.indexOf(location.host) === -1) a.setAttribute('rel', 'noopener');
      } else if (a.hasAttribute('data-link-missing')) {
        a.addEventListener('click', function (e) {
          e.preventDefault();
          var box = $('[data-portal-msg]');
          if (box) { box.textContent = a.getAttribute('data-link-missing'); box.scrollIntoView({ block: 'center' }); }
        });
      }
    });
  }
  function applyBlocks(cfg) {
    $$('[data-block]').forEach(function (el) {
      var key = el.getAttribute('data-block');
      var on = cfg.blocks ? cfg.blocks[key] : undefined;
      if (on === undefined) on = DEFAULTS.blocks[key];
      el.hidden = on === false;
    });
  }
  function applyText(cfg) {
    $$('[data-cfg-text]').forEach(function (el) {
      var v = cfg[el.getAttribute('data-cfg-text')];
      if (typeof v === 'string' && v.trim()) el.textContent = v;
    });
  }

  /* ---------- 首屏 ---------- */
  var heroVideo = null;
  function slowNetwork() {
    var c = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
    if (!c) return false;
    return !!c.saveData || /(^|-)2g$/.test(c.effectiveType || '');
  }
  function initHero(cfg) {
    var hero = $('[data-hero]');
    if (!hero) return;
    var h = cfg.hero || {};
    var enabled = {
      platform: !(h.platform && h.platform.enabled === false),
      assess: !(h.assess && h.assess.enabled === false)
    };
    if (!enabled.platform && !enabled.assess) enabled.platform = true;
    var tabs = $$('[data-slide-tab]', hero);
    tabs.forEach(function (t) { t.hidden = !enabled[t.getAttribute('data-slide-tab')]; });
    var tabsBox = $('.fq-tabs', hero);
    if (tabsBox) tabsBox.hidden = !(enabled.platform && enabled.assess);

    if (h.platform && h.platform.poster) { var p = $('[data-hero-poster]', hero); if (p) p.src = h.platform.poster; }
    if (h.assess && h.assess.image) {
      var bg = $('[data-slide="assess"] img', hero); if (bg) bg.src = h.assess.image;
    }

    function show(id) {
      $$('[data-slide]', hero).forEach(function (el) { el.hidden = el.getAttribute('data-slide') !== id; });
      tabs.forEach(function (t) { t.setAttribute('aria-pressed', t.getAttribute('data-slide-tab') === id ? 'true' : 'false'); });
      if (heroVideo) {
        if (id === 'platform' && heroVideo.ready && !heroVideo.userPaused && !heroVideo.completed) heroVideo.el.play().catch(function () {});
        else heroVideo.el.pause();
      }
    }
    tabs.forEach(function (t) { t.addEventListener('click', function () { show(t.getAttribute('data-slide-tab')); }); });
    var first = h.first === 'assess' && enabled.assess ? 'assess' : (enabled.platform ? 'platform' : 'assess');
    show(first);

    var src = h.platform && h.platform.video;
    if (src && enabled.platform) loadHeroVideo(hero, src);
  }

  function loadHeroVideo(hero, src) {
    var host = $('[data-hero-video]', hero);
    if (!host) return;
    if (slowNetwork()) return; // 省流模式或 2G：只显示首图
    var chip = $('[data-video-chip]', host);
    var chipText = $('[data-video-chip-text]', host);
    var ctrls = $('[data-video-ctrls]', host);
    var toggle = $('[data-video-toggle]', host);
    var mute = $('[data-video-mute]', host);
    if (chip) chip.hidden = false;

    var v = document.createElement('video');
    v.muted = true; v.defaultMuted = true; v.setAttribute('muted', '');
    v.playsInline = true; v.setAttribute('playsinline', ''); v.setAttribute('webkit-playsinline', '');
    v.loop = false; v.preload = 'auto';
    v.setAttribute('aria-label', '申请管理系统学生端介绍视频');
    var poster = $('[data-hero-poster]', host);
    host.insertBefore(v, poster ? poster.nextSibling : host.firstChild);
    heroVideo = { el: v, ready: false, userPaused: false, completed: false };

    var started = false;
    var giveUp = setTimeout(function () {
      if (started) return;
      // 网络太慢：保留首图，停止下载
      v.removeAttribute('src'); v.load(); v.remove(); heroVideo = null;
      if (chip) chip.hidden = true;
    }, 15000);

    function start() {
      if (started) return;
      started = true; clearTimeout(giveUp);
      heroVideo.ready = true;
      var slide = host.closest('[data-slide]');
      if (slide && slide.hidden) { if (chip) chip.hidden = true; if (ctrls) ctrls.hidden = false; return; }
      v.play().then(function () {
        host.classList.add('is-playing'); hero.classList.add('is-video-playing');
        if (chip) chip.hidden = true; if (ctrls) ctrls.hidden = false;
      }).catch(function () {
        // 浏览器禁止自动播放：保留首图，提供播放按钮
        if (chipText) chipText.textContent = '点击播放系统介绍视频';
        if (chip) { chip.style.cursor = 'pointer'; chip.addEventListener('click', function () { v.play().then(function () { host.classList.add('is-playing'); hero.classList.add('is-video-playing'); chip.hidden = true; if (ctrls) ctrls.hidden = false; }); }, { once: true }); }
        var dot = chip && $('.fq-pulse', chip); if (dot) dot.classList.remove('fq-pulse');
      });
    }
    v.addEventListener('playing',function(){
      if(!heroVideo || heroVideo.completed) return;
      host.classList.add('is-playing'); hero.classList.add('is-video-playing');
    });
    v.addEventListener('ended',function(){
      if(heroVideo) {heroVideo.completed=true;heroVideo.userPaused=true;}
      host.classList.remove('is-playing'); hero.classList.remove('is-video-playing');
      if(ctrls) ctrls.hidden=true; if(chip) chip.hidden=true;
    });
    v.addEventListener('canplaythrough', start, { once: true });
    v.addEventListener('error', function () { clearTimeout(giveUp); v.remove(); heroVideo = null; if (chip) chip.hidden = true; });
    v.src = src;
    v.load();

    if (toggle) toggle.addEventListener('click', function () {
      if (v.paused) { v.play(); heroVideo && (heroVideo.userPaused = false); setToggle(false); }
      else { v.pause(); heroVideo && (heroVideo.userPaused = true); setToggle(true); }
    });
    function setToggle(paused) {
      toggle.setAttribute('aria-label', paused ? '播放视频' : '暂停视频');
      toggle.innerHTML = paused
        ? '<svg width="13" height="13" viewBox="0 0 24 24" fill="#FFFFFF" aria-hidden="true"><path d="M7 4v16l13-8z"/></svg>'
        : '<svg width="12" height="12" viewBox="0 0 14 14" fill="#FFFFFF" aria-hidden="true"><rect x="2" y="1" width="3.5" height="12" rx="1"/><rect x="8.5" y="1" width="3.5" height="12" rx="1"/></svg>';
    }
    if (mute) mute.addEventListener('click', function () {
      v.muted = !v.muted;
      mute.setAttribute('aria-label', v.muted ? '开启声音' : '关闭声音');
      mute.innerHTML = v.muted
        ? '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" stroke-width="1.8" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9z"/><path d="M17 9l4 6M21 9l-4 6"/></svg>'
        : '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" stroke-width="1.8" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/></svg>';
    });
    document.addEventListener('visibilitychange', function () {
      if (!heroVideo || !heroVideo.ready) return;
      if (document.hidden) v.pause();
      else if (!heroVideo.userPaused && !heroVideo.completed && !(host.closest('[data-slide]') || {}).hidden) v.play().catch(function () {});
    });
  }

  /* ---------- 申请工作站页 · 介绍视频与可替换配图 ---------- */
  function applyPlatformImages(cfg) {
    var imgs = (cfg && cfg.platformImages) || {};
    $$('img[data-platform-img]').forEach(function (im) {
      if (!im.getAttribute('data-default-src')) im.setAttribute('data-default-src', im.getAttribute('src') || '');
      var key = im.getAttribute('data-platform-img');
      var next = (imgs[key] && String(imgs[key]).trim()) || im.getAttribute('data-default-src') || '';
      if (next && im.getAttribute('src') !== next) im.setAttribute('src', next);
    });
  }

  function initPlatformVideo(cfg) {
    var box = $('[data-platform-video]');
    if (!box) return;
    var src = (cfg.platformVideo && cfg.platformVideo.src) || (cfg.hero && cfg.hero.platform && cfg.hero.platform.video) || '';
    var poster = (cfg.platformVideo && cfg.platformVideo.poster) || '';
    var badge = $('[data-video-badge]', box);
    var btn = $('[data-play]', box);
    var img = box.querySelector('img');
    if (img) {
      if (!img.getAttribute('data-default-src')) img.setAttribute('data-default-src', img.getAttribute('src') || '');
      var nextPoster = poster || img.getAttribute('data-default-src') || '';
      if (nextPoster && img.getAttribute('src') !== nextPoster) img.setAttribute('src', nextPoster);
    }
    box._fqVideoSrc = src;
    if (!src) {
      if (btn) { btn.setAttribute('aria-label', '系统介绍视频即将上线'); btn.style.opacity = '.55'; }
      if (badge) badge.textContent = '视频即将上线';
      box.style.cursor = '';
      return;
    }
    if (btn) { btn.setAttribute('aria-label', '播放系统介绍视频'); btn.style.opacity = '1'; }
    if (badge) badge.textContent = '点击播放 · 有声';
    box.style.cursor = 'pointer';
    if (box._fqVideoBound) return;
    box._fqVideoBound = true;
    function play(e) {
      if (!box._fqVideoSrc) return;
      if (e) e.preventDefault();
      if (box.querySelector('video')) return;
      var v = document.createElement('video');
      v.src = box._fqVideoSrc; v.controls = true; v.autoplay = true; v.playsInline = true; v.setAttribute('playsinline', '');
      v.setAttribute('aria-label', '枫琴申请工作站介绍视频');
      v.loop = false;
      v.addEventListener('ended', function () { v.remove(); if (badge) badge.textContent = '重新播放'; });
      box.appendChild(v);
      v.play().catch(function () {});
    }
    box.addEventListener('click', play);
  }

  /* ---------- 线索表单（site-2.0：来源追踪、防机器人、联系方式校验、意向校区） ---------- */
  var T0 = Date.now();
  var FIRST = (function () {
    var k = 'fq-first-touch', v = null;
    try { v = JSON.parse(sessionStorage.getItem(k) || 'null'); } catch (e) {}
    if (!v) {
      var q = new URLSearchParams(location.search), utm = {};
      ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content'].forEach(function (x) { if (q.get(x)) utm[x] = q.get(x).slice(0, 80); });
      var ref = '';
      try { if (document.referrer && new URL(document.referrer).host !== location.host) ref = document.referrer.slice(0, 200); } catch (e) {}
      v = { utm: utm, landing: (location.pathname + location.search).slice(0, 200), referrer: ref };
      try { sessionStorage.setItem(k, JSON.stringify(v)); } catch (e) {}
    }
    return v;
  })();
  function contactOk(c) {
    var d = c.replace(/[\s-]/g, '');
    return /^1[3-9]\d{9}$/.test(d) || /^\+?\d{7,15}$/.test(d) || /^[A-Za-z][-_A-Za-z0-9]{5,19}$/.test(c) || /^[^\s@]+@[^\s@]+\.[A-Za-z]{2,}$/.test(c) || /^[A-Za-z0-9_-]{6,30}$/.test(c);
  }
  function initForms() {
    $$('[data-lead-form]').forEach(function (form) {
      var msg = $('[data-lead-msg]', form);
      form.addEventListener('submit', function (e) {
        e.preventDefault();
        var fd = new FormData(form);
        var data = {};
        fd.forEach(function (v, k) { data[k] = String(v).trim(); });
        if (!data.name || !data.contact) { if (msg) msg.textContent = '请填写姓名和联系方式。'; return; }
        if (!contactOk(data.contact)) { if (msg) msg.textContent = '请填写正确的手机号或微信号，方便顾问联系你。'; var ci = form.querySelector('[name="contact"]'); if (ci) ci.focus(); return; }
        if (data.purpose) { data.question = data.purpose + (data.question ? '；' + data.question : ''); delete data.purpose; }
        data.source = form.getAttribute('data-source') || document.title;
        data.page = location.pathname;
        data.t = Date.now() - T0;
        data.utm = FIRST.utm; data.landing = FIRST.landing; data.referrer = FIRST.referrer;
        var btn = form.querySelector('button[type="submit"]');
        if (btn) btn.disabled = true;
        if (msg) msg.textContent = '正在提交……';
        fetch('/api/leads', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data) })
          .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) { var er = new Error(j.error || 'fail'); er.show = r.status === 400 || r.status === 429; throw er; } return j; }); })
          .then(function () {
            form.reset(); fillCampusSelects();
            if (msg) msg.textContent = form.getAttribute('data-success') || '已收到！顾问会尽快通过电话或微信与你联系，并发送白皮书与宣传册。';
          })
          .catch(function (er) {
            if (msg) msg.textContent = er.show ? er.message : '提交没有成功，请稍后再试，或直接致电 +86 153-1797-9535。';
          })
          .then(function () { if (btn) btn.disabled = false; });
      });
    });
  }
  /* 意向校区：选项来自后台“校区管理”（筹备中的校区标注出来） */
  var campusList = null;
  function fillCampusSelects() {
    if (!campusList) return;
    $$('select[data-campus-select]').forEach(function (sel) {
      var cur = sel.value, keepBlank = sel.querySelector('option[value=""]');
      var html = (keepBlank ? '<option value="">' + keepBlank.textContent + '</option>' : '') + campusList.map(function (c) { return '<option value="' + c.id + '">' + c.short + (c.status === 'soon' ? '（筹备中）' : '') + '</option>'; }).join('');
      sel.innerHTML = html;
      if (cur && sel.querySelector('option[value="' + cur + '"]')) sel.value = cur;
    });
  }
  function initCampus() {
    if ($$('select[data-campus-select]').length) fetch('/api/campuses').then(function (r) { return r.ok ? r.json() : null; }).then(function (j) { if (j && j.list) { campusList = j.list; fillCampusSelects(); } }).catch(function () {});
    document.addEventListener('click', function (e) {
      var a = e.target.closest('[data-campus-pick]'); if (!a) return;
      var sel = $('#visit select[name="campus"]'); if (sel) sel.value = a.getAttribute('data-campus-pick');
    });
  }
  /* 手机端底部咨询条 */
  function initMobileBar() {
    var page = document.body.getAttribute('data-page');
    if (!page || page === 'portal' || document.body.hasAttribute('data-selftest')) return;
    var target = $('#visit') ? '#visit' : ($('#contact') ? '#contact' : '/#contact');
    var bar = document.createElement('div');
    bar.className = 'fq-mbar';
    bar.innerHTML = '<button type="button" data-qr-pop>添加企业微信</button><a href="' + target + '" class="on">预约规划</a>';
    document.body.appendChild(bar);
    document.body.classList.add('has-mbar');
    var form = $('[data-lead-form]');
    if (form && 'IntersectionObserver' in window) new IntersectionObserver(function (es) { bar.classList.toggle('hide', es[0].isIntersecting); }).observe(form);
  }

  /* ---------- 录取案例页 ---------- */
  function initOffers() {
    var grid = $('[data-offer-grid]');
    if (!grid) return;
    var chips = $$('[data-filter]');
    var count = $('[data-offer-count]');
    function apply(f) {
      var n = 0;
      $$('[data-offer]', grid).forEach(function (el) {
        var ok = !f || el.getAttribute('data-group') === f || el.getAttribute('data-country') === f;
        el.hidden = !ok; if (ok) n++;
      });
      chips.forEach(function (c) { c.setAttribute('aria-pressed', c.getAttribute('data-filter') === f ? 'true' : 'false'); });
      if (count) count.textContent = n;
    }
    chips.forEach(function (c) {
      c.addEventListener('click', function () {
        var f = c.getAttribute('data-filter');
        apply(f);
        var u = new URL(location.href);
        if (f) u.searchParams.set('f', f); else u.searchParams.delete('f');
        history.replaceState(null, '', u);
      });
    });
    apply(new URLSearchParams(location.search).get('f') || '');

    var box = null;
    grid.addEventListener('click', function (e) {
      var b = e.target.closest('button[data-full]');
      if (!b) return;
      box = document.createElement('div');
      box.className = 'fq-lightbox';
      box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true');
      box.innerHTML = '<img alt=""><button type="button" aria-label="关闭">×</button>';
      box.querySelector('img').src = b.getAttribute('data-full');
      box.querySelector('img').alt = b.getAttribute('aria-label') || '';
      document.body.appendChild(box);
      var close = box.querySelector('button');
      close.focus();
      function done() { if (box) { box.remove(); box = null; b.focus(); document.removeEventListener('keydown', esc); } }
      function esc(ev) { if (ev.key === 'Escape') done(); }
      box.addEventListener('click', function (ev) { if (ev.target === box || ev.target === close) done(); });
      document.addEventListener('keydown', esc);
    });
  }

  /* ---------- 院校列表筛选 ---------- */
  function initSchools() {
    var list = $('[data-school-grid]');
    if (!list) return;
    var chips = $$('[data-school-filter]');
    chips.forEach(function (c) {
      c.addEventListener('click', function () {
        var f = c.getAttribute('data-school-filter');
        chips.forEach(function (x) { x.setAttribute('aria-pressed', x === c ? 'true' : 'false'); });
        $$('[data-country]', list).forEach(function (el) { el.hidden = !!f && el.getAttribute('data-country') !== f; });
      });
    });
  }

  /* ---------- 启动 ---------- */
  function boot(cfg) {
    applyText(cfg); applyLinks(cfg); applyBlocks(cfg); applyPlatformImages(cfg);
    if (cfg.contact && cfg.contact.qr && typeof applyQR === 'function') { QR = { qr: cfg.contact.qr, label: cfg.contact.label || QR.label }; applyQR(); }
    initHero(cfg); initPlatformVideo(cfg);
  }
  /* ---------- site-2.1：顾问企业微信二维码 ---------- */
  var QR = { qr: '/assets/img/wecom-qr.png', label: '扫码添加顾问企业微信' };
  function applyQR() {
    $$('img[data-fq-qr]').forEach(function (im) { if (im.getAttribute('src') !== QR.qr) im.setAttribute('src', QR.qr); });
    $$('[data-fq-qr-label]').forEach(function (el) { el.textContent = QR.label; });
  }
  function initQR() {
    var box = document.createElement('div');
    box.className = 'fq-qrmodal'; box.hidden = true; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', '顾问企业微信二维码');
    box.innerHTML = '<div><button type="button" aria-label="关闭">×</button><img data-fq-qr src="' + QR.qr + '" alt="枫琴顾问企业微信二维码" width="220" height="220"><b data-fq-qr-label>' + QR.label + '</b><p>留学规划、课程试听、校区参观与机构合作，<br>都可以直接和顾问沟通。<br><small>手机上可长按二维码识别</small></p></div>';
    document.body.appendChild(box);
    var last = null;
    function close() { box.hidden = true; if (last) last.focus(); }
    box.addEventListener('click', function (e) { if (e.target === box || e.target.closest('button')) close(); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !box.hidden) close(); });
    document.addEventListener('click', function (e) {
      var t = e.target.closest('[data-qr-pop]'); if (!t) return;
      e.preventDefault(); last = t; box.hidden = false; $('button', box).focus();
    });
    // 二维码地址随 /api/config 一起返回（不再单独请求）
    if (window.__fqcfgFresh) window.__fqcfgFresh.then(function (j) { if (j && j.contact && j.contact.qr) { QR = { qr: j.contact.qr, label: j.contact.label || QR.label }; applyQR(); } });
  }
  /* ---------- site-2.1：课程模块一次只展开一个；合作意向预选 ---------- */
  function initAcc() {
    $$('[data-acc]').forEach(function (acc) {
      $$('details', acc).forEach(function (d) {
        d.addEventListener('toggle', function () {
          if (!d.open) return;
          $$('details', acc).forEach(function (o) { if (o !== d) o.open = false; });
          var r = d.getBoundingClientRect(); if (r.top < 0) d.scrollIntoView({ block: 'start', behavior: 'smooth' });
        });
      });
    });
    function pick(topic) { var sel = $('[data-partner-topic]'); if (sel && topic) { for (var i = 0; i < sel.options.length; i++) if (sel.options[i].text === topic) sel.selectedIndex = i; } }
    document.addEventListener('click', function (e) { var t = e.target.closest('[data-topic]'); if (t && $('[data-partner-topic]')) pick(t.getAttribute('data-topic')); });
    try { var q = new URLSearchParams(location.search).get('topic'); if (q === 'course') pick('国际音乐综合素养课程'); } catch (e) {}
    $$('.fqp-jump a').forEach(function (a) { a.addEventListener('click', function () { $$('.fqp-jump a').forEach(function (x) { x.classList.toggle('on', x === a); }); }); });
  }

  initQR(); initAcc();
  initNav(); initForms(); initOffers(); initSchools(); initCampus(); initMobileBar();
  var done = false;
  var fallback = setTimeout(function () { if (!done) { done = true; boot(DEFAULTS); } }, 3000);
  (window.__fqcfg || fetch('/api/config').then(function (r) { return r.ok ? r.json() : {}; }))
    .catch(function () { return {}; })
    .then(function (j) { if (done) return; done = true; clearTimeout(fallback); boot(merge(DEFAULTS, j)); });
  if (window.__fqcfgFresh) {
    window.__fqcfgFresh.then(function (j) {
      if (!j || typeof j !== 'object') return;
      var fresh = merge(DEFAULTS, j);
      applyText(fresh); applyLinks(fresh); applyBlocks(fresh); applyPlatformImages(fresh); initPlatformVideo(fresh);
    }).catch(function () {});
  }
})();
