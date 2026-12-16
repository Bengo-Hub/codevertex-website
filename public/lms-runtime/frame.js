/*
 * Host page for lab lessons. The player (src/components/learn/LabFrame.tsx) loads it in a
 * sandboxed frame and sends one lesson. It shows the lesson, starts the course's practice tools
 * (its "kit") and reports saved work, ticked steps and height back.
 *
 * The frame has no origin of its own: it cannot read the site's cookies, storage or session. It
 * refuses to run any other way, because it executes the code it is sent.
 */
(function () {
  'use strict';
  if (window.origin !== 'null' || window.parent === window) return;

  window.cvxLoopGuard.install(window);

  // Added here and not in frame.html: the CDN rewrites font links in pages to same-site addresses,
  // and a frame without an origin may not load those.
  var fonts = document.createElement('link');
  fonts.rel = 'stylesheet';
  fonts.href = 'https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700&family=JetBrains+Mono:wght@400;700&family=Space+Grotesk:wght@500;700&display=swap';
  document.head.prepend(fonts);

  var root = document.getElementById('root');
  var store = {}, files = {}, started = false, readOnly = false;

  function send(type, data) { parent.postMessage(Object.assign({ cvxLms: 1, type: type }, data || {}), '*'); }

  // Tools save to localStorage, which a sandboxed frame does not have. This stand-in starts with
  // the learner's saved work and sends each change to the player, which stores it on the server.
  var shim = {
    getItem: function (k) { k = String(k); return Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null; },
    setItem: function (k, v) {
      k = String(k); v = String(v);
      if (store[k] === v) return;
      store[k] = v;
      if (!readOnly) send('save', { key: k, value: v });
    },
    removeItem: function (k) { k = String(k); if (k in store) { delete store[k]; if (!readOnly) send('save', { key: k, value: null }); } },
    clear: function () { Object.keys(store).forEach(shim.removeItem); },
    key: function (i) { return Object.keys(store)[i] || null; },
    get length() { return Object.keys(store).length; }
  };
  Object.defineProperty(window, 'localStorage', { value: shim, configurable: true });

  // Course data files have content-hashed addresses; lessons and tools use their short names.
  function fileUrl(u) {
    var name = String(u).replace(/^\.\//, '').split(/[?#]/)[0];
    return Object.prototype.hasOwnProperty.call(files, name) ? files[name] : null;
  }
  var realFetch = window.fetch.bind(window);
  window.fetch = function (input, init) {
    var mapped = typeof input === 'string' ? fileUrl(input) : null;
    return realFetch(mapped || input, init);
  };

  function loadScript(src) {
    // Three tries with a growing pause: phones lose the network for a moment all the time.
    return new Promise(function (resolve, reject) {
      var tries = 0;
      (function attempt() {
        var s = document.createElement('script');
        s.src = src; s.crossOrigin = 'anonymous';
        s.onload = function () { resolve(); };
        s.onerror = function () { s.remove(); if (++tries >= 3) reject(new Error('load')); else setTimeout(attempt, 600 * Math.pow(2, tries)); };
        document.head.appendChild(s);
      })();
    });
  }
  function loadCss(href) {
    return new Promise(function (resolve) {
      var l = document.createElement('link');
      l.rel = 'stylesheet'; l.href = href;
      l.onload = l.onerror = function () { resolve(); };
      document.head.insertBefore(l, document.querySelector('link[href="frame.css"]'));
    });
  }

  function note(text, retry) {
    var n = document.createElement('div');
    n.className = 'lms-note'; n.setAttribute('role', 'alert'); n.textContent = text;
    if (retry) {
      var b = document.createElement('button');
      b.type = 'button'; b.textContent = 'Try again';
      b.addEventListener('click', function () { send('reload'); });
      n.appendChild(b);
    }
    root.insertBefore(n, root.firstChild);
  }

  function steps() {
    var boxes = root.querySelectorAll('.lab ol.steps input[type=checkbox]');
    var done = 0;
    for (var i = 0; i < boxes.length; i++) if (boxes[i].checked) done++;
    return { done: done, total: boxes.length };
  }
  function report() { send('progress', steps()); }

  function prepare(lesson) {
    // The player shows the lesson title, so a heading that repeats it is hidden.
    root.querySelectorAll('.lab-head h3, .tool-head h3').forEach(function (h) {
      if (lesson.title.indexOf(h.textContent.trim()) >= 0) h.style.display = 'none';
    });
    root.querySelectorAll('a[href]').forEach(function (a) {
      var href = a.getAttribute('href'), mapped = fileUrl(href);
      if (mapped) { a.href = mapped; a.setAttribute('download', href.split('/').pop()); }
      else if (/^https?:/i.test(href)) { a.target = '_blank'; a.rel = 'noopener noreferrer'; }
    });
    root.querySelectorAll('img[src]').forEach(function (img) {
      var mapped = fileUrl(img.getAttribute('src'));
      if (mapped) img.src = mapped;
      img.loading = 'lazy';
    });
  }

  function theme(dark) { document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light'); }

  function start(lesson) {
    started = true;
    store = Object.assign({}, lesson.store || {});
    files = lesson.files || {};
    readOnly = !!lesson.readOnly;
    theme(lesson.dark);
    Promise.all((lesson.css || []).map(loadCss)).then(function () {
      root.innerHTML = lesson.html;
      prepare(lesson);
      new ResizeObserver(height).observe(root);
      height();
      if (!lesson.kit) { report(); return; }
      return loadScript(lesson.kit).then(function () {
        if (lesson.script) {
          var s = document.createElement('script');
          s.textContent = lesson.script; document.head.appendChild(s);
        }
        window.initWidgets(root, lesson.page, report);
        report();
      }, function () { note('The practice tools could not be downloaded. Check your connection.', true); });
    }).catch(function (e) {
      note('A tool in this lesson could not start. You can still read the lesson.', true);
      send('error', { message: String((e && e.message) || e).slice(0, 300) });
    }).then(function () { send('started'); });
  }

  var last = 0;
  function height() {
    var h = Math.ceil(root.getBoundingClientRect().height) + 8;
    if (Math.abs(h - last) > 1) { last = h; send('height', { height: h }); }
  }

  window.addEventListener('message', function (e) {
    var m = e.data;
    if (e.source !== parent || !m || m.cvxLms !== 1) return;
    if (m.type === 'lesson' && !started) start(m.lesson);
    else if (m.type === 'theme') theme(m.dark);
    else if (m.type === 'ping') send('pong');
  });
  send('ready');
})();
