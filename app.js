/* EUCF 2026 — інтерактив лендінгу */
(function () {
  'use strict';
  var SCRIPT_URL = document.currentScript ? document.currentScript.src : location.href;

  /* Посилання, які надає оргкомітет. Порожнє значення = кнопка веде до блоку контактів. */
  var LINKS = {
    register: 'https://forms.gle/Vs5mRtGasJQqnzBX8', // Google Форма реєстрації
    pfe: 'https://nationaldayofprayer.eu/' // сайт фундації Pray for Europe
  };

  var EN = document.documentElement.lang === 'en';

  function $(sel, ctx) { return (ctx || document).querySelector(sel); }
  function $$(sel, ctx) { return Array.prototype.slice.call((ctx || document).querySelectorAll(sel)); }

  /* ---------- external links ---------- */
  $$('[data-register]').forEach(function (a) {
    if (LINKS.register) a.href = LINKS.register;
    else { a.href = '#contact'; a.removeAttribute('target'); a.removeAttribute('rel'); }
  });
  $$('[data-link="pfe"]').forEach(function (a) {
    if (LINKS.pfe) a.href = LINKS.pfe;
    else { a.href = '#partners'; a.removeAttribute('target'); a.removeAttribute('rel'); }
  });

  /* ---------- theme ---------- */
  $$('[data-theme-toggle]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var cur = document.documentElement.getAttribute('data-theme') || 'light';
      var next = cur === 'dark' ? 'light' : 'dark';
      document.documentElement.setAttribute('data-theme', next);
      try { localStorage.setItem('theme', next); } catch (e) {}
    });
  });

  /* ---------- header, active nav & drawer ---------- */
  var header = $('.header');
  var navLinks = $$('.nav a');
  var sections = navLinks.map(function (a) { return $(a.getAttribute('href')); }).filter(Boolean);
  var scrolled = false;
  function onScroll() {
    // two thresholds so the state can't flip back and forth on one pixel
    if (!scrolled && window.scrollY > 40) scrolled = true;
    else if (scrolled && window.scrollY < 8) scrolled = false;
    if (header) header.classList.toggle('is-scrolled', scrolled);
    var y = window.scrollY + 140, cur = null;
    sections.forEach(function (s) { if (s.offsetTop <= y) cur = s.id; });
    navLinks.forEach(function (a) { a.classList.toggle('is-active', a.getAttribute('href') === '#' + cur); });
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  var drawer = $('.drawer');
  var burger = $('.burger');
  function setDrawer(open) {
    if (!drawer) return;
    drawer.classList.toggle('open', open);
    if (burger) burger.setAttribute('aria-expanded', open ? 'true' : 'false');
    document.body.style.overflow = open ? 'hidden' : '';
  }
  if (burger) burger.addEventListener('click', function () { setDrawer(!drawer.classList.contains('open')); });
  $$('[data-drawer-close]').forEach(function (el) { el.addEventListener('click', function () { setDrawer(false); }); });

  /* ---------- reveal & counters ---------- */
  var io = 'IntersectionObserver' in window ? new IntersectionObserver(function (entries) {
    entries.forEach(function (en) {
      if (!en.isIntersecting) return;
      en.target.classList.add('in');
      if (en.target.hasAttribute('data-count')) countUp(en.target);
      io.unobserve(en.target);
    });
  }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' }) : null;
  // cascade cards inside one grid by their index
  $$('.gallery, .partners').forEach(function (g) {
    $$('[data-reveal]', g).forEach(function (el, i) { el.style.setProperty('--d', (i % 4) * 0.06 + 's'); });
  });
  $$('[data-reveal], [data-count]').forEach(function (el) { if (io) io.observe(el); else el.classList.add('in'); });
  function countUp(el) {
    var target = parseInt(el.getAttribute('data-count'), 10) || 0;
    var t0 = null, dur = 1400;
    function step(t) {
      if (!t0) t0 = t;
      var p = Math.min(1, (t - t0) / dur);
      el.textContent = Math.round(target * (1 - Math.pow(1 - p, 3)));
      if (p < 1) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }

  /* ---------- countdown ---------- */
  var cd = $('[data-countdown]');
  if (cd) {
    var start = new Date(cd.getAttribute('data-countdown')).getTime();
    var FORMS = EN
      ? { d: ['day', 'days'], h: ['hour', 'hours'], m: ['minute', 'minutes'], s: ['second', 'seconds'] }
      : { d: ['день', 'дні', 'днів'], h: ['година', 'години', 'годин'], m: ['хвилина', 'хвилини', 'хвилин'], s: ['секунда', 'секунди', 'секунд'] };
    function plural(n, f) {
      if (EN) return n === 1 ? f[0] : f[1];
      var a = n % 10, b = n % 100;
      if (a === 1 && b !== 11) return f[0];
      if (a >= 2 && a <= 4 && (b < 10 || b >= 20)) return f[1];
      return f[2];
    }
    var cells = {}, labels = {};
    ['d', 'h', 'm', 's'].forEach(function (k) { cells[k] = $('[data-cd="' + k + '"]', cd); labels[k] = $('[data-cd-l="' + k + '"]', cd); });
    var timer;
    function tick() {
      var left = Math.max(0, start - Date.now());
      if (!left) { cd.classList.add('is-done'); clearInterval(timer); return; }
      var s = Math.floor(left / 1000);
      var v = { d: Math.floor(s / 86400), h: Math.floor(s % 86400 / 3600), m: Math.floor(s % 3600 / 60), s: s % 60 };
      Object.keys(v).forEach(function (k) {
        var txt = k === 'd' ? String(v[k]) : String(v[k]).padStart(2, '0');
        if (cells[k].textContent !== txt) cells[k].textContent = txt;
        labels[k].textContent = plural(v[k], FORMS[k]);
      });
    }
    tick();
    timer = setInterval(tick, 1000);
  }

  /* ---------- gallery lightbox ---------- */
  var more = $('[data-gallery-more]');
  if (more) more.addEventListener('click', function () { $('[data-gallery-extra]').hidden = false; more.parentNode.hidden = true; });
  var lb = $('#lightbox');
  var items = $$('[data-gallery] [data-full]');
  var idx = 0, lastFocus = null;
  function show(i) {
    idx = (i + items.length) % items.length;
    var it = items[idx], img = $('img', lb);
    img.src = it.getAttribute('data-full');
    img.alt = $('img', it).alt;
    $('.lightbox__count', lb).textContent = (idx + 1) + ' / ' + items.length;
    // preload neighbour
    new Image().src = items[(idx + 1) % items.length].getAttribute('data-full');
  }
  function openLb(i) { lastFocus = document.activeElement; show(i); lb.classList.add('open'); document.body.style.overflow = 'hidden'; $('.lightbox__close', lb).focus(); }
  function closeLb() { lb.classList.remove('open'); document.body.style.overflow = ''; if (lastFocus) lastFocus.focus(); }
  if (lb && items.length) {
    items.forEach(function (it, i) { it.addEventListener('click', function () { openLb(i); }); });
    lb.addEventListener('click', function (e) {
      var b = e.target.closest('[data-lb]');
      if (b) { var a = b.getAttribute('data-lb'); if (a === 'close') closeLb(); else show(idx + (a === 'next' ? 1 : -1)); return; }
      if (e.target === lb) closeLb();
    });
    var tx = null;
    lb.addEventListener('touchstart', function (e) { tx = e.touches[0].clientX; }, { passive: true });
    lb.addEventListener('touchend', function (e) {
      if (tx === null) return;
      var dx = e.changedTouches[0].clientX - tx; tx = null;
      if (Math.abs(dx) > 50) show(idx + (dx < 0 ? 1 : -1));
    });
  }

  document.addEventListener('keydown', function (e) {
    if (lb && lb.classList.contains('open')) {
      if (e.key === 'Escape') closeLb();
      if (e.key === 'ArrowRight') show(idx + 1);
      if (e.key === 'ArrowLeft') show(idx - 1);
      return;
    }
    if (e.key === 'Escape') setDrawer(false);
  });

  /* ---------- contact form → e-mail (FormSubmit) ---------- */
  var form = $('#contact-form');
  if (form) {
    var err = $('.form-error', form);
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var ok = true;
      $$('.field', form).forEach(function (f) {
        var inp = $('input, textarea', f);
        if (inp.value) inp.value = inp.value.trim();
        var bad = !inp.checkValidity();
        f.classList.toggle('invalid', bad);
        if (bad) ok = false;
      });
      if (!ok) { var first = $('.invalid input, .invalid textarea', form); if (first) first.focus(); return; }

      var btn = $('button[type="submit"]', form);
      btn.classList.add('is-loading');
      err.classList.remove('show');
      var data = {};
      new FormData(form).forEach(function (v, k) { data[k] = v; });
      data._subject = 'EUCF 2026 — нове повідомлення з сайту від ' + data.name;
      data._template = 'table';
      data._replyto = data.email;
      fetch(form.getAttribute('data-endpoint'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
        body: JSON.stringify(data)
      }).then(function (r) { return r.json().then(function (j) { return { ok: r.ok, j: j }; }); })
        .then(function (res) {
          if (!res.ok || String(res.j.success) === 'false') throw new Error(res.j.message || 'send failed');
          form.innerHTML = '<div class="sent"><div class="sent__ico"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12l5 5L20 7"/></svg></div>' +
            (EN ? '<h3>Thank you!</h3><p>Your message has been sent. The Organising Committee will get back to you shortly.</p></div>'
                : '<h3>Дякуємо!</h3><p>Повідомлення надіслано. Оргкомітет зв\'яжеться з Вами найближчим часом.</p></div>');
        })
        .catch(function () { err.classList.add('show'); })
        .then(function () { btn.classList.remove('is-loading'); });
    });
    $$('input, textarea', form).forEach(function (inp) {
      inp.addEventListener('input', function () { var f = inp.closest('.field'); if (f && inp.checkValidity()) f.classList.remove('invalid'); });
    });
  }
  /* ---------- venue map: карта корпусів Європарламенту (2.12) ---------- */
  (function () {
    var root = $('#venue-map');
    if (!root) return;
    var svg = $('.vm__svg', root);
    var chips = $$('.vm__chip', root);
    var panels = $$('.vm__panel', root);
    var keys = $$('.vm-key, .vm-tag', svg);
    var routes = $$('.vm-route', svg);
    var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var full = svg.getAttribute('data-full').split(' ').map(Number);
    var vb = svg.getAttribute('viewBox').split(' ').map(Number);
    var target = vb.slice();
    var raf = 0;
    var api3d = null, mode = '3d', current = 'acc';
    function state() {
      var chip = chips.filter(function (c) { return c.getAttribute('data-ev') === current; })[0];
      return { ev: current, bld: chip.getAttribute('data-bld'), route: chip.getAttribute('data-route'), focus: chip.getAttribute('data-f'), mark: chip.getAttribute('data-mark') };
    }

    /* рамку доводимо до пропорції екрана й тримаємо в межах карти — без порожніх смуг */
    function fit(b) {
      var ar = (svg.clientWidth || 1) / (svg.clientHeight || 1);
      var x = b[0], y = b[1], w = b[2], h = b[3];
      if (w / h < ar) { x -= (h * ar - w) / 2; w = h * ar; } else { y -= (w / ar - h) / 2; h = w / ar; }
      if (w > full[0]) { h *= full[0] / w; w = full[0]; y = b[1] + (b[3] - h) / 2; }
      if (h > full[1]) { w *= full[1] / h; h = full[1]; x = b[0] + (b[2] - w) / 2; }
      x = Math.min(Math.max(x, 0), full[0] - w);
      y = Math.min(Math.max(y, 0), full[1] - h);
      return [x, y, w, h];
    }
    root.classList.add('is-js');

    function setZ() {
      var w = svg.clientWidth || 1, h = svg.clientHeight || 1;
      var z = Math.max(vb[2] / w, vb[3] / h);
      svg.style.setProperty('--z', z.toFixed(3));
      svg.classList.toggle('is-far', z > 1.7); /* дрібна карта — лишаємо головні підписи */
    }
    function apply(box) {
      vb = box;
      svg.setAttribute('viewBox', box.map(function (v) { return v.toFixed(1); }).join(' '));
      setZ();
    }
    function zoomTo(raw) {
      target = raw;
      var box = fit(raw);
      cancelAnimationFrame(raf);
      if (reduce) { apply(box); return; }
      var from = vb.slice(), t0 = performance.now(), dur = 750;
      (function step(now) {
        var k = Math.min(1, (now - t0) / dur);
        var e = 1 - Math.pow(1 - k, 4);
        apply(from.map(function (v, i) { return v + (box[i] - v) * e; }));
        if (k < 1) raf = requestAnimationFrame(step);
      })(t0);
    }
    function select(id, fromChip) {
      var chip = chips.filter(function (c) { return c.getAttribute('data-ev') === id; })[0];
      if (!chip) return;
      var bld = chip.getAttribute('data-bld');
      chips.forEach(function (c) { c.setAttribute('aria-pressed', c === chip ? 'true' : 'false'); });
      panels.forEach(function (p) { p.hidden = p.getAttribute('data-ev') !== id; });
      keys.forEach(function (k) { k.classList.toggle('is-on', k.getAttribute('data-bld') === bld); });
      routes.forEach(function (r) {
        r.classList.toggle('is-on', id !== 'acc' && r.getAttribute('data-route') === chip.getAttribute('data-route'));
      });
      zoomTo(chip.getAttribute('data-focus').split(' ').map(Number));
      current = id;
      if (api3d && mode === '3d') api3d.select(state());
      if (fromChip) {
        var bar = chip.parentNode;
        bar.scrollTo({ left: chip.offsetLeft - (bar.clientWidth - chip.offsetWidth) / 2, behavior: reduce ? 'auto' : 'smooth' });
      }
    }
    chips.forEach(function (c) {
      c.addEventListener('click', function () { select(c.getAttribute('data-ev'), true); });
    });
    /* тап по корпусу — його наступна подія (по колу) */
    function pick(bld) {
      var own = chips.filter(function (c) { return c.getAttribute('data-bld') === bld && c.getAttribute('data-ev') !== 'acc'; });
      if (!own.length) return;
      var cur = own.map(function (c) { return c.getAttribute('aria-pressed'); }).indexOf('true');
      select(own[(cur + 1) % own.length].getAttribute('data-ev'), true);
    }
    keys.forEach(function (k) {
      k.addEventListener('click', function () { pick(k.getAttribute('data-bld')); });
    });
    $('.vm__all', root).addEventListener('click', function () {
      if (api3d && mode === '3d') api3d.fly('all');
      else zoomTo(this.getAttribute('data-focus').split(' ').map(Number));
    });
    window.addEventListener('resize', function () { cancelAnimationFrame(raf); apply(fit(target)); });
    select('acc', false);

    /* ---- 3D: three.js вантажиться, лише коли карта близько; без WebGL лишається 2D ---- */
    var stage = $('.vm__stage', root);
    var hint = $('.vm__hint', root);
    var hintTimer = 0;
    function hintOff() { if (hint) hint.classList.toggle('is-on', false); }
    function showHint(text, ms) {
      if (!hint) return;
      hint.textContent = text;
      hint.classList.toggle('is-on', true);
      clearTimeout(hintTimer);
      hintTimer = setTimeout(hintOff, ms || 3200);
    }
    function load3d() {
      if (load3d.started || !window.WebGLRenderingContext) return;
      load3d.started = true;
      stage.classList.toggle('is-loading', true);
      import(new URL('venue3d.js?v=7', SCRIPT_URL).href).then(function (m) {
        return m.init(root, {
          onPick: pick,
          onInteract: hintOff,
          onWheelHint: function () { showHint(hint.getAttribute('data-wheel'), 2200); }
        });
      }).then(function (api) {
        stage.classList.toggle('is-loading', false);
        if (!api) return;
        api3d = api;
        root.vm3d = api; /* для перевірок */
        stage.classList.toggle('has-3d', true);
        var st = state(); st.initial = true;
        api3d.select(st);
        var coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
        setTimeout(function () { showHint(hint.getAttribute(coarse ? 'data-touch' : 'data-mouse'), 4200); }, 2400);
      }).catch(function (e) {
        stage.classList.toggle('is-loading', false);
        if (window.console) console.warn('EUCF: 3D-карта недоступна, лишаю 2D', e);
      });
    }
    /* «+ −» у 2D: масштаб навколо центру кадру (межі тримає fit) */
    function zoom2d(k) {
      var b = target, cx = b[0] + b[2] / 2, cy = b[1] + b[3] / 2;
      var w = Math.min(full[0], Math.max(140, b[2] * k)), h = b[3] * (w / b[2]);
      zoomTo([cx - w / 2, cy - h / 2, w, h]);
    }
    $$('[data-act]', root).forEach(function (b) {
      b.addEventListener('click', function () {
        var act = b.getAttribute('data-act');
        var in3d = api3d && mode === '3d';
        if (act === 'in') { if (in3d) api3d.zoom(0.72); else zoom2d(0.72); }
        else if (act === 'out') { if (in3d) api3d.zoom(1.38); else zoom2d(1.38); }
        else if (!api3d) return;
        else if (act === 'left') api3d.turn(-45);
        else if (act === 'right') api3d.turn(45);
        else if (act === 'mode') {
          mode = mode === '3d' ? '2d' : '3d';
          api3d.setMode(mode);
          b.textContent = b.getAttribute(mode === '3d' ? 'data-l2' : 'data-l3');
          stage.classList.toggle('is-2d', mode === '2d');
          if (mode === '3d') api3d.select(state()); else select(current, false);
        }
      });
    });
    if ('IntersectionObserver' in window) {
      var io3 = new IntersectionObserver(function (es) {
        if (es[0].isIntersecting) { load3d(); io3.disconnect(); }
      }, { rootMargin: '700px 0px' });
      io3.observe(root);
    } else load3d();
  })();
})();
