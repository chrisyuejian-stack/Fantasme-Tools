/* 枫琴申请工作站 (/platform) · 交互与叙事滚屏脚本 */
(function () {
  'use strict';

  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  /* 1. 顶部阅读进度线 + 底层环境光晕轻视差 */
  var bar = $('#fawProgress');
  var halos = $$('[data-faw-parallax]');
  var ticking = false;
  function onScroll() {
    ticking = false;
    if (bar) {
      var max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      var pct = Math.min(100, Math.max(0, (window.scrollY / max) * 100));
      bar.style.width = pct.toFixed(1) + '%';
    }
    var y = window.scrollY;
    halos.forEach(function (el) {
      var k = parseFloat(el.getAttribute('data-faw-parallax')) || 0;
      var dy = Math.max(-64, Math.min(64, y * k));
      el.style.transform = 'translate3d(0,' + dy.toFixed(1) + 'px,0)';
    });
  }
  window.addEventListener('scroll', function () {
    if (!ticking) {
      ticking = true;
      requestAnimationFrame(onScroll);
    }
  }, { passive: true });
  onScroll();

  /* 2. 滚屏逐层渐显 */
  var reveals = $$('.faw-reveal');
  if ('IntersectionObserver' in window) {
    var ro = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) {
          en.target.classList.add('is-in');
          ro.unobserve(en.target);
        }
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -32px 0px' });
    reveals.forEach(function (el) { ro.observe(el); });
  } else {
    reveals.forEach(function (el) { el.classList.add('is-in'); });
  }

  /* 3. 四乐章吸顶叙事舞台联动 */
  var chaps = $$('[data-faw-chap]');
  var scenes = $$('[data-faw-scene]');
  var docks = $$('[data-faw-dock]');
  var dots = $$('[data-faw-dot]');

  function setAct(idx) {
    chaps.forEach(function (c, i) { c.classList.toggle('is-active', i === idx); });
    scenes.forEach(function (s, i) { s.classList.toggle('is-active', i === idx); });
    docks.forEach(function (d, i) { d.classList.toggle('is-active', i === idx); });
    dots.forEach(function (d, i) { d.classList.toggle('is-active', i === idx); });
  }

  if (chaps.length && 'IntersectionObserver' in window) {
    var so = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) {
          setAct(Number(en.target.getAttribute('data-faw-chap')) || 0);
        }
      });
    }, { rootMargin: '-34% 0px -42% 0px', threshold: 0.1 });
    chaps.forEach(function (c) {
      so.observe(c);
      c.addEventListener('click', function () {
        setAct(Number(c.getAttribute('data-faw-chap')) || 0);
      });
    });
  }
  dots.forEach(function (d) {
    d.addEventListener('click', function () {
      setAct(Number(d.getAttribute('data-faw-dot')) || 0);
    });
  });

  /* 4. 四视角工作台切换 */
  var META = {
    student: {
      url: 'apply.fantasmearts.com / student / my-applications',
      role: '林同学 · 2027 Fall',
      av: '林', name: '林同学', sub: '2027 Fall · 古典钢琴',
      nav: [
        { t: '我的申请', n: '5', on: true },
        { t: '基础信息' },
        { t: '我的文书' },
        { t: '录取回信', n: '3', sage: true }
      ]
    },
    advisor: {
      url: 'apply.fantasmearts.com / advisor / tasks',
      role: '李老师 · 申请顾问',
      av: '李', name: '李老师', sub: '申请顾问 · 音乐留学部',
      nav: [
        { t: '工作台' },
        { t: '在读学员', n: '12', on: true },
        { t: '近期事项', n: '11' },
        { t: '文书定稿' }
      ]
    },
    library: {
      url: 'apply.fantasmearts.com / library / requirements',
      role: '院校资料 · 官网出处',
      av: '库', name: '院校资料库', sub: '中英原文 · 持续核对',
      nav: [
        { t: '英国院校', n: '9', on: true },
        { t: '美国院校', n: '25' },
        { t: '预审截止日' },
        { t: '原文检索' }
      ]
    },
    offers: {
      url: 'apply.fantasmearts.com / student / offers',
      role: '林同学 · 录取回信',
      av: '林', name: '林同学', sub: '回信对比与入学去向',
      nav: [
        { t: '我的申请', n: '5' },
        { t: '基础信息' },
        { t: '我的文书' },
        { t: '录取回信', n: '3', on: true, sage: true }
      ]
    }
  };

  $$('[data-faw-tab]').forEach(function (tab) {
    tab.addEventListener('click', function () {
      var key = tab.getAttribute('data-faw-tab');
      $$('[data-faw-tab]').forEach(function (t) {
        var active = t === tab;
        t.classList.toggle('is-active', active);
        t.setAttribute('aria-selected', active ? 'true' : 'false');
      });
      $$('[data-faw-view]').forEach(function (v) {
        v.classList.toggle('is-active', v.getAttribute('data-faw-view') === key);
      });
      var m = META[key];
      if (!m) return;
      if ($('#fawWinUrl')) $('#fawWinUrl').textContent = m.url;
      if ($('#fawWinRole')) $('#fawWinRole').textContent = m.role;
      if ($('#fawSbAv')) $('#fawSbAv').textContent = m.av;
      if ($('#fawSbName')) $('#fawSbName').textContent = m.name;
      if ($('#fawSbSub')) $('#fawSbSub').textContent = m.sub;
      if ($('#fawSbNav')) {
        $('#fawSbNav').innerHTML = m.nav.map(function (it) {
          return '<div class="faw-sb-item' + (it.on ? ' is-on' : '') + '"><span>' + it.t + '</span>' +
            (it.n ? '<span class="faw-sb-num' + (it.sage ? ' sage' : '') + '">' + it.n + '</span>' : '') + '</div>';
        }).join('');
      }
    });
  });

  /* 5. 学生端文书在线确认交互演示 */
  var docBtn = $('#fawDocBtn');
  var docBar = $('#fawDocBar');
  var docTitle = $('#fawDocTitle');
  var confirmed = false;
  if (docBtn && docBar && docTitle) {
    docBtn.addEventListener('click', function () {
      confirmed = !confirmed;
      docBar.classList.toggle('is-done', confirmed);
      docTitle.textContent = confirmed ? '已确认定稿，顾问已收到通知' : '一份文书等待你过目';
      docBtn.textContent = confirmed ? '✓ 已定稿' : '确认定稿';
    });
  }

  /* 6. 顾问端流程提醒切换 */
  $$('.faw-issue').forEach(function (btn) {
    btn.addEventListener('click', function () {
      $$('.faw-issue').forEach(function (x) { x.classList.remove('is-on'); });
      btn.classList.add('is-on');
    });
  });

  /* 7. 院校资料库英/美切换 */
  $$('[data-faw-req]').forEach(function (chip) {
    chip.addEventListener('click', function () {
      var uk = chip.getAttribute('data-faw-req') === 'uk';
      $$('[data-faw-req]').forEach(function (c) { c.classList.toggle('is-on', c === chip); });
      if ($('#fawReqUk')) $('#fawReqUk').hidden = !uk;
      if ($('#fawReqUs')) $('#fawReqUs').hidden = uk;
    });
  });

  /* 8. 录取去向交互选定 */
  var ocards = $$('[data-faw-offer]');
  var firmBadge = $('#fawFirmBadge');
  ocards.forEach(function (card) {
    var btn = $('.faw-firm-btn', card);
    if (!btn) return;
    btn.addEventListener('click', function () {
      ocards.forEach(function (c) {
        c.classList.remove('is-firm');
        var b = $('.faw-firm-btn', c);
        if (b) b.textContent = '定为入学去向';
      });
      card.classList.add('is-firm');
      btn.textContent = '✓ 已定为入学去向';
      if (firmBadge) firmBadge.textContent = '✓ 已选定：' + card.getAttribute('data-faw-offer');
    });
  });
})();
