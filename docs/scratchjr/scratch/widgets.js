window.initWidgets = function (ROOT, PAGE, onChange) {
  'use strict';
  ROOT = ROOT || document; onChange = onChange || function () {};
  var NS = 'dgk-scratch:';
  function get(k, d) { try { var v = localStorage.getItem(NS + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } }
  function set(k, v) { try { localStorage.setItem(NS + k, JSON.stringify(v)); } catch (e) {} }
  function $(s, r) { return (r || ROOT).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || ROOT).querySelectorAll(s)); }
  function rnd(a, b) { return a + Math.floor(Math.random() * (b - a + 1)); }
  function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
  function mark(el, ok) { el.classList.remove('ok', 'bad'); el.classList.add(ok ? 'ok' : 'bad'); }
  function shuffle(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; }

  /* ---------- Lab checklists ---------- */
  var boxes = [];
  $$('.lab').forEach(function (lab, li) {
    var id = lab.getAttribute('data-lab') || ('lab' + li);
    $$('ol.steps input[type=checkbox]', lab).forEach(function (cb, i) {
      var key = PAGE + ':' + id + ':' + i;
      cb.id = cb.id || ('cb-' + id + '-' + i);
      cb.checked = !!get(key, false);
      cb.addEventListener('change', function () { set(key, cb.checked); updateProgress(); });
      boxes.push(cb);
    });
  });

  /* ---------- Quizzes ---------- */
  var questions = [];
  $$('.quiz').forEach(function (quiz, qi) {
    var qid = quiz.getAttribute('data-quiz') || ('quiz' + qi);
    var qs = $$('.q', quiz);
    var scoreEl = $('.quiz-score', quiz);
    var letters = 'abcdef';
    var answerLine = [];
    qs.forEach(function (q, n) {
      var ans = parseInt(q.getAttribute('data-ans'), 10);
      var btns = $$('.opts button', q);
      var why = $('.why', q);
      var key = PAGE + ':' + qid + ':' + n;
      answerLine.push((n + 1) + ' ' + letters[ans]);
      btns.forEach(function (b, bi) {
        b.type = 'button';
        b.textContent = letters[bi] + ') ' + b.textContent;
        b.addEventListener('click', function () { choose(bi, true); });
      });
      function choose(bi, save) {
        btns.forEach(function (b, k) {
          b.disabled = true;
          if (k === ans) b.classList.add('right');
          if (k === bi && bi !== ans) b.classList.add('wrong');
        });
        if (why) {
          why.hidden = false;
          var lead = why.querySelector('b.verdict');
          if (!lead) { lead = document.createElement('b'); lead.className = 'verdict'; why.insertBefore(lead, why.firstChild); }
          lead.textContent = bi === ans ? 'Correct. ' : 'Not quite. ';
        }
        q.setAttribute('data-picked', bi);
        if (save) set(key, bi);
        score(); updateProgress();
      }
      q._reset = function () {
        btns.forEach(function (b) { b.disabled = false; b.classList.remove('right', 'wrong'); });
        if (why) why.hidden = true;
        q.removeAttribute('data-picked'); set(key, null);
      };
      q._ans = ans;
      var saved = get(key, null);
      if (saved !== null && saved !== undefined) choose(saved, false);
      questions.push(q);
    });
    var ansP = document.createElement('p');
    ansP.className = 'answers';
    ansP.textContent = 'Answers: ' + answerLine.join(' · ');
    quiz.appendChild(ansP);
    var reset = $('.reset', quiz);
    if (reset) reset.addEventListener('click', function () { qs.forEach(function (q) { q._reset(); }); score(); updateProgress(); });
    function score() {
      var done = 0, right = 0;
      qs.forEach(function (q) { var p = q.getAttribute('data-picked'); if (p !== null) { done++; if (parseInt(p, 10) === q._ans) right++; } });
      if (scoreEl) scoreEl.textContent = done ? (right + ' / ' + qs.length + ' correct') : (qs.length + ' questions');
    }
    score();
  });

  /* ---------- Progress ---------- */
  function updateProgress() {
    var total = boxes.length + questions.length;
    var done = boxes.filter(function (b) { return b.checked; }).length +
      questions.filter(function (q) { return q.getAttribute('data-picked') !== null; }).length;
    var pct = total ? Math.round(done * 100 / total) : 0;
    var bar = $('.prog-bar i'); var txt = $('.prog-txt');
    if (bar) bar.style.width = pct + '%';
    if (txt) txt.textContent = pct + '% done';
    if (PAGE !== 'home') set('sum:' + PAGE, { done: done, total: total });
    onChange();
  }
  updateProgress();

  /* Home page module bars */
  $$('.mod[data-mod]').forEach(function (card) {
    var s = get('sum:' + card.getAttribute('data-mod'), null);
    var bar = $('.mp i', card); var t = $('.mp-t', card);
    var pct = s && s.total ? Math.round(s.done * 100 / s.total) : 0;
    if (bar) bar.style.width = pct + '%';
    if (t) t.textContent = s ? pct + '% done' : 'Not started';
  });

  /* ---------- Tool: Fault finder (Module 1) ---------- */
  var FAULTS = [
    { s: 'A desktop shows no lights, no fans and no sound when you press the power button.', o: ['Faulty RAM', 'No power: check the wall socket, cable and PSU switch', 'Windows is corrupted', 'The monitor is off'], a: 1, w: 'Nothing at all happening means no power is reaching the PC. Always start with the socket, the cable and the switch on the back of the power supply.' },
    { s: 'The PC powers on, fans spin, and it gives repeated long beeps with nothing on the screen.', o: ['RAM not seated properly or faulty', 'Hard drive full', 'Virus infection', 'Keyboard unplugged'], a: 0, w: 'Repeated long beeps at start-up usually mean a memory problem. Re-seat the RAM sticks, then try one stick at a time.' },
    { s: 'The laptop works on the charger but switches off as soon as you unplug it.', o: ['Faulty screen', 'Worn-out or dead battery', 'Bad Wi-Fi card', 'Outdated Windows'], a: 1, w: 'If it runs only on mains power, the battery can no longer hold charge. Check the battery health report, then replace the battery.' },
    { s: 'The PC starts but says "No bootable device found".', o: ['The monitor cable is loose', 'The drive is not detected, or the boot order is wrong in BIOS/UEFI', 'The RAM is faulty', 'The mouse is broken'], a: 1, w: 'Check in BIOS/UEFI that the drive is detected and is first in the boot order. If it is not detected, re-seat the drive cable or test the drive.' },
    { s: 'A computer that was fine last month is now extremely slow, with pop-up adverts in the browser.', o: ['Malware or adware infection', 'A faulty power supply', 'The CPU fan is too fast', 'The screen resolution is wrong'], a: 0, w: 'Sudden slowness plus pop-ups points to malware. Scan with Windows Security in offline mode, remove unknown programs and reset the browser.' },
    { s: 'A desktop switches itself off after about 10 minutes of use, and the case feels hot.', o: ['Overheating: clean dust and check the CPU fan and thermal paste', 'The keyboard is faulty', 'The hard disk is full', 'The Wi-Fi password changed'], a: 0, w: 'Shutting down after a while under load is a classic overheating sign. Blow out the dust, check every fan spins and renew the thermal paste.' },
    { s: 'The screen is black but you can hear Windows start, and an external monitor works fine.', o: ['A dead CPU', 'The laptop screen, its cable or backlight is faulty', 'A virus', 'Low RAM'], a: 1, w: 'If an external monitor works, the computer is fine and the fault is in the laptop display: the panel, its cable or the backlight.' },
    { s: 'A user can open websites by IP address but not by name (for example google.com).', o: ['A DNS problem', 'A broken network cable', 'A faulty monitor', 'A full hard disk'], a: 0, w: 'Reaching sites by IP but not by name means names are not being translated: a DNS problem. Check the DNS server settings.' },
    { s: 'The printer shows "online" but nothing prints, and the print queue is stuck.', o: ['Replace the printer', 'Clear the print queue and restart the Print Spooler service', 'Reinstall Windows', 'Change the toner first'], a: 1, w: 'A stuck queue is common. Cancel all documents, restart the Print Spooler service, then print a test page.' },
    { s: 'A hard drive makes clicking noises and the PC freezes when opening files.', o: ['The drive is failing: back up the data immediately and replace it', 'The RAM needs cleaning', 'The screen driver is outdated', 'The keyboard is stuck'], a: 0, w: 'Clicking from a hard drive is a warning of mechanical failure. Copy the important data first, then replace the drive.' },
    { s: 'After a Windows update, the Wi-Fi option has disappeared.', o: ['The router is broken', 'The Wi-Fi driver needs reinstalling or rolling back', 'The battery is dead', 'The user forgot the password'], a: 1, w: 'If the Wi-Fi option disappears after an update, the driver is usually the cause. Use Device Manager to roll back or reinstall it.' },
    { s: 'The time and date reset every time the computer is unplugged.', o: ['The CMOS battery on the motherboard is flat', 'The hard drive is full', 'A virus', 'The monitor is faulty'], a: 0, w: 'The small coin battery (CR2032) keeps the clock and BIOS settings. When it is flat, they reset whenever power is removed.' }
  ];
  $$('[data-tool="fault"]').forEach(function (el) {
    var order = shuffle(FAULTS.map(function (_, i) { return i; })), pos = 0, right = 0, tried = 0;
    var sEl = $('.f-s', el), oEl = $('.f-o', el), rEl = $('.f-r', el), cEl = $('.f-c', el), nBtn = $('.f-next', el);
    function show() {
      var f = FAULTS[order[pos % order.length]];
      sEl.textContent = f.s; rEl.hidden = true; oEl.innerHTML = '';
      f.o.forEach(function (o, i) {
        var b = document.createElement('button'); b.type = 'button'; b.textContent = o;
        b.addEventListener('click', function () {
          tried++; if (i === f.a) right++;
          $$('button', oEl).forEach(function (x, k) { x.disabled = true; if (k === f.a) x.classList.add('right'); if (k === i && i !== f.a) x.classList.add('wrong'); });
          rEl.hidden = false; mark(rEl, i === f.a);
          rEl.textContent = (i === f.a ? 'Correct. ' : 'Not quite. ') + f.w;
          cEl.textContent = right + ' of ' + tried + ' correct';
        });
        oEl.appendChild(b);
      });
    }
    nBtn.addEventListener('click', function () { pos++; show(); });
    show();
  });

  /* ---------- Tool: Binary trainer (Module 2) ---------- */
  $$('[data-tool="binary"]').forEach(function (el) {
    var qEl = $('.b-q', el), inp = $('.b-in', el), rEl = $('.b-r', el), mode = 0, val = 0;
    function next() {
      mode = Math.random() < 0.5 ? 0 : 1; val = pick([0, 1, 2, 4, 8, 16, 32, 64, 128, 192, 224, 240, 248, 252, 254, 255, rnd(1, 254), rnd(1, 254), rnd(1, 254)]);
      var bin = ('00000000' + val.toString(2)).slice(-8);
      qEl.textContent = mode === 0 ? ('Write ' + val + ' in 8-bit binary') : ('What is ' + bin + ' in decimal?');
      inp.value = ''; rEl.hidden = true; inp.focus({ preventScroll: true });
    }
    $('.b-check', el).addEventListener('click', function () {
      var bin = ('00000000' + val.toString(2)).slice(-8);
      var v = inp.value.replace(/\s+/g, '');
      var ok = mode === 0 ? (v === bin || (v.length && /^[01]+$/.test(v) && parseInt(v, 2) === val && v.length <= 8)) : (parseInt(v, 10) === val);
      rEl.hidden = false; mark(rEl, ok);
      rEl.textContent = ok ? 'Correct.' : ('Not quite. ' + val + ' = ' + bin + '  (128 64 32 16 8 4 2 1)');
    });
    $('.b-next', el).addEventListener('click', next);
    next();
  });

  /* ---------- Tool: Subnet practice (Module 2) ---------- */
  function ipToInt(a) { return ((a[0] << 24) >>> 0) + (a[1] << 16) + (a[2] << 8) + a[3]; }
  function intToIp(n) { return [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255].join('.'); }
  $$('[data-tool="subnet"]').forEach(function (el) {
    var cur = null;
    var qEl = $('.s-q', el), rEl = $('.s-r', el);
    var fN = $('.s-net', el), fB = $('.s-bc', el), fH = $('.s-hosts', el), fM = $('.s-mask', el);
    function next() {
      var base = pick([[192, 168, rnd(0, 254)], [10, rnd(0, 255), rnd(0, 255)], [172, rnd(16, 31), rnd(0, 255)]]);
      var ip = base.concat([rnd(1, 254)]);
      var prefix = pick([24, 25, 26, 27, 28, 29, 30, 26, 27, 28]);
      var n = ipToInt(ip), mask = prefix === 0 ? 0 : (0xFFFFFFFF << (32 - prefix)) >>> 0;
      var net = (n & mask) >>> 0, bc = (net | (~mask >>> 0)) >>> 0;
      cur = { ip: ip.join('.'), prefix: prefix, net: intToIp(net), bc: intToIp(bc), mask: intToIp(mask), hosts: Math.pow(2, 32 - prefix) - 2, first: intToIp(net + 1), last: intToIp(bc - 1) };
      qEl.textContent = cur.ip + ' /' + prefix;
      [fN, fB, fH, fM].forEach(function (f) { f.value = ''; });
      rEl.hidden = true;
    }
    $('.s-check', el).addEventListener('click', function () {
      var ok = [fM.value.trim() === cur.mask, fN.value.trim() === cur.net, fB.value.trim() === cur.bc, parseInt(fH.value, 10) === cur.hosts];
      var names = ['Subnet mask', 'Network address', 'Broadcast address', 'Usable hosts'];
      var correct = ok.filter(Boolean).length;
      rEl.hidden = false; mark(rEl, correct === 4);
      rEl.innerHTML = '';
      var h = document.createElement('p'); h.style.margin = '0 0 6px'; h.innerHTML = '<b>' + correct + ' of 4 correct.</b>'; rEl.appendChild(h);
      var vals = [cur.mask, cur.net, cur.bc, String(cur.hosts)];
      var ul = document.createElement('ul'); ul.style.margin = '0';
      names.forEach(function (nm, i) { var li = document.createElement('li'); li.textContent = (ok[i] ? '✓ ' : '✗ ') + nm + ': ' + vals[i]; ul.appendChild(li); });
      var li2 = document.createElement('li'); li2.textContent = 'Usable range: ' + cur.first + ' to ' + cur.last; ul.appendChild(li2);
      rEl.appendChild(ul);
    });
    $('.s-next', el).addEventListener('click', next);
    next();
  });

  /* ---------- Tool: RJ45 T568B builder (Module 2) ---------- */
  var WIRES = [
    { n: 'White-orange', c: 'repeating-linear-gradient(90deg,#fff 0 6px,#F28C28 6px 12px)' },
    { n: 'Orange', c: '#F28C28' },
    { n: 'White-green', c: 'repeating-linear-gradient(90deg,#fff 0 6px,#2E9E4F 6px 12px)' },
    { n: 'Blue', c: '#2F6FD0' },
    { n: 'White-blue', c: 'repeating-linear-gradient(90deg,#fff 0 6px,#2F6FD0 6px 12px)' },
    { n: 'Green', c: '#2E9E4F' },
    { n: 'White-brown', c: 'repeating-linear-gradient(90deg,#fff 0 6px,#7A4A25 6px 12px)' },
    { n: 'Brown', c: '#7A4A25' }
  ];
  $$('[data-tool="rj45"]').forEach(function (el) {
    var pool = $('.r-pool', el), slots = $('.r-slots', el), rEl = $('.r-r', el), placed = [];
    function render() {
      pool.innerHTML = ''; slots.innerHTML = '';
      var order = el._order;
      order.forEach(function (wi) {
        if (placed.indexOf(wi) >= 0) return;
        var b = document.createElement('button'); b.type = 'button'; b.className = 'wire'; b.setAttribute('aria-label', WIRES[wi].n);
        b.innerHTML = '<i style="background:' + WIRES[wi].c + '"></i>' + WIRES[wi].n.replace('White-', 'W-');
        b.addEventListener('click', function () { if (placed.length < 8) { placed.push(wi); render(); } });
        pool.appendChild(b);
      });
      for (var i = 0; i < 8; i++) {
        var s = document.createElement('div'); s.className = 'slot';
        if (placed[i] !== undefined) s.innerHTML = '<i style="background:' + WIRES[placed[i]].c + ';border:1px solid #999"></i>';
        s.appendChild(document.createTextNode('Pin ' + (i + 1)));
        slots.appendChild(s);
      }
    }
    function fresh() { el._order = shuffle([0, 1, 2, 3, 4, 5, 6, 7]); placed = []; rEl.hidden = true; render(); }
    $('.r-undo', el).addEventListener('click', function () { placed.pop(); rEl.hidden = true; render(); });
    $('.r-new', el).addEventListener('click', fresh);
    $('.r-check', el).addEventListener('click', function () {
      if (placed.length < 8) { rEl.hidden = false; mark(rEl, false); rEl.textContent = 'Place all 8 wires first.'; return; }
      var wrong = []; placed.forEach(function (w, i) { if (w !== i) wrong.push(i + 1); });
      rEl.hidden = false; mark(rEl, !wrong.length);
      rEl.textContent = wrong.length ? ('Check pin ' + wrong.join(', ') + '. T568B is: white-orange, orange, white-green, blue, white-blue, green, white-brown, brown.') : 'Perfect T568B order. Your cable will pass the tester.';
    });
    fresh();
  });

  /* ---------- Tool: CCTV storage calculator (Module 3) ---------- */
  $$('[data-tool="storage"]').forEach(function (el) {
    var cams = $('.c-cams', el), br = $('.c-br', el), hrs = $('.c-hrs', el), days = $('.c-days', el), out = $('.c-out', el);
    var prac = $('.c-prac', el), pin = $('.c-pin', el), pr = $('.c-pr', el);
    function tb() { return (+cams.value || 0) * (+br.value || 0) * 3600 * (+hrs.value || 0) * (+days.value || 0) / 8 / 1e6; }
    function calc() {
      var t = tb();
      var sizes = [1, 2, 4, 6, 8, 10, 12, 16], rec = sizes.filter(function (s) { return s >= t * 1.1; })[0];
      out.innerHTML = '<span class="big">' + t.toFixed(2) + ' TB</span><br>Recommended hard drive: <b>' + (rec ? rec + ' TB surveillance drive' : 'more than one drive, or a larger NVR') + '</b> (allowing 10% spare).';
    }
    [cams, br, hrs, days].forEach(function (f) { f.addEventListener('input', calc); });
    calc();
    if (prac) {
      $('.c-new', el).addEventListener('click', function () {
        cams.value = pick([2, 4, 4, 6, 8, 8, 16]); br.selectedIndex = rnd(0, br.options.length - 1); hrs.value = pick([12, 24, 24]); days.value = pick([7, 14, 30, 30]);
        out.parentNode.hidden = true; pin.value = ''; pr.hidden = true;
      });
      $('.c-chk', el).addEventListener('click', function () {
        var t = tb(), v = parseFloat(pin.value);
        var ok = Math.abs(v - t) <= Math.max(0.05, t * 0.05);
        pr.hidden = false; mark(pr, ok);
        pr.textContent = (ok ? 'Correct. ' : 'Not quite. ') + 'The answer is ' + t.toFixed(2) + ' TB.';
        out.parentNode.hidden = false; calc();
      });
    }
  });

  /* ---------- Tool: Fibre loss budget (Module 4) ---------- */
  $$('[data-tool="loss"]').forEach(function (el) {
    var len = $('.l-len', el), wl = $('.l-wl', el), con = $('.l-con', el), spl = $('.l-spl', el), sp = $('.l-sp', el), out = $('.l-out', el);
    var pin = $('.l-pin', el), pr = $('.l-pr', el);
    function total() { return (+len.value || 0) * (+wl.value) + (+con.value || 0) * 0.5 + (+spl.value || 0) * 0.1 + (+sp.value); }
    function calc() {
      var t = total(), margin = 28 - t;
      out.innerHTML = '<span class="big">' + t.toFixed(2) + ' dB</span> total loss<br>' +
        'Fibre ' + ((+len.value || 0) * (+wl.value)).toFixed(2) + ' dB + connectors ' + ((+con.value || 0) * 0.5).toFixed(1) + ' dB + splices ' + ((+spl.value || 0) * 0.1).toFixed(1) + ' dB + splitter ' + (+sp.value).toFixed(1) + ' dB<br>' +
        (margin >= 3 ? '<b>Passes</b> a 28 dB GPON budget with ' + margin.toFixed(1) + ' dB to spare.' : margin >= 0 ? '<b>Only just passes</b>: ' + margin.toFixed(1) + ' dB to spare. Aim for at least 3 dB.' : '<b>Fails</b>: ' + (-margin).toFixed(1) + ' dB over a 28 dB GPON budget.');
    }
    [len, wl, con, spl, sp].forEach(function (f) { f.addEventListener('input', calc); f.addEventListener('change', calc); });
    calc();
    $('.l-new', el).addEventListener('click', function () {
      len.value = pick([0.5, 1, 1.5, 2, 3, 5, 8, 12]); wl.selectedIndex = rnd(0, 1); con.value = rnd(2, 6); spl.value = rnd(2, 10); sp.selectedIndex = rnd(0, sp.options.length - 1);
      out.parentNode.hidden = true; pin.value = ''; pr.hidden = true;
    });
    $('.l-chk', el).addEventListener('click', function () {
      var t = total(), v = parseFloat(pin.value), ok = Math.abs(v - t) <= 0.1;
      pr.hidden = false; mark(pr, ok);
      pr.textContent = (ok ? 'Correct. ' : 'Not quite. ') + 'The total loss is ' + t.toFixed(2) + ' dB.';
      out.parentNode.hidden = false; calc();
    });
  });

  /* ---------- Tool: Typing speed test ---------- */
  var SENTENCES = [
    'The quick brown fox jumps over the lazy dog near Lake Victoria.',
    'Save your work often so a power cut does not take your document away.',
    'A good email has a clear subject, a polite greeting and a short message.',
    'Kisumu is a busy city on the shores of the largest lake in Africa.',
    'Excel adds up long columns of numbers in less than a second.',
    'Never share your PIN or a one time code with anyone who calls you.',
    'Practice every day and your typing speed will grow week by week.',
    'My plan is to finish college, find a good job and start a small business.',
    'Keep your fingers on the home row and look at the screen, not the keys.',
    'Cloud storage keeps your files safe even if you lose your flash disk.'
  ];
  $$('[data-tool="typing"]').forEach(function (el) {
    var src = $('.t-src', el), inp = $('.t-in', el), r = $('.t-r', el), best = $('.t-best', el), start = 0, text = '', done = false;
    function showBest() { var b = get('typing-best', 0); best.textContent = b ? 'Your best: ' + b + ' words per minute' : ''; }
    function next() { text = pick(SENTENCES); src.textContent = text; inp.value = ''; start = 0; done = false; r.hidden = true; inp.disabled = false; showBest(); }
    inp.addEventListener('input', function () {
      if (done) return;
      if (!start) start = Date.now();
      var v = inp.value;
      if (v.length >= text.length) {
        done = true; inp.disabled = true;
        var mins = (Date.now() - start) / 60000, errs = 0;
        for (var i = 0; i < text.length; i++) if (v[i] !== text[i]) errs++;
        var wpm = Math.max(0, Math.round((text.length / 5) / Math.max(mins, 0.01))), acc = Math.round((1 - errs / text.length) * 100);
        r.hidden = false; mark(r, acc >= 95);
        r.innerHTML = '<span class="big">' + wpm + ' wpm</span> \u00b7 ' + acc + '% accurate \u00b7 ' + errs + ' mistake' + (errs === 1 ? '' : 's') + '<br>' + (acc < 95 ? 'Slow down a little: accuracy first, then speed.' : wpm >= 25 ? 'Great: you have reached the 25 wpm target.' : 'Good accuracy. Keep practising to build speed.');
        if (acc >= 90 && wpm > get('typing-best', 0)) { set('typing-best', wpm); }
        showBest();
      }
    });
    $('.t-next', el).addEventListener('click', next);
    next();
  });

  /* ---------- Tool: Shortcut challenge ---------- */
  var KEYS = [
    ['Save your work', 'Ctrl+S'], ['Undo a mistake', 'Ctrl+Z'], ['Redo', 'Ctrl+Y'], ['Copy', 'Ctrl+C'], ['Paste', 'Ctrl+V'], ['Cut', 'Ctrl+X'],
    ['Select everything', 'Ctrl+A'], ['Print', 'Ctrl+P'], ['Bold', 'Ctrl+B'], ['Italic', 'Ctrl+I'], ['Underline', 'Ctrl+U'], ['Find a word', 'Ctrl+F'],
    ['Find and replace', 'Ctrl+H'], ['New document', 'Ctrl+N'], ['Open a file', 'Ctrl+O'], ['Start a new page in Word', 'Ctrl+Enter'],
    ['Switch between open windows', 'Alt+Tab'], ['Open File Explorer', 'Win+E'], ['Lock the computer', 'Win+L'], ['Rename a selected file', 'F2'],
    ['Start a slide show from the beginning', 'F5'], ['New slide in PowerPoint', 'Ctrl+M'], ['AutoSum in Excel', 'Alt+='], ['Spelling and grammar check', 'F7'], ['Save As', 'F12']
  ];
  $$('[data-tool="shortcut"]').forEach(function (el) {
    var q = $('.k-q', el), o = $('.k-o', el), r = $('.k-r', el), c = $('.k-c', el), right = 0, tried = 0, streak = 0;
    function next() {
      var item = pick(KEYS), opts = shuffle([item[1]].concat(shuffle(KEYS.filter(function (x) { return x[1] !== item[1]; })).slice(0, 3).map(function (x) { return x[1]; })));
      q.textContent = 'Which shortcut will: ' + item[0].toLowerCase() + '?'; o.innerHTML = ''; r.hidden = true;
      opts.forEach(function (t) {
        var b = document.createElement('button'); b.type = 'button'; b.textContent = t;
        b.addEventListener('click', function () {
          var ok = t === item[1]; tried++; if (ok) { right++; streak++; } else streak = 0;
          $$('button', o).forEach(function (x) { x.disabled = true; if (x.textContent === item[1]) x.classList.add('right'); if (x === b && !ok) x.classList.add('wrong'); });
          r.hidden = false; mark(r, ok); r.textContent = (ok ? 'Correct. ' : 'Not quite. ') + item[1] + ' will ' + item[0].toLowerCase() + '.';
          c.textContent = right + ' of ' + tried + ' correct \u00b7 streak ' + streak;
        });
        o.appendChild(b);
      });
    }
    $('.k-next', el).addEventListener('click', next); next();
  });

  /* ---------- Tool: Spot the scam ---------- */
  var MSGS = [
    { m: 'From: M-PESA-INFO. Congratulations! You have won KSh 50,000. Send KSh 1,500 processing fee to 0712 345 678 to receive your prize.', s: 1, w: 'You never pay a fee to receive a prize, and real M-Pesa messages come from "MPESA".' },
    { m: 'QK7HX2 Confirmed. Ksh500.00 sent to JANE AKINYI 0722xxxxxx on 12/1/27 at 3:15 PM. New M-PESA balance is Ksh2,340.00.', s: 0, w: 'This looks like a normal M-Pesa confirmation with a transaction code and balance. It does not ask you to do anything.' },
    { m: 'Hello, I mistakenly sent you Ksh 2,000. Please send it back to this number, I need it for hospital. God bless.', s: 1, w: 'A classic trick: check your real M-Pesa balance first. If no money came, it is a scam. Never "send back" from a message alone.' },
    { m: 'Your Gmail account will be deleted today. Click http://gmaiI-verify.co to confirm your password.', s: 1, w: 'Urgent threats and a fake link (gmaiI with a capital I) are warning signs. Google never asks for your password by link.' },
    { m: 'Codevertex Africa: Reminder, class starts tomorrow at 9:00 AM, Pioneer House Room 203A. Bring your flash disk.', s: 0, w: 'A normal reminder from a known sender with no request for money, PINs or passwords.' },
    { m: 'Dear customer, your KCB account is blocked. Call 0799 000 000 and give the code we send you to unblock it.', s: 1, w: 'Banks never ask you to share a code sent to your phone. Call the number on the bank\'s official website or card instead.' },
    { m: 'JOB OFFER! Earn KSh 3,000 per day typing from home. Pay KSh 500 registration to start today. Limited slots!', s: 1, w: 'Real employers do not charge you to apply. "Limited slots" pressure is a warning sign.' },
    { m: 'Safaricom: Your Data bundle of 1GB expires on 15/01/2027 at 23:59. Dial *544# to buy more.', s: 0, w: 'A standard Safaricom notice using the official USSD code. It does not ask for a PIN or payment by link.' },
    { m: 'Mum here, I lost my phone, this is my new number. Please send Ksh 3,000 urgently, I will explain later.', s: 1, w: 'Call the person on the number you know before sending anything. Scammers pretend to be family.' },
    { m: 'KUCCPS: Your placement results are out. Log in at students.kuccps.net to view your programme.', s: 0, w: 'It points to the official KUCCPS site and asks for nothing. Still, type the address yourself rather than clicking links in messages.' }
  ];
  $$('[data-tool="scam"]').forEach(function (el) {
    var mEl = $('.s-msg', el), r = $('.s-r', el), c = $('.s-c', el), a = $('.s-a', el), b = $('.s-b', el), order = shuffle(MSGS.map(function (_, i) { return i; })), pos = 0, right = 0, tried = 0, cur;
    function next() { cur = MSGS[order[pos++ % order.length]]; mEl.textContent = cur.m; r.hidden = true; a.disabled = b.disabled = false; }
    function answer(isScam) {
      var ok = (isScam ? 1 : 0) === cur.s; tried++; if (ok) right++;
      a.disabled = b.disabled = true; r.hidden = false; mark(r, ok);
      r.textContent = (ok ? 'Correct. ' : 'Not quite. ') + (cur.s ? 'This is a scam. ' : 'This looks real. ') + cur.w;
      c.textContent = right + ' of ' + tried + ' correct';
    }
    a.addEventListener('click', function () { answer(true); }); b.addEventListener('click', function () { answer(false); });
    $('.s-next', el).addEventListener('click', next); next();
  });

  /* ---------- Tool: Excel formula trainer ---------- */
  $$('[data-tool="formula"]').forEach(function (el) {
    var t = $('.x-tbl', el), q = $('.x-q', el), o = $('.x-o', el), r = $('.x-r', el), c = $('.x-c', el), right = 0, tried = 0;
    function fmt(n) { return Math.round(n * 100) / 100; }
    function next() {
      var v = [rnd(1, 20) * 5, rnd(1, 20) * 5, rnd(1, 20) * 5, rnd(1, 20) * 5];
      t.innerHTML = '<div class="tbl" style="max-width:260px"><table><thead><tr><th></th><th>B</th></tr></thead><tbody>' + v.map(function (x, i) { return '<tr><td><b>' + (i + 2) + '</b></td><td style="text-align:right">' + x + '</td></tr>'; }).join('') + '</tbody></table></div>';
      var sum = v[0] + v[1] + v[2] + v[3], kinds = [
        ['=SUM(B2:B5)', sum, 'SUM adds all four numbers.'],
        ['=AVERAGE(B2:B5)', fmt(sum / 4), 'AVERAGE adds them and divides by 4.'],
        ['=MAX(B2:B5)', Math.max.apply(null, v), 'MAX gives the largest number.'],
        ['=MIN(B2:B5)', Math.min.apply(null, v), 'MIN gives the smallest number.'],
        ['=B2+B3', v[0] + v[1], 'It adds B2 and B3.'],
        ['=B4*2', v[2] * 2, 'It multiplies B4 by 2.'],
        ['=B5-B2', v[3] - v[0], 'It takes B2 away from B5.'],
        ['=COUNT(B2:B5)', 4, 'COUNT tells you how many cells hold numbers.'],
        ['=IF(B2>=50,"Pass","Fail")', v[0] >= 50 ? 'Pass' : 'Fail', 'B2 is ' + v[0] + ', so the IF gives ' + (v[0] >= 50 ? 'Pass' : 'Fail') + '.']
      ], k = pick(kinds), ans = String(k[1]);
      var pool;
      if (typeof k[1] !== 'number') pool = ['Pass', 'Fail', '#VALUE!', String(v[0])];
      else {
        pool = [ans];
        kinds.forEach(function (x) { if (pool.length < 4 && typeof x[1] === 'number' && pool.indexOf(String(x[1])) < 0) pool.push(String(x[1])); });
        var guard = 0;
        while (pool.length < 4 && guard++ < 50) { var f = String(k[1] + rnd(1, 9) * 5); if (pool.indexOf(f) < 0) pool.push(f); }
      }
      q.textContent = k[0]; o.innerHTML = ''; r.hidden = true;
      shuffle(pool).forEach(function (p) {
        var b = document.createElement('button'); b.type = 'button'; b.textContent = p;
        b.addEventListener('click', function () {
          var ok = p === ans; tried++; if (ok) right++;
          $$('button', o).forEach(function (x) { x.disabled = true; if (x.textContent === ans) x.classList.add('right'); if (x === b && !ok) x.classList.add('wrong'); });
          r.hidden = false; mark(r, ok); r.textContent = (ok ? 'Correct. ' : 'Not quite. ') + 'The answer is ' + ans + '. ' + k[2];
          c.textContent = right + ' of ' + tried + ' correct';
        });
        o.appendChild(b);
      });
    }
    $('.x-next', el).addEventListener('click', next); next();
  });


  var DRILLS = {
    blocks: [
      { q: '"move (10) steps" belongs to which family?', o: ['🔵 Motion', '🟣 Looks', '🟡 Events', '🟢 Pen'], a: 0, w: 'Motion blocks are blue and move sprites.' },
      { q: '"say Hello! for 2 seconds" belongs to which family?', o: ['🔵 Motion', '🟣 Looks', '🩷 Sound', '🟠 Control'], a: 1, w: 'Looks blocks are purple: speech, costumes, size, effects.' },
      { q: '"when green flag clicked" belongs to which family?', o: ['🟡 Events', '🟠 Control', '🩵 Sensing', '🟢 Operators'], a: 0, w: 'Events start scripts. They are yellow hat blocks.' },
      { q: '"repeat 10" belongs to which family?', o: ['🟡 Events', '🟠 Control', '🔵 Motion', '🟣 Looks'], a: 1, w: 'Control: loops, waits and if blocks.' },
      { q: '"play sound Meow until done" belongs to which family?', o: ['🩷 Sound', '🟣 Looks', '🟡 Events', '🔵 Motion'], a: 0, w: 'Sound blocks are pink.' },
      { q: '"ask What is your name? and wait" belongs to which family?', o: ['🩵 Sensing', '🟣 Looks', '🟠 Control', '🟢 Operators'], a: 0, w: 'Sensing blocks notice things: questions, touching, keys, the mouse.' },
      { q: '"pen down" belongs to which family?', o: ['🟢 Pen (extension)', '🔵 Motion', '🟣 Looks', '🟡 Events'], a: 0, w: 'Pen is an extension: Add Extension › Pen.' },
      { q: '"wait 1 seconds" belongs to which family?', o: ['🟠 Control', '🟡 Events', '🩵 Sensing', '🔵 Motion'], a: 0, w: 'Waits are Control blocks.' },
      { q: '"go to x: 0 y: 0" belongs to which family?', o: ['🔵 Motion', '🟣 Looks', '🟠 Control', '🟢 Pen'], a: 0, w: 'Anything about position and direction is Motion.' },
      { q: '"next costume" belongs to which family?', o: ['🟣 Looks', '🔵 Motion', '🩷 Sound', '🟠 Control'], a: 0, w: 'Costumes are about how a sprite looks.' },
      { q: '"pick random 1 to 10" belongs to which family?', o: ['🟢 Operators', '🟠 Control', '🩵 Sensing', '🟡 Events'], a: 0, w: 'Operators are green: maths, random numbers, joining words.' },
      { q: '"set score to 0" belongs to which family?', o: ['🟧 Variables', '🟢 Operators', '🟡 Events', '🟣 Looks'], a: 0, w: 'Variables are orange: they remember things like the score.' }
    ],
    music: [
      { q: 'Note 60 is…', o: ['Middle C (Do)', 'A drum', 'Silence', 'Very high'], a: 0, w: 'Higher numbers are higher notes.' },
      { q: 'Note 72 is…', o: ['One octave higher than 60 (high Do)', 'Lower than 60', 'A drum', 'Silence'], a: 0, w: '12 numbers = one octave.' },
      { q: 'Which block plays a drum?', o: ['play drum', 'play note', 'start sound', 'say'], a: 0, w: 'Music extension › play drum.' },
      { q: 'What does "rest for 0.5 beats" do?', o: ['A short silence', 'Speeds up', 'Plays a drum', 'Stops everything'], a: 0, w: 'Rests are pauses in music.' },
      { q: 'Tempo 120 is ___ than tempo 60.', o: ['Twice as fast', 'Slower', 'The same', 'Quieter'], a: 0, w: 'Tempo is beats per minute.' },
      { q: 'Which instrument number is Marimba?', o: ['19', '1', '5', '60'], a: 0, w: '1 is Piano.' },
      { q: 'To play drums and a tune together…', o: ['Use two sprites or two scripts', 'Use one script only', 'It cannot be done', 'Use pen down'], a: 0, w: 'Scripts on different sprites run at the same time.' },
      { q: 'A forever loop with drums makes…', o: ['A beat that keeps going', 'One drum hit', 'Silence', 'An error'], a: 0, w: 'Loops are great for beats.' }
    ],
    events: [
      { q: 'You want something to happen when the player presses space. Use…', o: ['when space key pressed', 'when green flag clicked', 'when this sprite clicked', 'forever'], a: 0, w: 'Choose the key in the dropdown.' },
      { q: 'You want a sprite to talk when you click it. Use…', o: ['when this sprite clicked', 'when backdrop switches', 'when green flag clicked', 'repeat'], a: 0, w: 'Clicking a sprite is an event.' },
      { q: 'You want the owl to wake up when the scene changes to "Night". Use…', o: ['when backdrop switches to Night', 'when space key pressed', 'when this sprite clicked', 'say'], a: 0, w: 'Backdrop changes are events too.' },
      { q: 'You want the dog to bark when you clap loudly. Use…', o: ['when loudness > 30', 'when green flag clicked', 'when this sprite clicked', 'wait'], a: 0, w: 'Needs a microphone.' },
      { q: 'How many event hat blocks can a sprite have?', o: ['As many as you like', 'Only one', 'Two', 'None'], a: 0, w: 'Each hat starts its own script.' },
      { q: 'Which is NOT an event block?', o: ['move 10 steps', 'when green flag clicked', 'when this sprite clicked', 'when key pressed'], a: 0, w: 'move is Motion.' },
      { q: 'Up arrow should move a sprite up. Use…', o: ['change y by 10', 'change y by -10', 'change x by 10', 'turn right'], a: 0, w: 'Up = +y.' },
      { q: 'Left arrow should move a sprite left. Use…', o: ['change x by -10', 'change x by 10', 'change y by 10', 'point in direction 0'], a: 0, w: 'Left = −x.' }
    ],
    l1: [
      { q: 'What is an algorithm?', o: ['A step-by-step plan', 'A sprite', 'A sound', 'A virus'], a: 0, w: 'Plan first, then code.' },
      { q: 'Where is x: 0, y: 0?', o: ['The centre of the Stage', 'Top-left', 'Bottom-right', 'Off the Stage'], a: 0, w: 'The middle of the map.' },
      { q: 'Which number is the top of the Stage?', o: ['y: 180', 'y: -180', 'x: 240', 'x: -240'], a: 0, w: 'y goes from -180 (bottom) to 180 (top).' },
      { q: 'Turn angle for a hexagon?', o: ['60°', '90°', '120°', '45°'], a: 0, w: '360 ÷ 6.' },
      { q: 'Turn angle for a 5-pointed star?', o: ['144°', '72°', '90°', '60°'], a: 0, w: 'Repeat 5, turn 144.' },
      { q: 'Without a wait, next costume in forever…', o: ['Is too fast to see', 'Is slow', 'Does nothing', 'Stops'], a: 0, w: 'Add wait 0.2–0.5 seconds.' },
      { q: 'Two sprites talk at once. Fix?', o: ['Add wait blocks', 'Remove the backdrop', 'Use pen up', 'Make them bigger'], a: 0, w: 'Taking turns needs waits.' },
      { q: 'A condition in an if block is…', o: ['True or false', 'A number', 'A sound', 'A costume'], a: 0, w: 'Hexagon-shaped blocks.' },
      { q: 'The maze player walks through walls. Likely bug?', o: ['Wrong colour in touching color', 'Too many sounds', 'Wrong costume', 'Backdrop too big'], a: 0, w: 'Pick the wall colour with the dropper.' },
      { q: 'The cat walks upside down. Fix?', o: ['Rotation style left-right', 'Change the backdrop', 'Add a sound', 'Delete the cat'], a: 0, w: 'Set rotation style.' },
      { q: 'Which makes code shorter for repeated steps?', o: ['A repeat loop', 'More sprites', 'A bigger Stage', 'A new backdrop'], a: 0, w: 'Loops repeat blocks.' },
      { q: 'What should go on top of every script?', o: ['An event hat block', 'A wait block', 'A sound', 'A pen block'], a: 0, w: 'Otherwise it never starts.' },
      { q: 'Which block slides a sprite smoothly?', o: ['glide', 'go to', 'turn', 'show'], a: 0, w: 'go to jumps instantly.' },
      { q: 'Your username should be…', o: ['Not your real name', 'Your full name and school', 'Your phone number', 'Your password'], a: 0, w: 'Stay safe online.' }
    ]
  };
  var LP_CASES = {
    sound: { title: 'The sound plays over the words', start: 'a', nodes: {
      a: { t: 'Amani\'s lion should ROAR, and only then say "I am the king!". But the words appear while the roar is still playing. Her script uses <b>start sound [Roar]</b>. What is happening?', o: [['"start sound" plays the sound and goes straight to the next block', 'b'], ['The computer is too slow', 'a', 'Speed is not the problem. Look at which sound block she used.']] },
      b: { t: 'How should she fix it?', o: [['Use "play sound [Roar] until done" so Scratch waits for the roar to finish', 'win'], ['Delete the sound', 'b', 'She wants the roar! There is a block that waits for it.']] },
      win: { t: 'Fixed! "play sound until done" waits; "start sound" does not. Both are useful: use start sound for background music.', end: 'good' } } },
    nomove: { title: 'The sprite will not move', start: 'a', nodes: {
      a: { t: 'Brian clicks the green flag but his car does not move. What do you check first?', o: [['Is there a "when green flag clicked" hat on top, snapped to the other blocks?', 'b'], ['Buy a new computer', 'a', 'Bugs are almost always in the code. Check the script first!']] },
      b: { t: 'The hat block is there, but there is a small gap between it and the move blocks. What does a gap mean?', o: [['The blocks are not connected, so they never run', 'c'], ['Gaps are fine', 'b', 'Blocks must snap together to run as one script.']] },
      c: { t: 'Brian joins the blocks. Still nothing! He looks again: the code is on the <b>Stage</b>, not the car. What now?', o: [['Drag the script onto the car sprite in the Sprite list to copy it there', 'win'], ['Change the backdrop', 'c', 'The Stage cannot move. The code must be on the car.']] },
      win: { t: 'It works! Bug hunter checklist: hat block on top? Blocks snapped together? Code on the right sprite?', end: 'good' } } },
    maze: { title: 'Walking through walls', start: 'a', nodes: {
      a: { t: 'Faith\'s maze player walks straight through the walls. Her code: forever, if touching color [?] then go back to start. What do you check first?', o: [['That the colour in the block is exactly the wall colour', 'b'], ['That the sprite is pretty', 'a', 'Looks do not matter. Check the colour in the condition.']] },
      b: { t: 'The colour looks blue, like the walls, but it is a slightly different blue. How do you pick the exact colour?', o: [['Click the colour box, then the dropper 🎯, then click a wall on the Stage', 'c'], ['Guess the colour with the sliders', 'b', 'Guessing rarely matches exactly. The dropper picks the real colour.']] },
      c: { t: 'Now it works for most walls, but some walls are a different shade because she used a brush. Best fix?', o: [['Repaint all walls with the same fill colour (or use the rectangle tool) so they are one colour', 'win'], ['Add 10 more if blocks', 'c', 'Possible, but messy. One wall colour is cleaner.']] },
      win: { t: 'Fixed! Maze walls should all be one solid colour, picked with the dropper.', end: 'good' } } }
  };

  $$('[data-tool="drill"]').forEach(function (el) {
    var items = DRILLS[el.getAttribute('data-set')] || DRILLS.review;
    var qEl = $('.d-q', el), oEl = $('.d-o', el), r = $('.d-r', el), c = $('.d-c', el);
    var order = shuffle(items.map(function (_, i) { return i; })), pos = 0, right = 0, tried = 0, streak = 0;
    function show() {
      if (pos >= order.length) { order = shuffle(order); pos = 0; }
      var it = items[order[pos]];
      qEl.innerHTML = '<p class="ask">' + it.q.replace(/</g, '&lt;').replace(/&lt;(\/?)(b|i|code)>/g, '<$1$2>') + '</p>';
      oEl.innerHTML = ''; r.hidden = true;
      it.o.forEach(function (o, i) {
        var b = document.createElement('button'); b.type = 'button'; b.innerHTML = o.indexOf('&lt;') >= 0 ? o : o.replace(/</g, '&lt;');
        b.addEventListener('click', function () {
          tried++; var ok = i === it.a; if (ok) { right++; streak++; } else streak = 0;
          $$('button', oEl).forEach(function (x, k) { x.disabled = true; if (k === it.a) x.classList.add('right'); if (k === i && !ok) x.classList.add('wrong'); });
          r.hidden = false; r.innerHTML = '<b>' + (ok ? 'Correct.' : 'Not quite.') + '</b> ' + it.w; mark(r, ok);
          c.textContent = right + ' of ' + tried + ' right' + (streak > 1 ? ' · streak ' + streak : '');
          var best = get('drill-best:' + el.getAttribute('data-set'), 0); if (streak > best) set('drill-best:' + el.getAttribute('data-set'), streak);
        });
        oEl.appendChild(b);
      });
    }
    $('.d-next', el).addEventListener('click', function () { pos++; show(); });
    show();
  });


  var CASES = LP_CASES;
  $$('[data-tool="case"]').forEach(function (el) {
    var C = CASES[el.getAttribute('data-case')]; if (!C) return;
    var body = $('.c-body', el), score = $('.c-score', el), wrong = 0, steps = 0;
    function show(id, fb) {
      var n = C.nodes[id];
      var html = (fb ? '<div class="c-fb">' + fb + '</div>' : '') + '<p class="c-q">' + n.t + '</p>';
      body.innerHTML = html;
      if (n.end) {
        body.innerHTML += '<div class="result ok"><b>Case closed.</b> ' + (wrong === 0 ? 'Perfect: no wrong turns.' : wrong + ' wrong turn' + (wrong === 1 ? '' : 's') + '. Try again for a clean run.') + '</div>';
        if (wrong === 0) set('case:' + el.getAttribute('data-case'), true);
        score.textContent = ''; return;
      }
      var opts = document.createElement('div'); opts.className = 'opts c-opts';
      n.o.forEach(function (o) {
        var b = document.createElement('button'); b.type = 'button'; b.textContent = o[0];
        b.addEventListener('click', function () { steps++; if (o[2]) wrong++; show(o[1], o[2] ? '<b>Not the best move.</b> ' + o[2] : ''); });
        opts.appendChild(b);
      });
      body.appendChild(opts);
      score.textContent = 'Step ' + (steps + 1) + (wrong ? ' · ' + wrong + ' wrong turn' + (wrong === 1 ? '' : 's') : '');
    }
    $('.c-restart', el).addEventListener('click', function () { wrong = 0; steps = 0; show(C.start); });
    show(C.start);
  });

  /* ================= Digitika Scratch: interactive tools ================= */
  function E(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; return e; }
  function escH(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function confetti(host) {
    var c = E('div', 'confetti'); var cols = ['#4C97FF', '#9966FF', '#FFBF00', '#59C059', '#FF8C1A', '#FF6680', '#0FBD8C'];
    for (var i = 0; i < 40; i++) { var p = E('i'); p.style.left = Math.random() * 100 + '%'; p.style.background = cols[i % cols.length]; p.style.animationDelay = (Math.random() * 0.4) + 's'; p.style.transform = 'rotate(' + rnd(0, 360) + 'deg)'; c.appendChild(p); }
    host.appendChild(c); setTimeout(function () { c.remove(); }, 2200);
  }

  /* ---------------------------------------------------------------- Code Stage */
  var COLORS = { black: '#111111', red: '#E4002B', green: '#00843D', white: '#FFFFFF', blue: '#2563EB', yellow: '#FACC15', orange: '#F97316', purple: '#9333EA', pink: '#EC4899', brown: '#92400E' };
  var BDEF = {
    move: { cat: 'motion', t: 'move %n steps', d: [100] },
    right: { cat: 'motion', t: 'turn ↻ %n degrees', d: [90] },
    left: { cat: 'motion', t: 'turn ↺ %n degrees', d: [90] },
    goto: { cat: 'motion', t: 'go to x: %n y: %n', d: [0, 0] },
    glide: { cat: 'motion', t: 'glide %n secs to x: %n y: %n', d: [1, 0, 0] },
    point: { cat: 'motion', t: 'point in direction %n', d: [90] },
    chx: { cat: 'motion', t: 'change x by %n', d: [10] },
    chy: { cat: 'motion', t: 'change y by %n', d: [10] },
    say: { cat: 'looks', t: 'say %t for %n seconds', d: ['Habari!', 2] },
    think: { cat: 'looks', t: 'think %t for %n seconds', d: ['Hmm...', 2] },
    grow: { cat: 'looks', t: 'change size by %n', d: [10] },
    costume: { cat: 'looks', t: 'next costume', d: [] },
    erase: { cat: 'pen', t: 'erase all', d: [] },
    down: { cat: 'pen', t: 'pen down', d: [] },
    up: { cat: 'pen', t: 'pen up', d: [] },
    color: { cat: 'pen', t: 'set pen color to %c', d: ['blue'] },
    chcolor: { cat: 'pen', t: 'change pen color by %n', d: [10] },
    psize: { cat: 'pen', t: 'set pen size to %n', d: [3] },
    stamp: { cat: 'pen', t: 'stamp', d: [] },
    repeat: { cat: 'control', t: 'repeat %n', d: [4], c: true },
    wait: { cat: 'control', t: 'wait %n seconds', d: [1] }
  };
  function N(k) { var v = Array.prototype.slice.call(arguments, 1); var d = BDEF[k]; var n = { k: k, v: v.length ? v : d.d.slice() }; if (d.c) n.kids = []; return n; }
  function R(times) { var kids = Array.prototype.slice.call(arguments, 1); return { k: 'repeat', v: [times], kids: kids }; }
  function segsOf(st) {
    var out = [];
    st.segs.forEach(function (s) {
      var L = Math.hypot(s.x2 - s.x1, s.y2 - s.y1); if (L < 0.5) return;
      var p = out[out.length - 1];
      if (p && Math.abs(p.x2 - s.x1) < 0.6 && Math.abs(p.y2 - s.y1) < 0.6 && p.color === s.color) {
        var a1 = Math.atan2(p.y2 - p.y1, p.x2 - p.x1), a2 = Math.atan2(s.y2 - s.y1, s.x2 - s.x1);
        if (Math.abs(a1 - a2) < 0.01) { p.x2 = s.x2; p.y2 = s.y2; return; }
      }
      out.push({ x1: s.x1, y1: s.y1, x2: s.x2, y2: s.y2, color: s.color, size: s.size });
    });
    return out;
  }
  function shape(st, n, turn, minLen) {
    var s = segsOf(st); if (s.length !== n) return false;
    var L = s.map(function (x) { return Math.hypot(x.x2 - x.x1, x.y2 - x.y1); });
    if (Math.min.apply(null, L) < (minLen || 30) || Math.max.apply(null, L) - Math.min.apply(null, L) > 2) return false;
    if (Math.hypot(s[n - 1].x2 - s[0].x1, s[n - 1].y2 - s[0].y1) > 2) return false;
    for (var i = 0; i < n; i++) {
      var a = s[i], b = s[(i + 1) % n];
      var t = (Math.atan2(b.y2 - b.y1, b.x2 - b.x1) - Math.atan2(a.y2 - a.y1, a.x2 - a.x1)) * 180 / Math.PI;
      t = ((t % 360) + 540) % 360 - 180;
      if (Math.abs(Math.abs(t) - turn) > 2) return false;
    }
    return true;
  }
  function uses(script, k) { var f = false; (function w(a) { a.forEach(function (n) { if (n.k === k) f = true; if (n.kids) w(n.kids); }); })(script); return f; }
  function nested(script) { var f = false; script.forEach(function (n) { if (n.k === 'repeat' && n.kids.some(function (c) { return c.k === 'repeat'; })) f = true; }); return f; }
  function count(script) { var c = 0; (function w(a) { a.forEach(function (n) { c++; if (n.kids) w(n.kids); }); })(script); return c; }
  var MISSIONS = {
    hello: { goal: 'Make Kobe the tortoise say <b>Habari!</b> and then say <b>your name</b>.', pal: ['say', 'think', 'wait', 'move', 'right'], starter: [],
      checks: [['Kobe says something with "Habari"', function (st) { return st.said.some(function (t) { return /habari/i.test(t); }); }], ['Kobe says a second, different message (your name)', function (st) { return st.said.filter(function (t, i, a) { return a.indexOf(t) === i; }).length >= 2; }], ['⭐⭐ Extra: Kobe also moves or turns', function (st, sc) { return uses(sc, 'move') || uses(sc, 'right'); }]] },
    stars: { goal: 'Kobe is at the centre (x: 0, y: 0). Visit the three stars <b>in order</b>: ⭐1 then ⭐2 then ⭐3. Use <b>go to x: y:</b> or <b>glide</b>.', pal: ['goto', 'glide', 'move', 'right', 'left', 'point', 'say'], targets: [[150, 100], [-160, 80], [-100, -120]], starter: [],
      checks: [['Visit star 1 at x: 150, y: 100', function (st) { return st.hit >= 1; }], ['Then star 2 at x: -160, y: 80', function (st) { return st.hit >= 2; }], ['Then star 3 at x: -100, y: -120', function (st) { return st.hit >= 3; }], ['⭐⭐ Extra: use glide so Kobe slides smoothly', function (st, sc) { return uses(sc, 'glide'); }]] },
    square: { goal: 'Draw a <b>square</b> with sides of 100 steps. Then make your script shorter with a <b>repeat</b> loop.', pal: ['down', 'up', 'move', 'right', 'left', 'repeat', 'color', 'psize'], starter: [N('down')],
      checks: [['Draw a closed square (4 equal sides, 90° turns)', function (st) { return shape(st, 4, 90); }], ['Use a repeat loop', function (st, sc) { return uses(sc, 'repeat'); }], ['⭐⭐ Extra: script has 5 blocks or fewer', function (st, sc) { return count(sc) <= 5 && shape(st, 4, 90); }]] },
    triangle: { goal: 'Draw a <b>triangle</b> with 3 equal sides. Hint: the turn is 360 ÷ 3.', pal: ['down', 'up', 'move', 'right', 'left', 'repeat', 'color', 'psize'], starter: [N('down')],
      checks: [['Draw a closed triangle (3 equal sides)', function (st) { return shape(st, 3, 120); }], ['Use a repeat loop', function (st, sc) { return uses(sc, 'repeat'); }]] },
    hexagon: { goal: 'Draw a <b>hexagon</b> (6 sides), like a honeycomb cell. Turn = 360 ÷ 6.', pal: ['down', 'up', 'move', 'right', 'left', 'repeat', 'color', 'psize', 'chcolor'], starter: [N('down')],
      checks: [['Draw a closed hexagon', function (st) { return shape(st, 6, 60); }], ['Use a repeat loop', function (st, sc) { return uses(sc, 'repeat'); }], ['⭐⭐ Extra: each side a different colour (change pen color)', function (st, sc) { return uses(sc, 'chcolor') && shape(st, 6, 60) === false ? false : uses(sc, 'chcolor'); }]] },
    star: { goal: 'Draw a <b>5-pointed star</b>. Secret: repeat 5 times, turn 144 degrees!', pal: ['down', 'up', 'move', 'right', 'left', 'repeat', 'color', 'psize', 'goto'], starter: [N('down')],
      checks: [['Draw a closed 5-pointed star', function (st) { return shape(st, 5, 144); }], ['Use a repeat loop', function (st, sc) { return uses(sc, 'repeat'); }], ['⭐⭐ Extra: a thick, coloured star (pen size 5+ and a colour)', function (st, sc) { return shape(st, 5, 144) && st.segs.some(function (s) { return s.size >= 5 && s.color !== '#2563EB'; }); }]] },
    flower: { goal: '⭐⭐⭐ Expert: draw a <b>flower</b>: repeat a square 12 times, turning 30 degrees after each square. That is a loop inside a loop!', pal: ['down', 'up', 'move', 'right', 'left', 'repeat', 'color', 'chcolor', 'psize'], starter: [N('down')],
      checks: [['Use a repeat inside a repeat (nested loop)', function (st, sc) { return nested(sc); }], ['Draw at least 48 lines (12 squares)', function (st) { return segsOf(st).length >= 40 || st.segs.length >= 48; }]] },
    flag: { goal: 'Draw the three big stripes of the <b>Kenyan flag</b>: black at the top, red in the middle, green at the bottom. Use a big pen size (about 80) and <b>go to x: y:</b> to start each stripe.', pal: ['goto', 'down', 'up', 'color', 'psize', 'move', 'point', 'chy', 'repeat'], starter: [N('psize', 80)],
      checks: [['A thick black stripe', function (st) { return stripe(st, '#111111') !== null; }], ['A thick red stripe below the black', function (st) { var b = stripe(st, '#111111'), r = stripe(st, '#E4002B'); return b !== null && r !== null && r < b; }], ['A thick green stripe below the red', function (st) { var r = stripe(st, '#E4002B'), g = stripe(st, '#00843D'); return r !== null && g !== null && g < r; }], ['⭐⭐ Extra: thin white lines between the stripes', function (st) { return st.segs.some(function (s) { return s.color === '#FFFFFF'; }); }]] },
    free: { goal: 'Free play! Draw anything you like: your initial, a house, a pattern. Show a friend.', pal: Object.keys(BDEF).filter(function (k) { return k !== 'erase'; }), starter: [N('down')], checks: [] }
  };
  function stripe(st, col) {
    var ys = st.segs.filter(function (s) { return s.color === col && s.size >= 30 && Math.abs(s.y2 - s.y1) < 1 && Math.abs(s.x2 - s.x1) >= 150; }).map(function (s) { return s.y1; });
    return ys.length ? ys.reduce(function (a, b) { return a + b; }, 0) / ys.length : null;
  }
  function Stage(el) {
    var M = MISSIONS[el.getAttribute('data-mission')] || MISSIONS.free, mkey = 'stage:' + el.getAttribute('data-mission');
    var saved = get(mkey + ':script', null);
    var script = saved || JSON.parse(JSON.stringify(M.starter || [])), sel = null, mode = 'after', running = false, stopFlag = false, speed = 1;
    el.innerHTML = '<div class="st-goal"><b>🎯 Mission:</b> ' + M.goal + '</div>' +
      '<div class="st-wrap"><div class="st-pal"><div class="st-cats"></div><div class="st-blocks"></div></div>' +
      '<div class="st-code"><div class="st-bar"><span class="st-where"></span><span class="st-btns"><button type="button" class="sbtn" data-a="up" title="Move up">↑</button><button type="button" class="sbtn" data-a="down" title="Move down">↓</button><button type="button" class="sbtn" data-a="dup" title="Copy">⧉</button><button type="button" class="sbtn del" data-a="del" title="Delete">🗑</button></span></div><div class="st-script sb"></div></div>' +
      '<div class="st-right"><div class="st-ctrl"><button type="button" class="gf" title="Green flag: run">⚑ Go</button><button type="button" class="stop" title="Stop">■</button><button type="button" class="spd" title="Speed">🐢 Normal</button><button type="button" class="clr">🧽 Clear</button></div><canvas width="480" height="360" class="st-cv"></canvas><div class="st-xy">x: 0 &nbsp; y: 0 &nbsp; direction: 90</div><div class="st-checks"></div></div></div>' +
      '<div class="row"><button type="button" class="btn ghost st-reset">Start again</button><span class="t-hint">Click a block in the palette to add it. Click a block in your script to select it; new blocks go after it (or inside a repeat). Edit the numbers by typing.</span></div>';
    var cats = $('.st-cats', el), pb = $('.st-blocks', el), scEl = $('.st-script', el), where = $('.st-where', el), cv = $('.st-cv', el), ctx = cv.getContext('2d'), xyEl = $('.st-xy', el), checksEl = $('.st-checks', el);
    var CATN = { motion: 'Motion', looks: 'Looks', pen: 'Pen', control: 'Control' }, curCat = null;
    var present = Object.keys(CATN).filter(function (c) { return M.pal.some(function (k) { return BDEF[k].cat === c; }); });
    function blockHtml(n, editable) {
      var d = BDEF[n.k], i = 0;
      var inner = d.t.split(' ').map(function (w) {
        if (w === '%n') { var v = n.v[i]; var idx = i++; return editable ? '<input class="in-n ed" data-i="' + idx + '" value="' + escH(v) + '" inputmode="decimal" style="width:' + (Math.max(2, String(v).length) + 2) + 'ch">' : '<span class="in-n">' + escH(v) + '</span>'; }
        if (w === '%t') { var t = n.v[i]; var idx2 = i++; return editable ? '<input class="in-t ed" data-i="' + idx2 + '" value="' + escH(t) + '" style="width:' + (Math.max(4, String(t).length) + 2) + 'ch">' : '<span class="in-t">' + escH(t) + '</span>'; }
        if (w === '%c') { var c = n.v[i]; var idx3 = i++; return editable ? '<select class="in-d ed" data-i="' + idx3 + '">' + Object.keys(COLORS).map(function (k) { return '<option' + (k === c ? ' selected' : '') + '>' + k + '</option>'; }).join('') + '</select>' : '<span class="in-c" style="background:' + COLORS[c] + '"></span>'; }
        return '<span class="tx">' + escH(w) + '</span>';
      }).join('');
      return inner;
    }
    function drawPal() {
      cats.innerHTML = present.map(function (c) { return '<button type="button" class="cat c-' + c + (c === curCat ? ' on' : '') + '" data-c="' + c + '"><i></i>' + CATN[c] + '</button>'; }).join('');
      $$('button', cats).forEach(function (b) { b.addEventListener('click', function () { curCat = b.getAttribute('data-c'); drawPal(); }); });
      pb.innerHTML = '';
      M.pal.filter(function (k) { return !curCat || BDEF[k].cat === curCat; }).forEach(function (k) {
        var d = BDEF[k], b = E('div', (d.c ? 'cblk pmini ' : 'blk ') + 'c-' + d.cat + ' pal-b', d.c ? '<div class="chead c-' + d.cat + '">' + blockHtml(N(k), false) + '</div><div class="cin c-' + d.cat + '"><div class="blk-empty"></div></div><div class="cfoot c-' + d.cat + '">↻</div>' : blockHtml(N(k), false));
        b.tabIndex = 0; b.setAttribute('role', 'button'); b.title = 'Add this block';
        b.addEventListener('click', function () { add(N(k)); });
        b.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); add(N(k)); } });
        pb.appendChild(b);
      });
    }
    function locate(target, arr, parent) { arr = arr || script; for (var i = 0; i < arr.length; i++) { if (arr[i] === target) return { arr: arr, i: i, parent: parent || null }; if (arr[i].kids) { var r = locate(target, arr[i].kids, arr[i]); if (r) return r; } } return null; }
    function add(n) {
      if (running) return;
      if (sel && sel.kids && mode === 'inside') sel.kids.push(n);
      else if (sel) { var L = locate(sel); if (L) L.arr.splice(L.i + 1, 0, n); else script.push(n); }
      else script.push(n);
      sel = n; mode = n.kids ? 'inside' : 'after'; save(); drawScript();
    }
    function save() { set(mkey + ':script', script); }
    function drawScript() {
      scEl.innerHTML = '';
      var sc = E('div', 'script'); sc.appendChild(E('div', 'blk hat c-events', '<span class="tx">when</span><span class="flag">⚑</span><span class="tx">clicked</span>'));
      (function render(arr, host) {
        arr.forEach(function (n) {
          var d = BDEF[n.k], b;
          if (d.c) {
            b = E('div', 'cblk c-' + d.cat + (n === sel ? ' sel' : ''));
            var h = E('div', 'chead c-' + d.cat, blockHtml(n, true)); b.appendChild(h);
            var inn = E('div', 'cin c-' + d.cat); if (!n.kids.length) inn.appendChild(E('div', 'blk-empty' + (n === sel && mode === 'inside' ? ' drop' : ''), n === sel && mode === 'inside' ? 'new blocks go here' : ''));
            render(n.kids, inn); b.appendChild(inn); b.appendChild(E('div', 'cfoot c-' + d.cat, '↻'));
            h.addEventListener('click', function (e) { if (e.target.classList.contains('ed')) return; e.stopPropagation(); select(n); });
          } else {
            b = E('div', 'blk c-' + d.cat + (n === sel ? ' sel' : ''), blockHtml(n, true));
            b.addEventListener('click', function (e) { if (e.target.classList.contains('ed')) return; e.stopPropagation(); select(n); });
          }
          $$('.ed', b).forEach(function (inp) {
            if (inp.closest('.cin') && inp.closest('.cin') !== (d.c ? null : null) && !d.c && inp.closest('.blk') !== b) return;
            if (d.c && inp.closest('.chead') !== b.firstChild) return;
            var ev = inp.tagName === 'SELECT' ? 'change' : 'input';
            inp.addEventListener(ev, function () { var i = +inp.getAttribute('data-i'); var v = inp.value; n.v[i] = BDEF[n.k].t.split(' ').filter(function (w) { return w[0] === '%'; })[i] === '%n' ? (v === '' || v === '-' ? v : (isNaN(+v) ? n.v[i] : +v)) : v; if (inp.tagName === 'INPUT') inp.style.width = (Math.max(inp.classList.contains('in-t') ? 4 : 2, String(v).length) + 2) + 'ch'; save(); });
            inp.addEventListener('click', function (e) { e.stopPropagation(); });
          });
          host.appendChild(b);
        });
      })(script, sc);
      scEl.appendChild(sc);
      where.innerHTML = sel ? (sel.kids ? 'New blocks go <b>' + (mode === 'inside' ? 'inside' : 'after') + '</b> this repeat <button type="button" class="sbtn mode">' + (mode === 'inside' ? 'put them after the loop instead' : 'put them inside instead') + '</button>' : 'New blocks go <b>after</b> the selected block') : 'New blocks go at the <b>end</b>';
      var mb = $('.mode', where); if (mb) mb.addEventListener('click', function () { mode = mode === 'inside' ? 'after' : 'inside'; drawScript(); });
      $$('.st-btns .sbtn', el).forEach(function (b) { b.disabled = !sel; });
    }
    function select(n) { sel = sel === n ? null : n; mode = n && n.kids ? 'inside' : 'after'; drawScript(); }
    scEl.addEventListener('click', function () { sel = null; drawScript(); });
    $$('.st-btns .sbtn', el).forEach(function (b) {
      b.addEventListener('click', function () {
        if (!sel || running) return; var L = locate(sel); if (!L) return; var a = b.getAttribute('data-a');
        if (a === 'del') { L.arr.splice(L.i, 1); sel = null; }
        if (a === 'dup') { var c = JSON.parse(JSON.stringify(sel)); L.arr.splice(L.i + 1, 0, c); sel = c; }
        if (a === 'up') { if (L.i > 0) { L.arr.splice(L.i, 1); L.arr.splice(L.i - 1, 0, sel); } else if (L.parent) { var P = locate(L.parent); L.arr.splice(L.i, 1); P.arr.splice(P.i, 0, sel); } }
        if (a === 'down') { if (L.i < L.arr.length - 1) { L.arr.splice(L.i, 1); L.arr.splice(L.i + 1, 0, sel); } else if (L.parent) { var P2 = locate(L.parent); L.arr.splice(L.i, 1); P2.arr.splice(P2.i + 1, 0, sel); } }
        save(); drawScript();
      });
    });
    // ---------- stage drawing
    var st, trail = document.createElement('canvas'); trail.width = 480; trail.height = 360; var tctx = trail.getContext('2d');
    function fresh() { st = { x: 0, y: 0, dir: 90, pen: false, color: '#2563EB', hue: 220, size: 3, scale: 100, said: [], segs: [], bubble: null, costume: 0, hit: 0 }; tctx.clearRect(0, 0, 480, 360); }
    function sx(x) { return 240 + x; } function sy(y) { return 180 - y; }
    function drawStage() {
      ctx.clearRect(0, 0, 480, 360);
      ctx.fillStyle = '#FFFDF7'; ctx.fillRect(0, 0, 480, 360);
      ctx.strokeStyle = 'rgba(0,0,0,.06)'; ctx.lineWidth = 1;
      for (var gx = -240; gx <= 240; gx += 40) { ctx.beginPath(); ctx.moveTo(sx(gx), 0); ctx.lineTo(sx(gx), 360); ctx.stroke(); }
      for (var gy = -180; gy <= 180; gy += 40) { ctx.beginPath(); ctx.moveTo(0, sy(gy)); ctx.lineTo(480, sy(gy)); ctx.stroke(); }
      ctx.strokeStyle = 'rgba(0,0,0,.15)'; ctx.beginPath(); ctx.moveTo(sx(0), 0); ctx.lineTo(sx(0), 360); ctx.moveTo(0, sy(0)); ctx.lineTo(480, sy(0)); ctx.stroke();
      if (M.targets) M.targets.forEach(function (t, i) { ctx.font = '26px serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.globalAlpha = i < st.hit ? 0.25 : 1; ctx.fillText('⭐', sx(t[0]), sy(t[1])); ctx.globalAlpha = 1; ctx.font = 'bold 12px sans-serif'; ctx.fillStyle = '#7B3FE4'; ctx.fillText(String(i + 1), sx(t[0]) + 14, sy(t[1]) - 12); ctx.fillStyle = '#000'; });
      ctx.drawImage(trail, 0, 0);
      // Kobe the tortoise
      ctx.save(); ctx.translate(sx(st.x), sy(st.y)); ctx.rotate((st.dir - 90) * Math.PI / 180); var k = st.scale / 100; ctx.scale(k, k);
      ctx.fillStyle = '#7CC36E'; [[-11, -11], [11, -11], [-11, 11], [11, 11]].forEach(function (p, i) { ctx.beginPath(); ctx.ellipse(p[0] + (st.costume && i % 2 ? 3 : 0), p[1], 6, 4, 0, 0, 7); ctx.fill(); });
      ctx.beginPath(); ctx.arc(19, 0, 7, 0, 7); ctx.fill(); ctx.fillStyle = '#222'; ctx.beginPath(); ctx.arc(22, -3, 1.6, 0, 7); ctx.arc(22, 3, 1.6, 0, 7); ctx.fill();
      ctx.fillStyle = '#C2410C'; ctx.beginPath(); ctx.ellipse(0, 0, 15, 13, 0, 0, 7); ctx.fill(); ctx.strokeStyle = '#FCD34D'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-8, -6); ctx.lineTo(8, -6); ctx.moveTo(-8, 6); ctx.lineTo(8, 6); ctx.moveTo(0, -12); ctx.lineTo(0, 12); ctx.stroke();
      ctx.restore();
      if (st.bubble) {
        ctx.font = 'bold 15px Nunito, sans-serif'; var w = Math.min(220, ctx.measureText(st.bubble.t).width + 24), bx = Math.min(470 - w, Math.max(10, sx(st.x) + 14)), by = Math.max(8, sy(st.y) - 62);
        ctx.fillStyle = '#fff'; ctx.strokeStyle = '#999'; ctx.lineWidth = 1.5; ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(bx, by, w, 34, 14); else ctx.rect(bx, by, w, 34); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#222'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText(st.bubble.t.slice(0, 26), bx + 12, by + 17);
        if (st.bubble.think) { ctx.beginPath(); ctx.arc(bx + 6, by + 40, 4, 0, 7); ctx.fillStyle = '#fff'; ctx.fill(); ctx.stroke(); }
      }
      xyEl.innerHTML = 'x: ' + Math.round(st.x) + ' &nbsp; y: ' + Math.round(st.y) + ' &nbsp; direction: ' + Math.round(st.dir);
    }
    function line(x1, y1, x2, y2) {
      if (!st.pen) return;
      tctx.strokeStyle = st.color; tctx.lineWidth = st.size; tctx.lineCap = 'round'; tctx.beginPath(); tctx.moveTo(sx(x1), sy(y1)); tctx.lineTo(sx(x2), sy(y2)); tctx.stroke();
      st.segs.push({ x1: x1, y1: y1, x2: x2, y2: y2, color: st.color, size: st.size });
    }
    function clampX(x) { return Math.max(-240, Math.min(240, x)); } function clampY(y) { return Math.max(-180, Math.min(180, y)); }
    function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
    var frame = function () { return speed === 0 ? Promise.resolve() : sleep(speed === 1 ? 16 : 40); };
    function checkTargets() { if (M.targets && st.hit < M.targets.length) { var t = M.targets[st.hit]; if (Math.hypot(st.x - t[0], st.y - t[1]) < 12) st.hit++; } }
    async function moveTo(nx, ny, frames) {
      nx = clampX(nx); ny = clampY(ny); var x0 = st.x, y0 = st.y;
      if (speed === 0 || frames <= 1) { line(x0, y0, nx, ny); st.x = nx; st.y = ny; checkTargets(); return; }
      var px = x0, py = y0;
      for (var f = 1; f <= frames; f++) { if (stopFlag) return; var x = x0 + (nx - x0) * f / frames, y = y0 + (ny - y0) * f / frames; st.x = x; st.y = y; drawStage(); await frame(); }
      line(x0, y0, nx, ny); st.x = nx; st.y = ny; checkTargets(); drawStage();
    }
    var ops = 0;
    async function run(arr) {
      for (var i = 0; i < arr.length; i++) {
        if (stopFlag) return; var n = arr[i], v = n.v.map(function (x) { return typeof x === 'string' && x !== '' && !isNaN(+x) && BDEF[n.k].t.indexOf('%t') < 0 ? +x : x; });
        var num = function (k) { var q = +v[k]; return isNaN(q) ? 0 : q; };
        ops++; if (ops > 20000) { stopFlag = true; return; }
        switch (n.k) {
          case 'move': var r = st.dir * Math.PI / 180; await moveTo(st.x + Math.sin(r) * num(0), st.y + Math.cos(r) * num(0), Math.min(20, Math.max(2, Math.abs(num(0)) / 8))); break;
          case 'right': st.dir = ((st.dir + num(0)) % 360 + 540) % 360 - 180; break;
          case 'left': st.dir = ((st.dir - num(0)) % 360 + 540) % 360 - 180; break;
          case 'goto': await moveTo(num(0), num(1), 1); break;
          case 'glide': await moveTo(num(1), num(2), Math.max(2, Math.round(num(0) * (speed === 1 ? 60 : 25)))); break;
          case 'point': st.dir = ((num(0)) % 360 + 540) % 360 - 180; break;
          case 'chx': await moveTo(st.x + num(0), st.y, 4); break;
          case 'chy': await moveTo(st.x, st.y + num(0), 4); break;
          case 'say': case 'think': st.said.push(String(v[0])); st.bubble = { t: String(v[0]), think: n.k === 'think' }; drawStage(); if (speed) await sleep(Math.min(3, num(1)) * (speed === 1 ? 700 : 1000)); st.bubble = null; break;
          case 'grow': st.scale = Math.max(20, Math.min(300, st.scale + num(0))); break;
          case 'costume': st.costume = 1 - st.costume; break;
          case 'erase': tctx.clearRect(0, 0, 480, 360); st.segs = []; break;
          case 'down': st.pen = true; line(st.x, st.y, st.x, st.y); break;
          case 'up': st.pen = false; break;
          case 'color': st.color = COLORS[v[0]] || '#2563EB'; break;
          case 'chcolor': st.hue = (st.hue + num(0) * 3.6) % 360; st.color = 'hsl(' + Math.round(st.hue) + ',85%,48%)'; break;
          case 'psize': st.size = Math.max(1, Math.min(200, num(0))); break;
          case 'stamp': tctx.save(); tctx.fillStyle = '#C2410C'; tctx.beginPath(); tctx.arc(sx(st.x), sy(st.y), 12, 0, 7); tctx.fill(); tctx.restore(); break;
          case 'repeat': for (var t = 0; t < Math.min(500, Math.max(0, Math.round(num(0)))); t++) { if (stopFlag) return; await run(n.kids); if (speed === 0 && t % 20 === 0) await sleep(0); } break;
          case 'wait': if (speed) await sleep(Math.min(3, num(0)) * 1000); break;
        }
        drawStage(); if (speed) await frame();
      }
    }
    function showChecks(done) {
      if (!M.checks.length) { checksEl.innerHTML = ''; return; }
      var all = true, html = '<h4>Mission checklist</h4><ul>';
      M.checks.forEach(function (c, i) { var ok = done && !!c[1](st, script); var core = c[0].indexOf('⭐⭐') !== 0; if (core && !ok) all = false; html += '<li class="' + (ok ? 'ok' : '') + '">' + (ok ? '✅' : '⬜') + ' ' + c[0] + '</li>'; });
      checksEl.innerHTML = html + '</ul>';
      if (done && all) { checksEl.insertAdjacentHTML('beforeend', '<div class="result ok"><b>Mission complete! 🎉</b> Now try the same thing in real Scratch.</div>'); if (!get(mkey, false)) { set(mkey, true); onChange(); } confetti(el); }
      else if (done) checksEl.insertAdjacentHTML('beforeend', '<div class="result bad">Not yet. Look at the checklist, change your script and press ⚑ Go again.</div>');
    }
    $('.gf', el).addEventListener('click', async function () {
      if (running) return; running = true; stopFlag = false; ops = 0; fresh(); drawStage(); el.classList.add('running');
      try { await run(script); } catch (e) {}
      running = false; el.classList.remove('running'); drawStage(); showChecks(true);
      if (ops > 20000) checksEl.insertAdjacentHTML('afterbegin', '<div class="result bad">Your script ran too many steps. Check your repeat numbers!</div>');
    });
    $('.stop', el).addEventListener('click', function () { stopFlag = true; });
    $('.spd', el).addEventListener('click', function (e) { speed = speed === 1 ? 0 : speed === 0 ? 2 : 1; e.target.textContent = speed === 1 ? '🐢 Normal' : speed === 0 ? '🐇 Turbo' : '🐌 Slow'; });
    $('.clr', el).addEventListener('click', function () { if (running) return; fresh(); drawStage(); showChecks(false); });
    $('.st-reset', el).addEventListener('click', function () { if (running) return; script = JSON.parse(JSON.stringify(M.starter || [])); sel = null; save(); fresh(); drawScript(); drawStage(); showChecks(false); });
    cv.addEventListener('mousemove', function (e) { var r = cv.getBoundingClientRect(), x = Math.round((e.clientX - r.left) / r.width * 480 - 240), y = Math.round(180 - (e.clientY - r.top) / r.height * 360); xyEl.innerHTML = 'mouse x: ' + x + ' &nbsp; mouse y: ' + y; });
    cv.addEventListener('mouseleave', drawStage);
    curCat = null; drawPal(); fresh(); drawScript(); drawStage(); showChecks(false);
    if (get(mkey, false)) checksEl.insertAdjacentHTML('afterbegin', '<p class="t-hint">✅ You completed this mission before. Try a shorter script!</p>');
  }
  $$('[data-tool="stage"]').forEach(Stage);

  /* ---------------------------------------------------------------- Block puzzle (Parsons) */
  $$('[data-tool="parsons"]').forEach(function (el) {
    var box = $('.pz', el), r = $('.pz-r', el), picked = null, dragEl = null;
    function rows() { return $$('.pz-row', box); }
    rows().forEach(function (row) {
      row.addEventListener('dragstart', function (e) { dragEl = row; row.classList.add('drag'); try { e.dataTransfer.setData('text/plain', ''); } catch (x) {} });
      row.addEventListener('dragend', function () { row.classList.remove('drag'); dragEl = null; });
      row.addEventListener('dragover', function (e) { e.preventDefault(); if (!dragEl || dragEl === row) return; var b = row.getBoundingClientRect(); box.insertBefore(dragEl, e.clientY < b.top + b.height / 2 ? row : row.nextSibling); });
      row.addEventListener('click', function () {
        if (!picked) { picked = row; row.classList.add('picked'); return; }
        if (picked === row) { row.classList.remove('picked'); picked = null; return; }
        var all = rows(); if (all.indexOf(picked) < all.indexOf(row)) box.insertBefore(picked, row.nextSibling); else box.insertBefore(picked, row);
        picked.classList.remove('picked'); picked = null; r.hidden = true;
      });
    });
    $('.pz-check', el).addEventListener('click', function () {
      var ks = rows().map(function (x) { return +x.getAttribute('data-k'); }), ok = ks.every(function (k, i) { return k === i; });
      rows().forEach(function (x, i) { x.classList.remove('good', 'badrow'); x.classList.add(+x.getAttribute('data-k') === i ? 'good' : 'badrow'); });
      r.hidden = false; mark(r, ok);
      var first = ks.findIndex(function (k, i) { return k !== i; });
      r.innerHTML = ok ? '<b>Perfect order! 🎉</b> That script would work in Scratch.' : '<b>Not yet.</b> The green blocks are in the right place. Look at block ' + (first + 1) + ' first.';
      if (ok) { confetti(el); set('pz:' + PAGE + ':' + location.hash, true); onChange(); }
    });
    $('.pz-shuffle', el).addEventListener('click', function () { shuffle(rows()).forEach(function (x) { x.classList.remove('good', 'badrow'); box.appendChild(x); }); r.hidden = true; });
  });

  /* ---------------------------------------------------------------- Bug hunt */
  $$('[data-tool="bughunt"]').forEach(function (el) {
    var bug = +el.getAttribute('data-bug'), r = $('.bug-r', el), fix = $('.bug-fix', el), tries = 0, done = false;
    $$('[data-line]', el).forEach(function (b) {
      b.classList.add('clickable');
      b.addEventListener('click', function (e) {
        e.stopPropagation(); if (done) return; tries++;
        if (+b.getAttribute('data-line') === bug) { done = true; b.classList.add('found'); r.hidden = false; mark(r, true); r.innerHTML = '<b>You found the bug! 🐞✅</b>' + (tries === 1 ? ' First try, Bug Hunter!' : ''); fix.hidden = false; confetti(el); }
        else { b.classList.add('nope'); setTimeout(function () { b.classList.remove('nope'); }, 600); r.hidden = false; mark(r, false); r.innerHTML = 'That block is fine. Read the script out loud and try again.'; }
      });
    });
    $('.bug-again', el).addEventListener('click', function () { done = false; tries = 0; r.hidden = true; fix.hidden = true; $$('.found', el).forEach(function (x) { x.classList.remove('found'); }); });
  });

  /* ---------------------------------------------------------------- Coordinates game */
  $$('[data-tool="coords"]').forEach(function (el) {
    el.innerHTML = '<p class="xy-q"></p><div class="xy-wrap"><canvas width="480" height="360" class="xy-cv"></canvas><div class="xy-opts opts"></div></div><div class="result xy-r" hidden=""></div><div class="row"><button class="btn ghost xy-next" type="button">Next</button><span class="xy-s"></span></div>';
    var cv = $('.xy-cv', el), ctx = cv.getContext('2d'), q = $('.xy-q', el), opts = $('.xy-opts', el), r = $('.xy-r', el), s = $('.xy-s', el), cur = null, right = 0, streak = 0, answered = false;
    function X(x) { return 240 + x; } function Y(y) { return 180 - y; }
    function grid(mark2) {
      ctx.fillStyle = '#FFFDF7'; ctx.fillRect(0, 0, 480, 360); ctx.font = '10px sans-serif'; ctx.fillStyle = '#888'; ctx.textAlign = 'center';
      for (var gx = -240; gx <= 240; gx += 40) { ctx.strokeStyle = gx === 0 ? '#555' : 'rgba(0,0,0,.08)'; ctx.lineWidth = gx === 0 ? 2 : 1; ctx.beginPath(); ctx.moveTo(X(gx), 0); ctx.lineTo(X(gx), 360); ctx.stroke(); if (gx % 80 === 0 && gx) ctx.fillText(gx, X(gx), Y(0) + 12); }
      for (var gy = -180; gy <= 180; gy += 40) { ctx.strokeStyle = gy === 0 ? '#555' : 'rgba(0,0,0,.08)'; ctx.lineWidth = gy === 0 ? 2 : 1; ctx.beginPath(); ctx.moveTo(0, Y(gy)); ctx.lineTo(480, Y(gy)); ctx.stroke(); if (gy % 80 === 0 && gy) ctx.fillText(gy, X(0) - 14, Y(gy) + 4); }
      ctx.fillStyle = '#4C97FF'; ctx.font = 'bold 12px sans-serif'; ctx.fillText('x →', 462, Y(0) - 6); ctx.fillText('y ↑', X(0) + 16, 12);
      if (mark2) mark2();
    }
    function star(x, y, em) { ctx.font = '26px serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(em || '⭐', X(x), Y(y)); ctx.textBaseline = 'alphabetic'; }
    function round20(v) { return Math.round(v / 20) * 20; }
    function next() {
      answered = false; r.hidden = true; opts.innerHTML = '';
      var x = round20(rnd(-220, 220)), y = round20(rnd(-160, 160));
      cur = { x: x, y: y, mode: Math.random() < 0.5 ? 'click' : 'pick' };
      if (cur.mode === 'click') { q.innerHTML = '👆 Click on the Stage where <b>x = ' + x + '</b> and <b>y = ' + y + '</b>'; grid(); }
      else {
        q.innerHTML = '🔍 What are the coordinates of the 🥭 mango?'; grid(function () { star(x, y, '🥭'); });
        var choices = shuffle([[x, y], [y <= 180 && y >= -180 && x >= -180 && x <= 180 ? y : -x, x >= -180 && x <= 180 ? x : y], [-x, y], [x, -y]].filter(function (c, i, a) { return a.findIndex(function (d) { return d[0] === c[0] && d[1] === c[1]; }) === i; }));
        choices.forEach(function (c) { var b = E('button', '', 'x: ' + c[0] + ', y: ' + c[1]); b.type = 'button'; b.addEventListener('click', function () { if (answered) return; answered = true; score(c[0] === x && c[1] === y, b); }); opts.appendChild(b); });
      }
    }
    function score(ok, b) {
      if (ok) { right++; streak++; } else streak = 0;
      r.hidden = false; mark(r, ok); r.innerHTML = ok ? '<b>Correct! 🎯</b>' : '<b>Not quite.</b> It was x: ' + cur.x + ', y: ' + cur.y + '. Remember: x goes left–right, y goes up–down.';
      if (b) { $$('button', opts).forEach(function (x) { x.disabled = true; if (x.textContent === 'x: ' + cur.x + ', y: ' + cur.y) x.classList.add('right'); }); if (!ok) b.classList.add('wrong'); }
      s.textContent = right + ' correct · streak ' + streak; if (streak > get('xy-best', 0)) set('xy-best', streak); if (streak === 5) confetti(el);
    }
    cv.addEventListener('click', function (e) {
      if (!cur || cur.mode !== 'click' || answered) return; answered = true;
      var rc = cv.getBoundingClientRect(), x = (e.clientX - rc.left) / rc.width * 480 - 240, y = 180 - (e.clientY - rc.top) / rc.height * 360;
      var ok = Math.hypot(x - cur.x, y - cur.y) <= 25;
      grid(function () { star(cur.x, cur.y, '⭐'); ctx.fillStyle = ok ? '#16a34a' : '#dc2626'; ctx.beginPath(); ctx.arc(X(x), Y(y), 6, 0, 7); ctx.fill(); });
      score(ok);
    });
    $('.xy-next', el).addEventListener('click', next); next();
  });

  /* ---------------------------------------------------------------- Shape secret explorer */
  $$('[data-tool="shapes"]').forEach(function (el) {
    el.innerHTML = '<div class="sh-ctrl"><label>Number of sides <input type="range" min="3" max="12" value="4" class="sh-n"> <b class="sh-v">4</b></label><label><input type="checkbox" class="sh-star"> Make it a star (odd numbers only)</label></div><div class="sh-wrap"><canvas width="300" height="300" class="sh-cv"></canvas><div class="sh-info"></div></div>';
    var n = $('.sh-n', el), v = $('.sh-v', el), starB = $('.sh-star', el), cv = $('.sh-cv', el), ctx = cv.getContext('2d'), info = $('.sh-info', el), timer = null;
    var names = { 3: 'triangle', 4: 'square', 5: 'pentagon', 6: 'hexagon', 7: 'heptagon', 8: 'octagon', 9: 'nonagon', 10: 'decagon', 11: 'hendecagon', 12: 'dodecagon' };
    function draw() {
      clearInterval(timer); var k = +n.value, isStar = starB.checked && k % 2 === 1 && k >= 5; v.textContent = k;
      var turn = isStar ? 720 / k * ((k - 1) / 4 > 1 ? 1 : 1) : 360 / k; if (isStar) turn = 180 - 180 / k;
      var len = isStar ? 180 : Math.min(150, 520 / k);
      info.innerHTML = '<p class="sh-big">' + (isStar ? k + '-pointed star' : 'A ' + names[k]) + '</p><p>Turn angle: ' + (isStar ? '<b>180 − 180 ÷ ' + k + ' = ' + (Math.round(turn * 10) / 10) + '°</b>' : '<b>360 ÷ ' + k + ' = ' + (Math.round(turn * 10) / 10) + '°</b>') + '</p>' +
        '<div class="sb sm"><div class="scripts"><div class="script"><div class="blk c-pen"><span class="tx">pen down</span></div><div class="cblk c-control"><div class="chead c-control"><span class="tx">repeat</span><span class="in-n">' + k + '</span></div><div class="cin c-control"><div class="blk c-motion"><span class="tx">move</span><span class="in-n">' + Math.round(len) + '</span><span class="tx">steps</span></div><div class="blk c-motion"><span class="tx">turn ↻</span><span class="in-n">' + (Math.round(turn * 10) / 10) + '</span><span class="tx">degrees</span></div></div><div class="cfoot c-control">↻</div></div></div></div></div>';
      var pts = [], x = 0, y = 0, d = 0; for (var i = 0; i <= k; i++) { pts.push([x, y]); x += Math.cos(d) * len; y += Math.sin(d) * len; d += turn * Math.PI / 180; }
      var xs = pts.map(function (p) { return p[0]; }), ys = pts.map(function (p) { return p[1]; }), cx = (Math.max.apply(null, xs) + Math.min.apply(null, xs)) / 2, cy = (Math.max.apply(null, ys) + Math.min.apply(null, ys)) / 2;
      var step = 0; ctx.clearRect(0, 0, 300, 300); ctx.lineWidth = 4; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      timer = setInterval(function () { step++; if (step > k) { clearInterval(timer); return; } ctx.strokeStyle = 'hsl(' + (step * 360 / k) + ',80%,45%)'; ctx.beginPath(); ctx.moveTo(150 + pts[step - 1][0] - cx, 150 - pts[step - 1][1] + cy); ctx.lineTo(150 + pts[step][0] - cx, 150 - pts[step][1] + cy); ctx.stroke(); }, 180);
    }
    n.addEventListener('input', draw); starB.addEventListener('change', draw); draw();
  });

  /* ---------------------------------------------------------------- Badge board */
  $$('[data-tool="badges"]').forEach(function (el) {
    var list = JSON.parse(el.getAttribute('data-list')), pass = 0.6;
    function earned(b) { var right = 0, ans = 0; b.a.forEach(function (a, i) { var v; try { v = JSON.parse(localStorage.getItem(NS + 'lms:' + b.k + ':' + i)); } catch (e) { v = null; } if (v !== null && v !== undefined) { ans++; if (v === a) right++; } }); return ans === b.a.length && right / b.a.length >= pass; }
    var levels = {}; list.forEach(function (b) { (levels[b.l] = levels[b.l] || []).push(b); });
    var html = '', total = 0;
    Object.keys(levels).forEach(function (l) {
      var bs = levels[l], got = bs.filter(earned).length; total += got;
      html += '<div class="bb-level"><h4>' + bs[0].u + ' <small>' + got + ' of ' + bs.length + ' badges</small></h4><div class="bb-grid">' + bs.map(function (b) { var e = earned(b); return '<a class="bb' + (e ? ' got' : '') + '" href="#i-' + b.id + '" title="' + escH(b.t) + '"><span class="bb-em">' + (e ? b.e : '🔒') + '</span><span class="bb-n">' + escH(b.b) + '</span></a>'; }).join('') + '</div>' + (got === bs.length ? '<div class="result ok">🏅 Level complete! Ask your instructor for your certificate.</div>' : '') + '</div>';
    });
    el.innerHTML = '<p class="bb-total">You have won <b>' + total + '</b> of ' + list.length + ' badges.</p>' + html;
  });

  /* ---------- Inline "check your understanding" questions ---------- */
  $$('.cq').forEach(function (q) {
    var ans = parseInt(q.getAttribute('data-ans'), 10), btns = $$('.opts button', q), why = $('.why', q);
    btns.forEach(function (b, bi) {
      b.type = 'button';
      b.addEventListener('click', function () {
        btns.forEach(function (x, k) { x.disabled = true; if (k === ans) x.classList.add('right'); if (k === bi && bi !== ans) x.classList.add('wrong'); });
        if (why) { why.hidden = false; why.insertAdjacentHTML('afterbegin', '<b class="verdict">' + (bi === ans ? 'Correct. ' : 'Not quite. ') + '</b>'); }
      });
    });
  });

  /* ---------- Copy buttons on code blocks ---------- */
  $$('.codeblock').forEach(function (cb) {
    if (cb.classList.contains('out')) return;
    var b = document.createElement('button'); b.type = 'button'; b.className = 'copy'; b.textContent = 'Copy';
    b.addEventListener('click', function () {
      var txt = $('code', cb).textContent.replace(/^\$ /gm, '');
      try { navigator.clipboard.writeText(txt).then(function () { b.textContent = 'Copied'; setTimeout(function () { b.textContent = 'Copy'; }, 1500); }, function () { b.textContent = 'Select and copy'; }); } catch (e) { b.textContent = 'Select and copy'; }
    });
    cb.appendChild(b);
  });

};
