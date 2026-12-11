(function () {
  'use strict';
  var C = window.LMS_COURSES[0];
  var NS = C.storageNs, PG = C.storagePage;
  function get(k, d) { try { var v = localStorage.getItem(NS + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } }
  function set(k, v) { try { localStorage.setItem(NS + k, JSON.stringify(v)); } catch (e) {} }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  var $ = function (s, r) { return (r || document).querySelector(s); };

  /* ---------- index ---------- */
  var ITEMS = [], BYID = {}, MODBY = {};
  C.modules.forEach(function (m, mi) {
    MODBY[m.id] = m; m.index = mi;
    m.items.forEach(function (it) { it.module = m; it.pos = ITEMS.length; ITEMS.push(it); BYID[it.id] = it; });
  });

  /* ---------- icons ---------- */
  var IC = {
    page: '<path d="M6 3h9l4 4v14H6z"/><path d="M15 3v4h4M9 12h7M9 16h7"/>',
    lab: '<path d="M14.5 4.5l5 5-9.5 9.5H5v-5z"/><path d="M12.5 6.5l5 5"/>',
    quiz: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .9-1 1.6V14M12 17.2v.3"/>',
    tool: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 7h8M8 12h2M12 12h2M16 12h0M8 16h2M12 16h2M16 16h0"/>',
    practice: '<path d="M4 19l4-1 11-11-3-3L5 15z"/><path d="M14 6l3 3"/>',
    home: '<path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/>',
    modules: '<path d="M4 5h16M4 12h16M4 19h16"/>',
    grades: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
    account: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4-6 8-6s7 2 8 6"/>',
    lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>'
  };
  function icon(n, cls) { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"' + (cls ? ' class="' + cls + '"' : '') + '>' + IC[n] + '</svg>'; }
  function stIcon(state) {
    if (state === 'done') return '<span class="st" title="Done"><svg viewBox="0 0 24 24" aria-label="Done"><circle cx="12" cy="12" r="10" style="fill:var(--ok)"/><path d="M7.5 12.5l3 3 6-6.5" fill="none" style="stroke:var(--card)" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg></span>';
    if (state === 'partial') return '<span class="st" title="In progress"><svg viewBox="0 0 24 24" aria-label="In progress"><circle cx="12" cy="12" r="9" fill="none" style="stroke:var(--warn)" stroke-width="2"/><path d="M12 3a9 9 0 0 1 0 18z" style="fill:var(--warn)"/></svg></span>';
    if (state === 'fail') return '<span class="st" title="Below pass mark"><svg viewBox="0 0 24 24" aria-label="Below pass mark"><circle cx="12" cy="12" r="9" fill="none" style="stroke:var(--bad)" stroke-width="2"/><path d="M9 9l6 6M15 9l-6 6" style="stroke:var(--bad)" stroke-width="2" stroke-linecap="round"/></svg></span>';
    if (state === 'locked') return '<span class="st" title="Locked">' + icon('lock') + '</span>';
    return '<span class="st" title="Not started"><svg viewBox="0 0 24 24" aria-label="Not started"><circle cx="12" cy="12" r="9" fill="none" style="stroke:var(--line)" stroke-width="2"/></svg></span>';
  }
  var TYPE = { page: 'Notes', lab: 'Build', quiz: 'Badge quiz', tool: 'Play', practice: 'More practice' };

  /* ---------- progress ---------- */
  function labDone(it) { var n = 0; for (var i = 0; i < it.steps; i++) if (get(PG + ':' + it.labKey + ':' + i, false)) n++; return n; }
  function quizStat(it) {
    var answered = 0, right = 0;
    it.answers.forEach(function (a, n) { var p = get(PG + ':' + it.quizKey + ':' + n, null); if (p !== null && p !== undefined) { answered++; if (p === a) right++; } });
    return { answered: answered, right: right, total: it.answers.length };
  }
  function state(it) {
    if (it.type === 'lab') { var d = labDone(it); return d === it.steps ? 'done' : d ? 'partial' : 'todo'; }
    if (it.type === 'quiz') { var q = quizStat(it); if (q.answered < q.total) return q.answered ? 'partial' : 'todo'; return q.right / q.total >= C.passMark ? 'done' : 'fail'; }
    return get('lms-viewed:' + it.id, false) ? 'done' : 'todo';
  }
  function score(it) {
    if (it.type === 'lab') return it.points ? Math.round(labDone(it) / it.steps * it.points * 10) / 10 : 0;
    if (it.type === 'quiz') return quizStat(it).right;
    return 0;
  }
  function unlocked(m) {
    if (get('lms-nolocks', false) || !m.prereq) return true;
    return state(BYID[m.prereq]) === 'done';
  }
  function modStat(m) { var d = 0; m.items.forEach(function (it) { if (state(it) === 'done') d++; }); return { done: d, total: m.items.length }; }
  function courseStat() {
    var done = 0, labs = 0, labsDone = 0, quizzes = 0, passed = 0, pts = 0, ptsMax = 0;
    ITEMS.forEach(function (it) {
      var s = state(it); if (s === 'done') done++;
      if (it.type === 'lab' && it.points) { labs++; if (s === 'done') labsDone++; }
      if (it.type === 'quiz') { quizzes++; if (s === 'done') passed++; }
      if (it.points) { pts += score(it); ptsMax += it.points; }
    });
    return { done: done, total: ITEMS.length, pct: Math.round(done * 100 / ITEMS.length), labs: labs, labsDone: labsDone, quizzes: quizzes, passed: passed, pts: Math.round(pts * 10) / 10, ptsMax: ptsMax };
  }
  function nextUp() {
    for (var i = 0; i < ITEMS.length; i++) { var it = ITEMS[i]; if (!unlocked(it.module)) return { it: it, locked: true }; if (state(it) !== 'done') return { it: it, locked: false }; }
    return null;
  }
  function prereqText(m) {
    var q = BYID[m.prereq];
    return 'Unlocks when you score ' + Math.round(C.passMark * 100) + '% or more in <a href="#i-' + q.id + '">' + esc(q.title) + '</a>';
  }

  /* ---------- shell ---------- */
  var app = document.getElementById('lms');
  app.innerHTML =
    '<header class="app-top"><div class="app-top-in">' +
      '<a class="app-brand" href="#home">Digitika <b>Learn</b></a>' +
      '<span class="app-course">' + esc(C.title) + '</span>' +
      '<button class="menu-btn" type="button" aria-expanded="false" aria-controls="rail">Sessions</button>' +
      '<div class="app-prog"><div class="bar"><i></i></div><span class="pct">0%</span></div>' +
    '</div></header>' +
    '<div class="shell"><aside class="rail" id="rail">' +
      '<nav class="tabs" aria-label="Course">' +
        '<a href="#home" data-tab="home">' + icon('home') + 'Home</a>' +
        '<a href="#modules" data-tab="modules">' + icon('modules') + 'Modules</a>' +
        '<a href="#grades" data-tab="grades">' + icon('grades') + 'Grades</a>' +
        '<a href="#account" data-tab="account">' + icon('account') + 'Account</a>' +
      '</nav>' +
      '<div class="weeks-box"><h4>Sessions</h4><nav class="weeklist" aria-label="Sessions"></nav></div>' +
    '</aside><main class="view" id="view" tabindex="-1"></main></div>';
  var view = $('#view'), rail = $('#rail'), menuBtn = $('.menu-btn');
  menuBtn.addEventListener('click', function () { var o = rail.classList.toggle('open'); menuBtn.setAttribute('aria-expanded', o); });

  function refreshChrome(activeMod, tab) {
    var cs = courseStat();
    $('.app-prog .bar i').style.width = cs.pct + '%';
    $('.app-prog .pct').textContent = cs.pct + '%';
    Array.prototype.forEach.call(document.querySelectorAll('.tabs a'), function (a) { if (a.getAttribute('data-tab') === tab) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    var wl = $('.weeklist');
    wl.innerHTML = C.modules.map(function (m) {
      var u = unlocked(m), s = modStat(m), st = !u ? 'locked' : s.done === s.total ? 'done' : s.done ? 'partial' : 'todo';
      var first = m.items[0];
      return '<a href="#i-' + first.id + '" class="' + (m.id === activeMod ? 'on ' : '') + (u ? '' : 'locked') + '">' + stIcon(st) + '<span>' + esc(m.title.replace(/^(Session [\d.]+):.*/, '$1')) + '<br><small style="color:var(--ink-2);font-weight:400">' + esc(m.title.replace(/^Session [\d.]+: /, '')) + '</small></span><span class="n">' + s.done + '/' + s.total + '</span></a>';
    }).join('');
  }

  /* ---------- today panel ---------- */
  var WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  function todayPanel(nu) {
    var m = nu ? nu.it.module : C.modules[C.modules.length - 1];
    if (nu && nu.locked) {
      // current week is the last unlocked one
      for (var i = m.index - 1; i >= 0; i--) if (unlocked(C.modules[i])) { m = C.modules[i]; break; }
    }
    var wd = WEEKDAYS[new Date().getDay()], items, head, sub;
    if (!m.days) {
      items = m.id === 'start' ? m.items : m.items.filter(function (it) { return state(it) !== 'done'; }); if (!items.length) items = m.items; head = m.id === 'start' ? 'Start here' : 'Up next: ' + m.title; sub = m.id === 'start' ? 'Read these first, then start Session 1.1.' : 'Warm-up, learn, build, play, then win the badge!';
    } else if (m.days.indexOf(wd) >= 0) {
      items = m.items.filter(function (it) { return it.day === wd; });
      head = 'Today: ' + wd + ', ' + m.title.replace(/:.*/, '');
      sub = wd === 'Friday' ? 'Project day: finish the project, show it to the instructor, then take the weekly quiz.' : 'Here is what to do in class today.';
    } else {
      items = m.items.filter(function (it) { return state(it) !== 'done'; });
      head = 'Weekend: catch up on ' + m.title.replace(/:.*/, '');
      sub = items.length ? 'Finish anything left from this week, then try the practice tools and "More practice" ideas.' : 'You have finished this week. Use the practice tools to stay sharp.';
    }
    var rows = items.length ? itemsWithDays(items, false) : '';
    return '<section class="mod-card today" style="margin-top:24px"><div class="mod-head"><h3>' + esc(head) + '</h3>' + (m.days ? '<span class="meta">' + esc(m.title.replace(/^Week \d+: /, '')) + '</span>' : '') + '<span class="req">' + esc(sub) + '</span></div>' +
      (rows ? '<ul class="items">' + rows + '</ul>' : '') + '</section>';
  }

  /* ---------- views ---------- */
  function viewHome() {
    var cs = courseStat(), nu = nextUp(), name = get('lms-name', '');
    var html = '<div class="course-hero">' +
      '<p class="provider">' + esc(C.provider) + '</p>' +
      '<h1>' + (name ? 'Karibu, ' + esc(name.split(' ')[0]) + '!' : esc(C.title)) + '</h1>' +
      '<p class="lead" style="margin:0">' + (name ? esc(C.title) + '. ' : '') + esc(C.summary) + '</p>';
    if (nu) {
      html += '<div class="continue"><div class="what"><small>' + (cs.done ? 'Continue where you left off' : 'Start here') + (nu.it.module.title !== 'Start here' ? ' · ' + esc(nu.it.module.title) : '') + '</small><b>' + esc(nu.it.title) + '</b></div>' +
        (nu.locked ? '<span class="note">' + prereqText(nu.it.module) + '</span>' : '<a class="btn" href="#i-' + nu.it.id + '">' + (cs.done ? 'Continue' : 'Start the course') + '</a>') + '</div>';
    } else {
      html += '<div class="continue"><div class="what"><b>Amazing! You finished every session. 🏆</b><small>Show your projects at the showcase and keep creating!</small></div><a class="btn" href="#grades">See my grades</a></div>';
    }
    html += '<div class="stats">' +
      '<div class="stat"><div class="v">' + cs.pct + '%</div><div class="l">of the course done (' + cs.done + ' of ' + cs.total + ' items)</div></div>' +
      '<div class="stat"><div class="v">' + cs.labsDone + '/' + cs.labs + '</div><div class="l">builds completed</div></div>' +
      '<div class="stat"><div class="v">' + cs.passed + '/' + cs.quizzes + '</div><div class="l">badges won</div></div>' +
      '<div class="stat"><div class="v">' + cs.pts + '</div><div class="l">of ' + cs.ptsMax + ' points earned</div></div>' +
      '</div></div>';
    html += todayPanel(nu);
    var units = {};
    C.modules.forEach(function (m) { (units[m.unit] = units[m.unit] || []).push(m); });
    html += '<h2 style="border:0;margin-top:32px;padding-top:0">Course outline</h2><div class="units">';
    Object.keys(units).forEach(function (u) {
      var ms = units[u], d = 0, t = 0;
      ms.forEach(function (m) { var s = modStat(m); d += s.done; t += s.total; });
      var weeks = ms.map(function (m) { return m.week; }).filter(Boolean);
      html += '<a class="unit-row" href="#modules"><span><b>' + esc(u) + '</b><br><small>' + (weeks.length ? 'Weeks ' + weeks[0] + (weeks.length > 1 ? '–' + weeks[weeks.length - 1] : '') + ' · ' : '') + d + ' of ' + t + ' items done</small></span>' +
        '<span class="note">' + Math.round(d * 100 / t) + '%</span><span class="mini"><i style="width:' + Math.round(d * 100 / t) + '%"></i></span></a>';
    });
    html += '</div>';
    view.innerHTML = html;
    refreshChrome(null, 'home');
  }

  function shortTitle(it) { return it.day ? it.title.replace(new RegExp('^' + it.day + ': '), '').replace(/^Friday project: /, 'Project: ') : it.title; }
  function dayLabel(d) { return d === 'Friday' ? 'Friday · Project day' : d; }
  function itemsWithDays(its, locked) {
    var out = '', last = null;
    its.forEach(function (it) {
      if (it.day && it.day !== last) { out += '<li class="dayrow' + (it.day === 'Friday' ? ' fri' : '') + '">' + dayLabel(it.day) + '</li>'; last = it.day; }
      out += itemRow(it, locked);
    });
    return out;
  }
  function itemRow(it, locked) {
    var meta = TYPE[it.type];
    if (it.type === 'lab') meta = (it.points ? it.points + ' pts · ' : '') + it.steps + ' steps';
    if (it.type === 'quiz') { var q = quizStat(it); meta = q.answered === q.total ? q.right + '/' + q.total + ' correct' : it.answers.length + ' questions'; }
    var ic = '<span class="ic">' + icon(it.type) + '</span>';
    if (locked) return '<li><div class="lockrow">' + ic + '<span class="t">' + esc(shortTitle(it)) + '</span><span class="k">' + meta + '</span>' + stIcon('locked') + '</div></li>';
    return '<li><a href="#i-' + it.id + '">' + ic + '<span class="t">' + esc(shortTitle(it)) + '</span><span class="k">' + meta + '</span>' + stIcon(state(it)) + '</a></li>';
  }
  function viewModules(filter) {
    var f = (filter || '').trim().toLowerCase();
    var html = '<h1>Modules</h1><p class="lead">Every session of the course. Pass each session\'s badge quiz with ' + Math.round(C.passMark * 100) + '% or more to unlock the next session.</p>' +
      '<div class="filter"><label for="flt" class="sr" style="position:absolute;left:-9999px">Search the course</label><input id="flt" type="search" placeholder="Search, e.g. loop, sprite, clone, maze" value="' + esc(filter || '') + '" autocomplete="off"></div><div id="modlist">';
    var lastUnit = null, any = false;
    C.modules.forEach(function (m) {
      var its = m.items.filter(function (it) { return !f || it.title.toLowerCase().indexOf(f) >= 0 || (it.content || '').toLowerCase().replace(/<[^>]+>/g, ' ').indexOf(f) >= 0; });
      if (!its.length) return;
      any = true;
      if (m.unit !== lastUnit) { html += '<h2 class="unit-h" style="border:0;padding:0">' + esc(m.unit) + '</h2>'; lastUnit = m.unit; }
      var u = unlocked(m), s = modStat(m);
      html += '<section class="mod-card' + (u ? '' : ' locked') + '" id="m-' + m.id + '"><div class="mod-head"><h3>' + esc(m.title) + '</h3><span class="meta">' + s.done + ' of ' + s.total + ' done</span>' +
        (m.prereq && !get('lms-nolocks', false) ? '<span class="req">' + icon('lock') + ' ' + (u ? 'Unlocked: you passed ' + esc(BYID[m.prereq].title) : prereqText(m)) + '</span>' : '') +
        '</div><ul class="items">' + itemsWithDays(its, !u) + '</ul></section>';
    });
    if (!any) html += '<p class="note">Nothing matches "' + esc(filter) + '". Try a shorter word.</p>';
    html += '</div>';
    view.innerHTML = html;
    var inp = $('#flt');
    inp.addEventListener('input', function () { var pos = inp.selectionStart; viewModules(inp.value); var n = $('#flt'); n.focus(); try { n.setSelectionRange(pos, pos); } catch (e) {} });
    refreshChrome(null, 'modules');
  }

  function reqBar(it) {
    var s = state(it), txt;
    if (it.type === 'lab') { var d = labDone(it); txt = s === 'done' ? 'Lab complete: all ' + it.steps + ' steps ticked' + (it.points ? ' · ' + it.points + ' of ' + it.points + ' pts' : '') : 'To complete: tick all ' + it.steps + ' steps as you finish them (' + d + ' done)'; }
    else if (it.type === 'quiz') { var q = quizStat(it); txt = s === 'done' ? 'Passed: ' + q.right + ' of ' + q.total + ' correct' : s === 'fail' ? q.right + ' of ' + q.total + ' correct. You need ' + Math.ceil(q.total * C.passMark) + ' to pass. Press "Try again" below.' : 'To complete: answer all ' + q.total + ' questions and get ' + Math.ceil(q.total * C.passMark) + ' or more right'; }
    else txt = 'Done: you have viewed this page';
    return '<div class="req-bar' + (s === 'done' ? ' done' : '') + '" role="status">' + stIcon(s) + '<span>' + txt + '</span></div>';
  }
  function viewItem(id) {
    var it = BYID[id]; if (!it) return viewModules();
    var m = it.module;
    rail.classList.remove('open'); menuBtn.setAttribute('aria-expanded', 'false');
    var crumbs = '<nav class="crumbs" aria-label="Breadcrumb"><a href="#modules">Modules</a><span>›</span><a href="#modules" data-mod="' + m.id + '">' + esc(m.title) + '</a>' + (it.day ? '<span>›</span><span>' + dayLabel(it.day) + '</span>' : '') + '</nav>';
    if (!unlocked(m)) {
      view.innerHTML = crumbs + '<div class="lockbox">' + icon('lock') + '<h1 style="font-size:26px">' + esc(m.title) + ' is locked</h1><p>' + prereqText(m) + '.</p><p class="note">Your instructor can also let you skip ahead: Account › Show all sessions.</p></div>';
      refreshChrome(m.id, 'modules'); return;
    }
    if (it.type === 'page' || it.type === 'tool' || it.type === 'practice') set('lms-viewed:' + it.id, true);
    set('lms-last', it.id);
    var prev = ITEMS[it.pos - 1], next = ITEMS[it.pos + 1];
    var html = crumbs + '<div class="item-head"><span class="chip">' + icon(it.type) + ' ' + (it.kind === 'project' ? 'Showcase project' : TYPE[it.type]) + '</span>' + (it.points ? '<span class="chip">' + it.points + ' pts</span>' : '') + '</div>' +
      '<h1>' + esc(it.title) + '</h1><div id="reqbar">' + reqBar(it) + '</div>' +
      '<div class="item-body" id="itembody">' + it.content + '</div>' +
      '<nav class="pager" aria-label="Previous and next">' +
      (prev ? '<a class="prev" href="#i-' + prev.id + '"><small>← Previous</small><b>' + esc(prev.title) + '</b></a>' : '<span></span>') +
      (next ? '<a class="next" href="#i-' + next.id + '"><small>' + (next.module !== m ? (unlocked(next.module) ? 'Next session →' : 'Next session (locked) →') : 'Next →') + '</small><b>' + esc(next.title) + '</b></a>' : '') +
      '</nav>';
    view.innerHTML = html;
    // remove headings that repeat the item title inside the body
    var body = $('#itembody');
    Array.prototype.forEach.call(body.querySelectorAll('.lab-head h3, .tool-head h3, .quiz-head h3'), function (h) { if (it.title.indexOf(h.textContent.trim()) >= 0 || h.textContent.indexOf('Check yourself') === 0) h.style.display = 'none'; });
    window.initWidgets(body, PG, function () { $('#reqbar').innerHTML = reqBar(it); refreshChrome(m.id, 'modules'); });
    refreshChrome(m.id, 'modules');
  }

  function viewGrades() {
    var cs = courseStat(), name = get('lms-name', '');
    var rows = '', lastUnit = null, uPts = 0, uMax = 0;
    function subtotal() { if (lastUnit !== null) rows += '<tr class="sub"><td colspan="2">' + esc(lastUnit) + ' total</td><td class="num">' + (Math.round(uPts * 10) / 10) + ' / ' + uMax + '</td></tr>'; }
    C.modules.forEach(function (m) {
      m.items.forEach(function (it) {
        if (!(it.type === 'quiz' || (it.type === 'lab' && it.points))) return;
        if (m.unit !== lastUnit) { subtotal(); lastUnit = m.unit; uPts = 0; uMax = 0; }
        var s = state(it), sc = score(it); uPts += sc; uMax += it.points;
        var pill = s === 'done' ? '<span class="pill done">' + (it.type === 'quiz' ? 'Passed' : 'Complete') + '</span>' : s === 'fail' ? '<span class="pill fail">Below 60%</span>' : s === 'partial' ? '<span class="pill part">In progress</span>' : '<span class="pill todo">Not started</span>';
        rows += '<tr><td><a href="#i-' + it.id + '">' + esc(it.title) + '</a><br><small style="color:var(--ink-2)">' + esc(m.title.replace(/:.*/, '')) + '</small></td><td>' + pill + '</td><td class="num">' + sc + ' / ' + it.points + '</td></tr>';
      });
    });
    subtotal();
    view.innerHTML = '<h1>Grades</h1><p class="lead">' + (name ? esc(name) + ' · ' : '') + 'Labs score points for the steps you tick; quizzes score one point per correct answer.</p>' +
      '<div class="stats" style="margin:16px 0"><div class="stat"><div class="v">' + cs.pts + ' / ' + cs.ptsMax + '</div><div class="l">points (' + (cs.ptsMax ? Math.round(cs.pts * 100 / cs.ptsMax) : 0) + '%)</div></div><div class="stat"><div class="v">' + cs.labsDone + '/' + cs.labs + '</div><div class="l">labs complete</div></div><div class="stat"><div class="v">' + cs.passed + '/' + cs.quizzes + '</div><div class="l">badges won</div></div></div>' +
      '<div class="tbl"><table class="gtable"><thead><tr><th>Item</th><th>Status</th><th class="num">Score</th></tr></thead><tbody>' + rows + '</tbody></table></div>' +
      '<p class="note">These are practice scores saved on this device. Your final certificate depends on the instructor-marked module practicals and the final project panel.</p>';
    refreshChrome(null, 'grades');
  }

  function snapshot() {
    var out = {};
    try { for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i); if (k.indexOf(NS) === 0) out[k.slice(NS.length)] = localStorage.getItem(k); } } catch (e) {}
    return btoa(unescape(encodeURIComponent(JSON.stringify(out))));
  }
  function viewAccount(msg) {
    var name = get('lms-name', ''), nol = get('lms-nolocks', false);
    view.innerHTML = '<h1>Account</h1><p class="lead">Your details and progress on this device.</p>' +
      (msg ? '<div class="req-bar done" role="status">' + stIcon('done') + '<span>' + esc(msg) + '</span></div>' : '') +
      '<form class="form" id="f-name"><h3>Your name</h3><div class="field"><label for="nm">Full name (shown on your grades page)</label><input id="nm" value="' + esc(name) + '" autocomplete="name"></div><div><button class="btn" type="submit">Save name</button></div></form>' +
      '<div class="form"><h3>Session locks</h3><label class="toggle"><input type="checkbox" id="nolocks"' + (nol ? ' checked' : '') + '><span>Show all sessions without locks. For instructors, or students catching up with the instructor\'s permission.</span></label></div>' +
      '<div class="form"><h3>Move your progress to another device</h3><p class="note">Progress is saved only in this browser. Copy your progress code here and paste it on your other phone or computer.</p>' +
        '<div class="row" style="margin:0"><button class="btn ghost" type="button" id="copy">Copy my progress code</button></div><textarea class="code" id="code" readonly aria-label="Your progress code"></textarea>' +
        '<div class="field"><label for="paste">Paste a progress code from another device</label><textarea class="code" id="paste"></textarea></div><div><button class="btn" type="button" id="load">Load progress</button></div><p class="note" id="loadmsg"></p></div>' +
      '<div class="form"><h3>Start again</h3><p class="note">Clears every tick, quiz answer and page view on this device.</p><div id="resetbox"><button class="btn ghost" type="button" id="reset">Reset my progress</button></div></div>';
    $('#f-name').addEventListener('submit', function (e) { e.preventDefault(); set('lms-name', $('#nm').value.trim()); viewAccount('Name saved.'); });
    $('#nolocks').addEventListener('change', function (e) { set('lms-nolocks', e.target.checked); refreshChrome(null, 'account'); });
    $('#copy').addEventListener('click', function () {
      var code = snapshot(), ta = $('#code'); ta.value = code;
      try { navigator.clipboard.writeText(code).then(function () { $('#copy').textContent = 'Copied'; }, function () { ta.select(); }); } catch (e) { ta.select(); }
    });
    $('#load').addEventListener('click', function () {
      try {
        var data = JSON.parse(decodeURIComponent(escape(atob($('#paste').value.trim()))));
        Object.keys(data).forEach(function (k) { localStorage.setItem(NS + k, data[k]); });
        viewAccount('Progress loaded.');
      } catch (e) { $('#loadmsg').textContent = 'That code could not be read. Copy the whole code again and paste it here.'; }
    });
    $('#reset').addEventListener('click', function () {
      $('#resetbox').innerHTML = '<div class="confirm"><span>Delete all progress on this device?</span><button class="btn danger" type="button" id="yes">Yes, reset</button><button class="btn ghost" type="button" id="no">Cancel</button></div>';
      $('#no').addEventListener('click', function () { viewAccount(); });
      $('#yes').addEventListener('click', function () {
        try { var ks = []; for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i); if (k.indexOf(NS) === 0) ks.push(k); } ks.forEach(function (k) { localStorage.removeItem(k); }); } catch (e) {}
        viewAccount('Progress reset.');
      });
    });
    refreshChrome(null, 'account');
  }

  /* ---------- router ---------- */
  function route() {
    var h = (location.hash || '').replace(/^#/, '');
    if (h.indexOf('i-') === 0) viewItem(h.slice(2));
    else if (h === 'modules') viewModules();
    else if (h === 'grades') viewGrades();
    else if (h === 'account') viewAccount();
    else viewHome();
    window.scrollTo(0, 0);
  }
  window.addEventListener('hashchange', route);
  route();
})();
