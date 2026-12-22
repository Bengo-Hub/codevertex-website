import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const context = vm.createContext({ Error, Function, console, setInterval: () => 0 });
vm.runInContext(readFileSync('public/lms-runtime/loop-guard.js', 'utf8'), context);
const { guardJs, guardHtml, install } = (context as unknown as {
  cvxLoopGuard: { guardJs: (s: string) => string; guardHtml: (s: string) => string; install: (win: object) => void };
}).cvxLoopGuard;

/** Runs guarded code with a check that gives up after `max` calls. */
function run(code: string, max = 1000): unknown {
  let calls = 0;
  const guard = () => {
    if (++calls > max) throw new Error('stopped');
  };
  return new Function('__cvxLoop', guardJs(code))(guard);
}

test('endless loops are stopped', () => {
  for (const code of [
    'while(true){}',
    'while (true);',
    'for(;;){}',
    'for (let i = 0; ; i++) {}',
    'for (let i = 10; i > 0; i++) {}',
    'do { var a = 1 } while (a)',
    'const s = `${(() => { while (true) {} })()}`',
    'const r = /[/"]/; while (1) {}',
    'const half = 4 / 2; while (half) {}',
  ]) assert.throws(() => run(code), /stopped/, code);
});

test('ordinary code keeps its result', () => {
  assert.equal(run('let t = 0; for (let i = 0; i < 5; i++) t += i; return t'), 10);
  assert.equal(run('let t = 0; for (const x of [1, 2, 3]) t += x; return t'), 6);
  assert.equal(run('let i = 0; while (i < 3) i++; return i'), 3);
  assert.equal(run('let i = 0; for (; i < 3; ) { i++ } return i'), 3);
  assert.equal(run('const f = () => { let n = 0; for (let a = (() => { return 1; })(); a < 3; a++) n++; return n }; return f()'), 2);
});

test('words in text, comments and property names are left alone', () => {
  for (const code of [
    'const s = "while (x) for (a; b; c)"',
    "// while (true)\nconst a = 'it is'",
    '/* for (;;) */ let b',
    'const t = `while (${1 + 1}) for (;;)`',
    'const r = /while (a)/',
    'db.for (1); db.while (2)',
  ]) assert.equal(guardJs(code), code);
});

test('line numbers do not move', () => {
  const code = 'let a = 1\nwhile (a) {\n  a = 0\n}\nfor (;;) {\n break }\n';
  assert.equal(guardJs(code).split('\n').length, code.split('\n').length);
});

test('a page keeps its doctype first, and only inline scripts change', () => {
  const html = '<!doctype html><script src="x.js"></script><script type="application/json">{"a":"while (1)"}</script><script>while (go) {}</script>';
  const out = guardHtml(html);
  assert.ok(out.startsWith('<!doctype html><script>('));
  assert.ok(out.includes('{"a":"while (1)"}'));
  assert.ok(out.endsWith('<script>while (__cvxLoop(),go) {}</script>'));
});

test('code with a mistake runs as the learner wrote it', () => {
  assert.ok(guardHtml('<script>while (true { }</script>').endsWith('<script>while (true { }</script>'));
});

test('Python still loads when pyodide.js assigns its module object before the function', async () => {
  class HTMLIFrameElement {
    get srcdoc() { return ''; }
    set srcdoc(_html: string) {}
  }
  const win = { HTMLIFrameElement } as unknown as { loadPyodide: unknown };
  install(win);
  const ran: string[] = [];
  const pyodideModule = { loadPyodide: async () => ({ runPython: (code: string) => ran.push(code) }) };
  win.loadPyodide = pyodideModule;
  win.loadPyodide = (win.loadPyodide as typeof pyodideModule).loadPyodide;
  await (win.loadPyodide as () => Promise<unknown>)();
  assert.equal(ran.length, 1);
  assert.match(ran[0], /sys\.monitoring/);
});

test('an endless SQL query is stopped and the database stays usable', async () => {
  const win: Record<string, unknown> = { console, setTimeout, clearTimeout, HTMLIFrameElement: class { get srcdoc() { return ''; } set srcdoc(_html: string) {} } };
  win.setInterval = () => 0; // the page is blocked while a query runs, so the turn never changes
  win.window = win;
  Object.assign(win, { Date, TextDecoder, TextEncoder, performance, crypto });
  const page = vm.createContext(win);
  vm.runInContext(readFileSync('public/lms-runtime/loop-guard.js', 'utf8').replace('SQL_LIMIT_MS = 5000', 'SQL_LIMIT_MS = 300'), page);
  vm.runInContext('cvxLoopGuard.install(window)', page);
  vm.runInContext(readFileSync('public/lms-runtime/lib/sql-asm.js', 'utf8'), page);
  const init = win.initSqlJs as () => Promise<{ Database: new () => { exec(sql: string): { values: unknown[][] }[] } }>;
  const SQL = await init();
  assert.equal(await init(), SQL);
  const db = new SQL.Database();
  assert.throws(() => db.exec('WITH RECURSIVE c(n) AS (SELECT 1 UNION ALL SELECT n + 1 FROM c) SELECT n FROM c'), /query was stopped/);
  win.__cvxTurn = 1;
  assert.deepEqual(JSON.parse(JSON.stringify(db.exec('SELECT 1 + 1')[0].values)), [[2]]);
});
