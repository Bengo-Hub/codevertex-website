/*
 * Stops learner code that never ends. Browsers run a lesson's code on the same thread as its page,
 * so `while (true) {}` would freeze the tab and the learner would lose the page.
 *
 * JavaScript: every `while` and `for (;;)` test in a playground first calls a timer check.
 * Python: Pyodide reports each jump back in a loop of the learner's code to a timer check.
 * SQL: sql.js hands over a query's rows one by one, and each row is a timer check. A query that
 * never ends and never gives a row, such as COUNT(*) over an endless recursion, is not caught.
 * All raise an ordinary error in the learner's code, which the tools already show. Time is only
 * counted while the page is blocked, so a long game loop or a page left open is never stopped.
 */
(function (global) {
  'use strict';
  var JS_LIMIT_MS = 5000, PY_LIMIT_S = 12, SQL_LIMIT_MS = 5000;

  // Runs inside the playground page, before any learner code.
  function jsGuard(limit) {
    var calls = 0, since = 0;
    function reset() { since = 0; }
    window.__cvxLoop = function () {
      if (++calls & 15) return;
      var now = performance.now();
      if (!since) { since = now; setTimeout(reset, 0); return; }
      if (now - since < limit) return;
      throw new Error('This code was stopped because a loop ran for ' + limit / 1000 + ' seconds without ending. Check that its condition becomes false.');
    };
    // Time spent answering a question does not count.
    ['prompt', 'confirm', 'alert'].forEach(function (name) {
      var real = window[name];
      window[name] = function () { try { return real.apply(window, arguments); } finally { since = 0; } };
    });
  }

  var BEFORE_REGEX = /(?:^|[=(,;:!&|?{}[\]+\-*%~^<>]|\b(?:return|typeof|case|in|of|do|else|void|delete|throw|new))\s*$/;

  /** Adds the timer check to loop tests. Line numbers stay the same, so error messages still match. */
  function guardJs(src) {
    var out = '', i = 0, n = src.length;
    // One entry per open bracket: 'for' waits for its first `;`, 'tpl' is a `${` in a template.
    var open = [];

    function copyTo(end) { out += src.slice(i, end); i = end; }
    function copyString(q) {
      var j = i + 1;
      while (j < n && src[j] !== q && src[j] !== '\n') j += src[j] === '\\' ? 2 : 1;
      copyTo(Math.min(j + 1, n));
    }
    function copyTemplate() {
      var j = i;
      while (j < n) {
        if (src[j] === '\\') j += 2;
        else if (src[j] === '`') { copyTo(j + 1); return; }
        else if (src[j] === '$' && src[j + 1] === '{') { copyTo(j + 2); open.push('tpl'); return; }
        else j++;
      }
      copyTo(n);
    }
    function copyRegex() {
      var j = i + 1, inSet = false;
      while (j < n && src[j] !== '\n' && (inSet || src[j] !== '/')) {
        if (src[j] === '\\') j++;
        else if (src[j] === '[') inSet = true;
        else if (src[j] === ']') inSet = false;
        j++;
      }
      copyTo(Math.min(j + 1, n));
    }

    while (i < n) {
      var c = src[i], next = src[i + 1], end;
      if (c === '/' && next === '/') { end = src.indexOf('\n', i); copyTo(end < 0 ? n : end); }
      else if (c === '/' && next === '*') { end = src.indexOf('*/', i + 2); copyTo(end < 0 ? n : end + 2); }
      else if (c === '"' || c === "'") copyString(c);
      else if (c === '`') { copyTo(i + 1); copyTemplate(); }
      else if (c === '/' && BEFORE_REGEX.test(out.slice(-12))) copyRegex();
      else if (/[A-Za-z_$]/.test(c)) {
        var word = /^[\w$]+/.exec(src.slice(i, i + 200))[0];
        var isProperty = /(?:^|[^.])\.\s*$/.test(out.slice(-12)) || /#$/.test(out);
        copyTo(i + word.length);
        var head = !isProperty && (word === 'while' || word === 'for') && /^\s*\(/.exec(src.slice(i, i + 200));
        if (head) {
          copyTo(i + head[0].length);
          if (word === 'while') { out += '__cvxLoop(),'; open.push('('); }
          else open.push('for');
        }
      }
      else if (/[0-9]/.test(c)) copyTo(i + /^[\w.]+/.exec(src.slice(i, i + 200))[0].length);
      else {
        var top = open[open.length - 1];
        copyTo(i + 1);
        if (c === '(' || c === '[' || c === '{') open.push(c);
        else if (c === ')' || c === ']' || c === '}') { open.pop(); if (c === '}' && top === 'tpl') copyTemplate(); }
        else if (c === ';' && top === 'for') {
          open[open.length - 1] = '(';
          out += /^\s*;/.test(src.slice(i, i + 200)) ? '__cvxLoop(),true' : '__cvxLoop(),';
        }
      }
    }
    return out;
  }

  function parses(code) {
    try { new Function(code); return true; } catch (e) { return false; }
  }

  /** Guards the inline scripts of a playground page. */
  function guardHtml(html) {
    var guarded = String(html).replace(/(<script\b([^>]*)>)([\s\S]*?)(<\/script\s*>)/gi, function (all, tag, attrs, code, close) {
      var type = (/\btype\s*=\s*["']?([^"'\s>]+)/i.exec(attrs) || [])[1] || '';
      if (/\bsrc\s*=/i.test(attrs) || !/(while|for)\s*\(/.test(code)) return all;
      if (type && !/^(module|text\/babel|text\/jsx|(text|application)\/javascript)$/i.test(type)) return all;
      var safe = guardJs(code);
      // Plain scripts can be checked. Code with a mistake runs as written, so its error is the learner's.
      if (!/module|babel|jsx/i.test(type) && !parses(safe)) return all;
      return tag + safe + close;
    });
    var setup = '<script>(' + jsGuard + ')(' + JS_LIMIT_MS + ')</script>';
    var doctype = /^\s*<!doctype[^>]*>/i.exec(guarded);
    return doctype ? doctype[0] + setup + guarded.slice(doctype[0].length) : setup + guarded;
  }

  var PY_GUARD = [
    'def _cvx_guard(limit):',
    '    import sys, time',
    '    mon = sys.monitoring',
    '    tool, ev = 4, mon.events',
    '    state = {"n": 0, "turn": -1, "start": 0.0}',
    '    from js import window',
    '    def on_start(code, offset):',
    '        f = code.co_filename',
    '        if not f.startswith(("/lib/", "<frozen", "<cvx")) and not f.endswith("/djrun.py"):',
    '            mon.set_local_events(tool, code, ev.JUMP)',
    '        return mon.DISABLE',
    '    def on_jump(code, offset, dest):',
    '        state["n"] += 1',
    '        if dest > offset or state["n"] & 15: return',
    '        now, turn = time.monotonic(), window.__cvxTurn',
    '        if turn != state["turn"]:',
    '            state["turn"], state["start"] = turn, now',
    '        elif now - state["start"] > limit:',
    '            raise TimeoutError("your code was stopped because a loop ran for %d seconds without ending. Check that its condition becomes false." % limit)',
    '    mon.use_tool_id(tool, "cvx-loop-guard")',
    '    mon.register_callback(tool, ev.PY_START, on_start)',
    '    mon.register_callback(tool, ev.JUMP, on_jump)',
    '    mon.set_events(tool, ev.PY_START)',
    '_cvx_guard(' + PY_LIMIT_S + ')',
    'del _cvx_guard'
  ].join('\n');

  /** Adds the timer check to each row a query gives. `turn` changes whenever the page is free again. */
  function guardSql(SQL, turn) {
    // sql.js does not hand out its Statement class, so a first query shows it.
    var db = new SQL.Database(), proto = Object.getPrototypeOf(db.prepare('SELECT 1')), step = proto.step;
    db.close();
    var seen = -1, since = 0, calls = 0;
    proto.step = function () {
      if (turn() !== seen) { seen = turn(); since = Date.now(); }
      else if (!(++calls & 255) && Date.now() - since > SQL_LIMIT_MS) {
        throw new Error('This query was stopped because it ran for ' + SQL_LIMIT_MS / 1000 + ' seconds without ending. Check that a recursive query has a WHERE that stops it, and that every JOIN has its ON.');
      }
      return step.apply(this, arguments);
    };
    return SQL;
  }

  function install(win) {
    var srcdoc = Object.getOwnPropertyDescriptor(win.HTMLIFrameElement.prototype, 'srcdoc');
    Object.defineProperty(win.HTMLIFrameElement.prototype, 'srcdoc', {
      configurable: true, enumerable: srcdoc.enumerable, get: srcdoc.get,
      set: function (html) { srcdoc.set.call(this, guardHtml(html)); }
    });

    win.__cvxTurn = 0;
    setInterval(function () { win.__cvxTurn++; }, 250);
    // pyodide.js assigns window.loadPyodide when it arrives, so the assignment is what is caught.
    // It assigns its module object first and the function second; only the function is wrapped.
    var load;
    Object.defineProperty(win, 'loadPyodide', {
      configurable: true, enumerable: true,
      get: function () { return load; },
      set: function (real) {
        if (typeof real !== 'function') { load = real; return; }
        load = function (options) {
          return real(options).then(function (py) {
            try { py.runPython(PY_GUARD, { filename: '<cvx>' }); } catch (e) { console.warn('Loop guard is off:', e.message); }
            return py;
          });
        };
      }
    });

    // sql-asm.js declares initSqlJs as a plain variable, which lands here in the same way.
    var initSql;
    Object.defineProperty(win, 'initSqlJs', {
      configurable: true, enumerable: true,
      get: function () { return initSql; },
      set: function (real) {
        var ready;
        initSql = typeof real !== 'function' ? real : function (options) {
          // sql.js returns the same module every time, so it is wrapped once.
          return ready || (ready = real(options).then(function (SQL) { return guardSql(SQL, function () { return win.__cvxTurn; }); }));
        };
      }
    });
  }

  global.cvxLoopGuard = { guardJs: guardJs, guardHtml: guardHtml, guardSql: guardSql, install: install };
})(typeof window === 'undefined' ? globalThis : window);
