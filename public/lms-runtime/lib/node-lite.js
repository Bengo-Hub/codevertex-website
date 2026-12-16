/* node-lite.js: a teaching simulation of a small Node.js back end that runs inside the browser.
   Supports: express (+Router, json, urlencoded, static), cors, helmet, morgan, cookie-parser, express-rate-limit,
   dotenv, bcrypt, jsonwebtoken, crypto, uuid, @prisma/client (in-memory), mongoose and mongodb (in-memory),
   axios (with a simulated M-Pesa Daraja sandbox), nodemailer, africastalking, http, socket.io, and a tiny Jest + supertest.
   Codevertex Africa · Digitika Academy. It is NOT real Node.js: on your laptop you install the real packages. */
(function () {
  'use strict';
  var W = window, DOC = document;
  var SERVER = { app: null, port: null, routes: [] };
  var OUTBOX = [], EVENTS = [];
  function clone(x) { return x === undefined ? undefined : JSON.parse(JSON.stringify(x)); }
  function esc(s) { return String(s).replace(/[&<>]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]; }); }
  function rid(n) { var s = ''; while (s.length < n) s += Math.random().toString(16).slice(2); return s.slice(0, n); }
  function hashStr(s) { var h1 = 0xdeadbeef, h2 = 0x41c6ce57; for (var i = 0; i < s.length; i++) { var c = s.charCodeAt(i); h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677); } h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909); h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909); return (h2 >>> 0).toString(16).padStart(8, '0') + (h1 >>> 0).toString(16).padStart(8, '0'); }
  function b64u(s) { return btoa(unescape(encodeURIComponent(s))).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_'); }
  function unb64u(s) { s = s.replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; return decodeURIComponent(escape(atob(s))); }

  /* ---------------- process, module ---------------- */
  W.process = W.process || { env: {}, argv: ['node', 'server.js'], platform: 'linux', version: 'v22.0.0 (simulated)', exit: function (c) { console.warn('process.exit(' + (c || 0) + ') called'); }, on: function () {}, nextTick: function (f) { setTimeout(f, 0); }, cwd: function () { return '/home/student/project'; } };
  var ENV_DEFAULT = { PORT: '3000', NODE_ENV: 'development', JWT_SECRET: 'dev-secret-change-me', DATABASE_URL: 'postgresql://student:secret@localhost:5432/shop', MONGODB_URI: 'mongodb://localhost:27017/shop',
    MPESA_CONSUMER_KEY: 'sandbox-consumer-key', MPESA_CONSUMER_SECRET: 'sandbox-consumer-secret', MPESA_SHORTCODE: '174379', MPESA_PASSKEY: 'bfb279f9aa9bdbcf158e97dd71a467cd2e0c893059b10f78e6b72ada1ed2c919',
    MPESA_CALLBACK_URL: 'https://my-app.example.com/api/mpesa/callback', AT_USERNAME: 'sandbox', AT_API_KEY: 'sandbox-key', SMTP_HOST: 'smtp.example.com' };
  Object.keys(ENV_DEFAULT).forEach(function (k) { if (!(k in W.process.env)) W.process.env[k] = ENV_DEFAULT[k]; });
  W.module = { exports: {} }; W.exports = W.module.exports;
  W.__dirname = '/home/student/project'; W.__filename = '/home/student/project/server.js';

  /* ---------------- express ---------------- */
  function compile(path, prefix) {
    if (path instanceof RegExp) return { re: path, keys: [] };
    path = path || '/'; var keys = [];
    var p = path.replace(/\/+$/, '') || '';
    var src = p.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\\\*|\*/g, '.*').replace(/:(\w+)\\\?/g, function (_, k) { keys.push(k); return '([^/]*)?'; }).replace(/:(\w+)/g, function (_, k) { keys.push(k); return '([^/]+)'; });
    return { re: new RegExp('^' + src + (prefix ? '(?=/|$)' : '/?$'), 'i'), keys: keys, prefix: prefix };
  }
  function match(layer, url) {
    var m = layer.m.re.exec(url); if (!m) return null;
    var params = {}; layer.m.keys.forEach(function (k, i) { if (m[i + 1] !== undefined) params[k] = decodeURIComponent(m[i + 1]); });
    return { params: params, matched: m[0] };
  }
  function createApp(isRouter) {
    var stack = [];
    function app(req, res, done) { return handle(req, res, done); }
    app.settings = {}; app.locals = {}; app._isApp = true;
    ['get', 'post', 'put', 'patch', 'delete', 'all', 'options'].forEach(function (m) {
      app[m] = function (path) {
        if (m === 'get' && arguments.length === 1 && typeof path === 'string' && !isRouter) return app.settings[path];
        var fns = [].slice.call(arguments, 1).reduce(function (a, b) { return a.concat(b); }, []);
        fns.forEach(function (fn) { stack.push({ method: m === 'all' ? null : m.toUpperCase(), m: compile(path, false), fn: fn, path: path }); });
        if (m !== 'all' && typeof path === 'string') SERVER.routes.push({ method: m.toUpperCase(), path: path, owner: app });
        return app;
      };
    });
    app.use = function () {
      var a = [].slice.call(arguments), path = '/';
      if (typeof a[0] === 'string' || a[0] instanceof RegExp) path = a.shift();
      a.reduce(function (x, y) { return x.concat(y); }, []).forEach(function (fn) {
        if (typeof fn !== 'function') throw new TypeError('app.use() requires a middleware function, but got a ' + typeof fn);
        stack.push({ method: null, m: compile(path, true), fn: fn, use: true, path: path });
        if (fn._routerRoutes) fn._mountAt = path;
      });
      return app;
    };
    app.route = function (path) { var r = {}; ['get', 'post', 'put', 'patch', 'delete', 'all'].forEach(function (m) { r[m] = function () { app[m].apply(null, [path].concat([].slice.call(arguments))); return r; }; }); return r; };
    app.set = function (k, v) { app.settings[k] = v; return app; };
    app.enable = function (k) { app.settings[k] = true; return app; };
    app.disable = function (k) { app.settings[k] = false; return app; };
    app.listen = function (port, host, cb) {
      if (typeof port === 'function') { cb = port; port = 3000; } if (typeof host === 'function') cb = host;
      SERVER.app = app; SERVER.port = port || 3000; setTimeout(renderUI, 0);
      if (cb) try { cb(); } catch (e) { console.error(e); }
      return { close: function (f) { SERVER.app = null; if (f) f(); }, address: function () { return { port: SERVER.port }; } };
    };
    app.handle = handle;
    function handle(req, res, done) {
      var i = 0, base = req.baseUrl || '';
      function next(err) {
        if (err === 'route') err = undefined;
        if (res.headersSent && !err) return;
        while (i < stack.length) {
          var layer = stack[i++];
          var url = req.path.slice(base.length) || '/';
          if (url[0] !== '/') url = '/' + url;
          var mm = match(layer, url); if (!mm) continue;
          if (layer.method && layer.method !== req.method && !(layer.method === 'GET' && req.method === 'HEAD')) continue;
          var isErr = layer.fn.length === 4;
          if (err && !isErr) continue; if (!err && isErr) continue;
          req.params = Object.assign({}, layer.use ? req.params : {}, mm.params);
          req.route = layer.use ? req.route : { path: layer.path };
          try {
            if (layer.use && layer.fn._isApp) {
              var saved = req.baseUrl, child = base + (mm.matched === '/' ? '' : mm.matched);
              req.baseUrl = child;
              layer.fn.handle(req, res, function (e) { req.baseUrl = saved; next(e); });
              return;
            }
            var ret = isErr ? layer.fn(err, req, res, next) : layer.fn(req, res, next);
            if (ret && typeof ret.then === 'function') ret.then(null, function (e) { next(e || new Error('Promise rejected')); });
          } catch (e) { next(e); }
          return;
        }
        if (done) done(err);
      }
      next();
    }
    return app;
  }
  function finalHandler(req, res) {
    return function (err) {
      if (res.headersSent) return;
      if (err) {
        var code = err.status || err.statusCode || 500;
        console.error((err && err.stack) ? String(err.stack).split('\n').slice(0, 3).join('\n') : String(err));
        res.status(code).type('text/html').send(code === 500 ? 'Internal Server Error' : (err.message || 'Error'));
      } else res.status(404).type('text/html').send('Cannot ' + req.method + ' ' + req.path);
    };
  }
  var STATUS = { 200: 'OK', 201: 'Created', 204: 'No Content', 301: 'Moved Permanently', 302: 'Found', 304: 'Not Modified', 400: 'Bad Request', 401: 'Unauthorized', 403: 'Forbidden', 404: 'Not Found', 405: 'Method Not Allowed', 409: 'Conflict', 413: 'Payload Too Large', 415: 'Unsupported Media Type', 422: 'Unprocessable Entity', 429: 'Too Many Requests', 500: 'Internal Server Error', 502: 'Bad Gateway', 503: 'Service Unavailable' };
  function makeReq(method, url, body, headers) {
    var u = String(url || '/'), q = {}, qi = u.indexOf('?'), path = qi >= 0 ? u.slice(0, qi) : u;
    if (qi >= 0) u.slice(qi + 1).split('&').forEach(function (kv) { if (!kv) return; var p = kv.split('='), k = decodeURIComponent(p[0]), v = decodeURIComponent((p[1] || '').replace(/\+/g, ' ')); if (k in q) q[k] = [].concat(q[k], v); else q[k] = v; });
    var h = {}; Object.keys(headers || {}).forEach(function (k) { h[k.toLowerCase()] = headers[k]; });
    var raw = body;
    if (body !== undefined && body !== null && typeof body !== 'string') { raw = JSON.stringify(body); if (!h['content-type']) h['content-type'] = 'application/json'; }
    if (raw !== undefined && raw !== null && raw !== '' && !h['content-type']) h['content-type'] = 'application/json';
    var req = { method: (method || 'GET').toUpperCase(), url: u, originalUrl: u, path: path || '/', query: q, params: {}, headers: h, _raw: raw, body: undefined, baseUrl: '', ip: '127.0.0.1', protocol: 'http', hostname: 'localhost', cookies: {}, signedCookies: {},
      get: function (k) { return h[String(k).toLowerCase()]; }, header: function (k) { return h[String(k).toLowerCase()]; }, is: function (t) { return (h['content-type'] || '').indexOf(t) >= 0; } };
    return req;
  }
  function makeRes(req, resolve) {
    var t0 = performance.now(), finishFns = [];
    var res = { statusCode: 200, headers: {}, headersSent: false, finished: false, locals: {}, _cookies: {},
      status: function (c) { res.statusCode = c; return res; },
      set: function (k, v) { if (typeof k === 'object') Object.keys(k).forEach(function (x) { res.headers[x.toLowerCase()] = k[x]; }); else res.headers[String(k).toLowerCase()] = v; return res; },
      header: function (k, v) { return res.set(k, v); }, get: function (k) { return res.headers[String(k).toLowerCase()]; },
      type: function (t) { res.headers['content-type'] = t.indexOf('/') < 0 ? (t === 'json' ? 'application/json' : 'text/' + t) : t; return res; },
      cookie: function (n, v, o) { res._cookies[n] = { value: v, options: o || {} }; var c = n + '=' + encodeURIComponent(typeof v === 'object' ? JSON.stringify(v) : v) + (o && o.httpOnly ? '; HttpOnly' : '') + (o && o.secure ? '; Secure' : '') + (o && o.sameSite ? '; SameSite=' + o.sameSite : '') + (o && o.maxAge ? '; Max-Age=' + Math.round(o.maxAge / 1000) : ''); res.headers['set-cookie'] = [].concat(res.headers['set-cookie'] || [], c); return res; },
      clearCookie: function (n) { return res.cookie(n, '', { maxAge: 0 }); },
      json: function (obj) { if (!res.headers['content-type']) res.headers['content-type'] = 'application/json; charset=utf-8'; return finish(JSON.stringify(obj === undefined ? null : obj), obj === undefined ? null : clone(obj)); },
      send: function (b) {
        if (b === undefined) return finish('', '');
        if (typeof b === 'object' && b !== null) return res.json(b);
        if (typeof b === 'number') { console.warn('res.send(number) is deprecated: use res.status(' + b + ').send()'); res.statusCode = b; return finish(STATUS[b] || String(b), STATUS[b] || String(b)); }
        if (!res.headers['content-type']) res.headers['content-type'] = 'text/html; charset=utf-8';
        return finish(String(b), String(b));
      },
      sendStatus: function (c) { res.statusCode = c; return res.type('text/plain').send(STATUS[c] || String(c)); },
      end: function (b) { return finish(b === undefined ? '' : String(b), b === undefined ? '' : String(b)); },
      redirect: function (a, b) { var code = typeof a === 'number' ? a : 302, to = typeof a === 'number' ? b : a; res.statusCode = code; res.headers.location = to; return finish('Redirecting to ' + to, 'Redirecting to ' + to); },
      on: function (ev, f) { if (ev === 'finish' || ev === 'close') finishFns.push(f); return res; },
      setHeader: function (k, v) { return res.set(k, v); }, getHeader: function (k) { return res.get(k); }
    };
    function finish(text, body) {
      if (res.headersSent) { var e = new Error('Cannot set headers after they are sent to the client (ERR_HTTP_HEADERS_SENT). You sent two responses for one request: add "return" before res.json/res.send.'); console.error(e.message); throw e; }
      res.headersSent = res.finished = true;
      var ms = Math.round(performance.now() - t0);
      var out = { status: res.statusCode, statusText: STATUS[res.statusCode] || '', headers: Object.assign({}, res.headers), body: body, text: text, ms: ms, cookies: res._cookies };
      finishFns.forEach(function (f) { try { f(); } catch (e) {} });
      setTimeout(function () { resolve(out); }, 0);
      return res;
    }
    return res;
  }
  var COOKIE_JAR = {};
  function request(method, url, body, headers) {
    return new Promise(function (resolve, reject) {
      if (!SERVER.app) { reject(new Error('Server is not running. Did you call app.listen(3000)?')); return; }
      var h = Object.assign({}, headers || {});
      var jar = Object.keys(COOKIE_JAR).map(function (k) { return k + '=' + COOKIE_JAR[k]; }).join('; ');
      if (jar && !h.cookie && !h.Cookie) h.cookie = jar;
      var req = makeReq(method, url, body, h), done = false;
      var timer = setTimeout(function () { if (!done) { done = true; resolve({ status: 0, statusText: 'No response', body: null, text: '', headers: {}, ms: 5000, timeout: true }); } }, 5000);
      var res = makeRes(req, function (out) {
        if (done) return; done = true; clearTimeout(timer);
        (out.headers['set-cookie'] || []).forEach(function (c) { var p = c.split(';')[0].split('='); if (/Max-Age=0/.test(c)) delete COOKIE_JAR[p[0]]; else COOKIE_JAR[p[0]] = p.slice(1).join('='); });
        resolve(out);
      });
      try { SERVER.app.handle(req, res, finalHandler(req, res)); } catch (e) { finalHandler(req, res)(e); }
    });
  }
  W.request = request;
  W.__server = SERVER;
  function bodyParser(kind) {
    return function (req, res, next) {
      if (req.body !== undefined) return next();
      var raw = req._raw;
      if (raw === undefined || raw === null || raw === '') { req.body = {}; return next(); }
      var ct = req.headers['content-type'] || '';
      if (kind === 'json') {
        if (ct.indexOf('json') < 0) { req.body = {}; return next(); }
        try { req.body = typeof raw === 'string' ? JSON.parse(raw) : raw; next(); }
        catch (e) { var err = new SyntaxError('Unexpected token in JSON at body: ' + String(raw).slice(0, 40)); err.status = 400; err.type = 'entity.parse.failed'; next(err); }
      } else if (kind === 'urlencoded') {
        if (ct.indexOf('urlencoded') < 0) return next();
        var o = {}; String(raw).split('&').forEach(function (kv) { var p = kv.split('='); if (p[0]) o[decodeURIComponent(p[0])] = decodeURIComponent((p[1] || '').replace(/\+/g, ' ')); }); req.body = o; next();
      } else next();
    };
  }
  function express() { return createApp(false); }
  express.Router = function () { var r = createApp(true); delete r.listen; return r; };
  express.json = function () { return bodyParser('json'); };
  express.urlencoded = function () { return bodyParser('urlencoded'); };
  express.text = function () { return function (req, res, next) { if (req.body === undefined) req.body = req._raw; next(); }; };
  express.static = function (dir) { return function (req, res, next) { next(); }; };
  W.express = express;

  var MODULES = {
    express: express,
    cors: function (opts) { return function (req, res, next) { var o = (opts && opts.origin) || '*'; res.set('Access-Control-Allow-Origin', Array.isArray(o) ? (o.indexOf(req.headers.origin) >= 0 ? req.headers.origin : o[0]) : o === true ? (req.headers.origin || '*') : o); if (opts && opts.credentials) res.set('Access-Control-Allow-Credentials', 'true'); if (req.method === 'OPTIONS') return res.sendStatus(204); next(); }; },
    helmet: function () { return function (req, res, next) { res.set({ 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'SAMEORIGIN', 'Strict-Transport-Security': 'max-age=15552000; includeSubDomains', 'Content-Security-Policy': "default-src 'self'", 'Referrer-Policy': 'no-referrer' }); next(); }; },
    morgan: function (fmt) { return function (req, res, next) { var t = performance.now(); res.on('finish', function () { console.log(req.method + ' ' + req.originalUrl + ' ' + res.statusCode + ' ' + Math.round(performance.now() - t) + ' ms'); }); next(); }; },
    'cookie-parser': function () { return function (req, res, next) { var c = req.headers.cookie || ''; c.split(';').forEach(function (kv) { var p = kv.trim().split('='); if (p[0]) req.cookies[p[0]] = decodeURIComponent(p.slice(1).join('=')); }); next(); }; },
    'express-rate-limit': function (o) { o = o || {}; var hits = {}, max = o.max || o.limit || 5, win = o.windowMs || 60000; return function (req, res, next) { var k = req.ip, now = Date.now(); hits[k] = (hits[k] || []).filter(function (t) { return now - t < win; }); hits[k].push(now); res.set('RateLimit-Limit', String(max)); res.set('RateLimit-Remaining', String(Math.max(0, max - hits[k].length))); if (hits[k].length > max) return res.status(429).json(typeof o.message === 'object' ? o.message : { error: o.message || 'Too many requests, please try again later.' }); next(); }; },
    dotenv: { config: function () { console.log('[dotenv] loaded .env (simulated): ' + Object.keys(ENV_DEFAULT).length + ' variables'); return { parsed: clone(W.process.env) }; } },
    'dotenv/config': {},
    crypto: { randomUUID: function () { return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) { var r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 3 | 8)).toString(16); }); }, randomBytes: function (n) { var h = rid(n * 2); return { toString: function () { return h; } }; }, createHash: function () { var s = ''; return { update: function (x) { s += x; return this; }, digest: function () { return hashStr(s) + hashStr(s + '1') + hashStr(s + '2') + hashStr(s + '3'); } }; } },
    uuid: { v4: function () { return MODULES.crypto.randomUUID(); } },
    http: { createServer: function (app) { var srv = { listen: function (p, cb) { return app.listen(p, cb); }, _app: app }; return srv; } }
  };

  /* ---------------- bcrypt, jsonwebtoken ---------------- */
  var B64 = './ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  function salt(r) { var s = ''; for (var i = 0; i < 22; i++) s += B64[Math.floor(Math.random() * 64)]; return '$2b$' + String(r || 10).padStart(2, '0') + '$' + s; }
  function bh(pw, sl) { var h = hashStr(sl + '|' + pw) + hashStr(pw + '|' + sl) + hashStr(sl + pw + sl); var out = ''; for (var i = 0; i < 31; i++) out += B64[parseInt(h.slice(i, i + 2), 16) % 64]; return sl + out; }
  MODULES.bcrypt = MODULES.bcryptjs = {
    genSalt: function (r) { return Promise.resolve(salt(r)); }, genSaltSync: salt,
    hash: function (pw, r) { if (typeof pw !== 'string') return Promise.reject(new Error('data and salt arguments required')); return new Promise(function (res) { setTimeout(function () { res(bh(pw, typeof r === 'string' ? r.slice(0, 29) : salt(r))); }, 60); }); },
    hashSync: function (pw, r) { return bh(pw, typeof r === 'string' ? r.slice(0, 29) : salt(r)); },
    compare: function (pw, h) { return new Promise(function (res) { setTimeout(function () { res(typeof h === 'string' && h.length > 29 && bh(String(pw), h.slice(0, 29)) === h); }, 60); }); },
    compareSync: function (pw, h) { return typeof h === 'string' && bh(String(pw), h.slice(0, 29)) === h; }
  };
  function secs(v) { if (typeof v === 'number') return v; var m = String(v).match(/^(\d+)\s*(s|m|h|d|w)?$/); if (!m) return 3600; return +m[1] * ({ s: 1, m: 60, h: 3600, d: 86400, w: 604800 }[m[2] || 's']); }
  function JwtErr(name, msg) { var e = new Error(msg); e.name = name; return e; }
  MODULES.jsonwebtoken = {
    sign: function (payload, secret, opts, cb) {
      if (typeof opts === 'function') { cb = opts; opts = {}; } opts = opts || {};
      if (!secret) throw new Error('secretOrPrivateKey must have a value');
      var now = Math.floor(Date.now() / 1000), p = Object.assign({}, payload, { iat: now });
      if (opts.expiresIn !== undefined) p.exp = now + secs(opts.expiresIn);
      if (opts.subject) p.sub = opts.subject;
      var h = b64u(JSON.stringify({ alg: 'HS256', typ: 'JWT' })), b = b64u(JSON.stringify(p)), t = h + '.' + b + '.' + b64u(hashStr(secret + '.' + h + '.' + b) + hashStr(h + b + secret));
      if (cb) { setTimeout(function () { cb(null, t); }, 0); return; } return t;
    },
    verify: function (token, secret, opts, cb) {
      if (typeof opts === 'function') { cb = opts; opts = {}; }
      try {
        if (!token || typeof token !== 'string') throw JwtErr('JsonWebTokenError', 'jwt must be provided');
        var parts = token.split('.'); if (parts.length !== 3) throw JwtErr('JsonWebTokenError', 'jwt malformed');
        if (b64u(hashStr(secret + '.' + parts[0] + '.' + parts[1]) + hashStr(parts[0] + parts[1] + secret)) !== parts[2]) throw JwtErr('JsonWebTokenError', 'invalid signature');
        var p = JSON.parse(unb64u(parts[1]));
        if (p.exp && Math.floor(Date.now() / 1000) >= p.exp) { var e = JwtErr('TokenExpiredError', 'jwt expired'); e.expiredAt = new Date(p.exp * 1000); throw e; }
        if (cb) { cb(null, p); return; } return p;
      } catch (e) { if (cb) { cb(e); return; } throw e; }
    },
    decode: function (token) { try { return JSON.parse(unb64u(String(token).split('.')[1])); } catch (e) { return null; } },
    TokenExpiredError: function () {}, JsonWebTokenError: function () {}
  };

  /* ---------------- filtering helpers ---------------- */
  function getPath(o, p) { return String(p).split('.').reduce(function (a, k) { return a == null ? undefined : a[k]; }, o); }
  function eq(a, b) { if (a instanceof Date) a = a.toISOString(); if (b instanceof Date) b = b.toISOString(); return String(a) === String(b) && typeof a === typeof b || a === b || (a != null && b != null && typeof a === 'object' && JSON.stringify(a) === JSON.stringify(b)); }
  function cmpv(a, b) { if (a instanceof Date) a = +a; if (b instanceof Date) b = +b; if (typeof a === 'string' && /^\d{4}-\d\d-\d\d/.test(a) && (typeof b === 'number')) a = Date.parse(a); return a < b ? -1 : a > b ? 1 : 0; }

  /* ---------------- Prisma (in-memory) ---------------- */
  var PDB = W.__prismaDB = W.__prismaDB || {};
  function pErr(code, msg) { var e = new Error(msg); e.name = 'PrismaClientKnownRequestError'; e.code = code; return e; }
  function pWhere(row, w) {
    if (!w) return true;
    return Object.keys(w).every(function (k) {
      var c = w[k];
      if (k === 'AND') return [].concat(c).every(function (x) { return pWhere(row, x); });
      if (k === 'OR') return [].concat(c).some(function (x) { return pWhere(row, x); });
      if (k === 'NOT') return ![].concat(c).some(function (x) { return pWhere(row, x); });
      var v = row[k];
      if (c === null || typeof c !== 'object' || c instanceof Date) return eq(v, c) || (c === null && v == null);
      var ins = c.mode === 'insensitive', sv = v == null ? '' : ins ? String(v).toLowerCase() : String(v);
      function s(x) { return ins ? String(x).toLowerCase() : String(x); }
      return Object.keys(c).every(function (op) {
        var x = c[op];
        switch (op) {
          case 'equals': return eq(v, x); case 'not': return typeof x === 'object' && x !== null ? !pWhere({ f: v }, { f: x }) : !eq(v, x);
          case 'in': return x.some(function (y) { return eq(v, y); }); case 'notIn': return !x.some(function (y) { return eq(v, y); });
          case 'lt': return cmpv(v, x) < 0; case 'lte': return cmpv(v, x) <= 0; case 'gt': return cmpv(v, x) > 0; case 'gte': return cmpv(v, x) >= 0;
          case 'contains': return sv.indexOf(s(x)) >= 0; case 'startsWith': return sv.indexOf(s(x)) === 0; case 'endsWith': return sv.slice(-s(x).length) === s(x);
          case 'mode': return true; default: return true;
        }
      });
    });
  }
  function singular(n) { return /ies$/.test(n) ? n.slice(0, -3) + 'y' : /s$/.test(n) ? n.slice(0, -1) : n; }
  function prismaModel(name) {
    var T = PDB[name] = PDB[name] || [];
    function nextId() { return T.reduce(function (m, r) { return Math.max(m, +r.id || 0); }, 0) + 1; }
    function shape(row, args) {
      var r = clone(row);
      if (args && args.include) Object.keys(args.include).forEach(function (rel) {
        if (!args.include[rel]) return;
        var sub = typeof args.include[rel] === 'object' ? args.include[rel] : null;
        if (PDB[rel] && row[rel + 'Id'] !== undefined) { var f = PDB[rel].filter(function (x) { return eq(x.id, row[rel + 'Id']); })[0]; r[rel] = f ? shape(f, sub) : null; }
        else { var one = singular(rel); var kids = (PDB[one] || []).filter(function (x) { return eq(x[name + 'Id'], row.id); }); r[rel] = kids.map(function (k) { return shape(k, sub); }); }
      });
      if (args && args.select) { var o = {}; Object.keys(args.select).forEach(function (k) { if (args.select[k]) o[k] = r[k]; }); return o; }
      if (args && args.omit) Object.keys(args.omit).forEach(function (k) { if (args.omit[k]) delete r[k]; });
      return r;
    }
    function find(args) {
      var rows = T.filter(function (r) { return pWhere(r, args && args.where); });
      var ob = args && args.orderBy; if (ob) [].concat(ob).reverse().forEach(function (o) { var k = Object.keys(o)[0], d = o[k] === 'desc' ? -1 : 1; rows = rows.slice().sort(function (a, b) { return cmpv(a[k], b[k]) * d; }); });
      if (args && args.skip) rows = rows.slice(args.skip); if (args && args.take !== undefined) rows = rows.slice(0, args.take);
      return rows;
    }
    function checkUnique(data, except) {
      ['email', 'username', 'phone', 'slug', 'isbn'].forEach(function (k) { if (data[k] !== undefined && T.some(function (r) { return r !== except && eq(r[k], data[k]); })) throw pErr('P2002', 'Unique constraint failed on the fields: (`' + k + '`)'); });
    }
    function delay(v) { return new Promise(function (res, rej) { setTimeout(function () { try { res(v()); } catch (e) { rej(e); } }, 5); }); }
    return {
      findMany: function (a) { return delay(function () { return find(a).map(function (r) { return shape(r, a); }); }); },
      findFirst: function (a) { return delay(function () { var r = find(a)[0]; return r ? shape(r, a) : null; }); },
      findUnique: function (a) { return delay(function () { var r = find({ where: a && a.where })[0]; return r ? shape(r, a) : null; }); },
      findUniqueOrThrow: function (a) { return delay(function () { var r = find({ where: a && a.where })[0]; if (!r) throw pErr('P2025', 'No record was found for a query.'); return shape(r, a); }); },
      count: function (a) { return delay(function () { return find(a).length; }); },
      create: function (a) { return delay(function () { var d = Object.assign({}, a.data); checkUnique(d); if (d.id === undefined) d.id = nextId(); if (!('createdAt' in d)) d.createdAt = new Date().toISOString(); T.push(d); return shape(d, a); }); },
      createMany: function (a) { return delay(function () { [].concat(a.data).forEach(function (x) { var d = Object.assign({}, x); checkUnique(d); if (d.id === undefined) d.id = nextId(); T.push(d); }); return { count: [].concat(a.data).length }; }); },
      update: function (a) { return delay(function () { var r = find({ where: a.where })[0]; if (!r) throw pErr('P2025', 'An operation failed because it depends on one or more records that were required but not found. Record to update not found.'); checkUnique(a.data, r); Object.keys(a.data).forEach(function (k) { var v = a.data[k]; if (v && typeof v === 'object' && 'increment' in v) r[k] = (r[k] || 0) + v.increment; else if (v && typeof v === 'object' && 'decrement' in v) r[k] = (r[k] || 0) - v.decrement; else r[k] = v; }); if ('updatedAt' in r) r.updatedAt = new Date().toISOString(); return shape(r, a); }); },
      updateMany: function (a) { return delay(function () { var rs = find({ where: a.where }); rs.forEach(function (r) { Object.assign(r, a.data); }); return { count: rs.length }; }); },
      upsert: function (a) { var self = this; return delay(function () { return find({ where: a.where })[0]; }).then(function (r) { return r ? self.update({ where: a.where, data: a.update }) : self.create({ data: a.create }); }); },
      delete: function (a) { return delay(function () { var r = find({ where: a.where })[0]; if (!r) throw pErr('P2025', 'Record to delete does not exist.'); T.splice(T.indexOf(r), 1); return clone(r); }); },
      deleteMany: function (a) { return delay(function () { var rs = find(a || {}); rs.forEach(function (r) { T.splice(T.indexOf(r), 1); }); return { count: rs.length }; }); },
      aggregate: function (a) { return delay(function () { var rs = find(a), out = {}; if (a._count) out._count = { _all: rs.length }; ['_sum', '_avg', '_min', '_max'].forEach(function (op) { if (!a[op]) return; out[op] = {}; Object.keys(a[op]).forEach(function (k) { var vs = rs.map(function (r) { return +r[k]; }); out[op][k] = !vs.length ? null : op === '_sum' ? vs.reduce(function (x, y) { return x + y; }, 0) : op === '_avg' ? vs.reduce(function (x, y) { return x + y; }, 0) / vs.length : op === '_min' ? Math.min.apply(null, vs) : Math.max.apply(null, vs); }); }); return out; }); }
    };
  }
  function PrismaClient() {
    var base = { $connect: function () { return Promise.resolve(); }, $disconnect: function () { return Promise.resolve(); }, $transaction: function (arr) { return typeof arr === 'function' ? arr(proxy) : Promise.all(arr); }, $queryRaw: function () { return Promise.resolve([]); } };
    var proxy = new Proxy(base, { get: function (t, k) { if (k in t) return t[k]; if (typeof k !== 'string' || k === 'then') return undefined; return prismaModel(k); } });
    return proxy;
  }
  PrismaClient.seed = function (data) { Object.keys(data).forEach(function (k) { PDB[k] = clone(data[k]); }); };
  W.seedPrisma = PrismaClient.seed;
  MODULES['@prisma/client'] = { PrismaClient: PrismaClient, Prisma: { PrismaClientKnownRequestError: Error } };

  /* ---------------- MongoDB and Mongoose (in-memory) ---------------- */
  var MDB = W.__mongoDB = W.__mongoDB || {};
  function oid() { return (Math.floor(Date.now() / 1000)).toString(16) + rid(16); }
  function mMatch(doc, f) {
    if (!f) return true;
    return Object.keys(f).every(function (k) {
      var c = f[k];
      if (k === '$or') return c.some(function (x) { return mMatch(doc, x); });
      if (k === '$and') return c.every(function (x) { return mMatch(doc, x); });
      if (k === '$nor') return !c.some(function (x) { return mMatch(doc, x); });
      var v = getPath(doc, k);
      if (c instanceof RegExp) return Array.isArray(v) ? v.some(function (x) { return c.test(x); }) : c.test(v == null ? '' : v);
      if (c === null || typeof c !== 'object' || c instanceof Date || Array.isArray(c)) return Array.isArray(v) && !Array.isArray(c) ? v.some(function (x) { return eq(x, c); }) : eq(v, c) || (c === null && v == null);
      return Object.keys(c).every(function (op) {
        var x = c[op];
        switch (op) {
          case '$eq': return eq(v, x); case '$ne': return !eq(v, x);
          case '$gt': return v != null && cmpv(v, x) > 0; case '$gte': return v != null && cmpv(v, x) >= 0; case '$lt': return v != null && cmpv(v, x) < 0; case '$lte': return v != null && cmpv(v, x) <= 0;
          case '$in': return x.some(function (y) { return Array.isArray(v) ? v.some(function (z) { return eq(z, y); }) : eq(v, y); });
          case '$nin': return !x.some(function (y) { return Array.isArray(v) ? v.some(function (z) { return eq(z, y); }) : eq(v, y); });
          case '$exists': return x ? v !== undefined : v === undefined;
          case '$regex': return new RegExp(x, c.$options || '').test(v == null ? '' : v); case '$options': return true;
          case '$size': return Array.isArray(v) && v.length === x; case '$all': return Array.isArray(v) && x.every(function (y) { return v.some(function (z) { return eq(z, y); }); });
          case '$elemMatch': return Array.isArray(v) && v.some(function (z) { return mMatch(z, x); });
          default: return mMatch(v || {}, (function () { var o = {}; o[op] = x; return o; })());
        }
      });
    });
  }
  function mUpdate(doc, u) {
    var ops = Object.keys(u).some(function (k) { return k[0] === '$'; }) ? u : { $set: u };
    Object.keys(ops).forEach(function (op) {
      var a = ops[op];
      Object.keys(a).forEach(function (k) {
        if (op === '$set') doc[k] = a[k]; else if (op === '$unset') delete doc[k];
        else if (op === '$inc') doc[k] = (doc[k] || 0) + a[k]; else if (op === '$mul') doc[k] = (doc[k] || 0) * a[k];
        else if (op === '$push') { doc[k] = doc[k] || []; if (a[k] && a[k].$each) doc[k] = doc[k].concat(a[k].$each); else doc[k].push(a[k]); }
        else if (op === '$addToSet') { doc[k] = doc[k] || []; if (!doc[k].some(function (x) { return eq(x, a[k]); })) doc[k].push(a[k]); }
        else if (op === '$pull') { doc[k] = (doc[k] || []).filter(function (x) { return typeof a[k] === 'object' && a[k] !== null ? !mMatch(x, a[k]) : !eq(x, a[k]); }); }
      });
    });
    return doc;
  }
  function project(doc, proj) {
    if (!proj) return doc;
    if (typeof proj === 'string') { var o = {}; proj.split(/\s+/).forEach(function (k) { if (!k) return; if (k[0] === '-') o[k.slice(1)] = 0; else o[k] = 1; }); proj = o; }
    var inc = Object.keys(proj).filter(function (k) { return proj[k] && k !== '_id'; });
    var r = {};
    if (inc.length) { if (proj._id !== 0) r._id = doc._id; inc.forEach(function (k) { if (k in doc) r[k] = doc[k]; }); return r; }
    r = clone(doc); Object.keys(proj).forEach(function (k) { if (!proj[k]) delete r[k]; }); return r;
  }
  function Cursor(name, filter, wrap) {
    var opts = { sort: null, skip: 0, limit: 0, proj: null, pop: [] };
    var q = {
      sort: function (s) { if (typeof s === 'string') { var o = {}; s.split(/\s+/).forEach(function (k) { if (k) o[k.replace(/^-/, '')] = k[0] === '-' ? -1 : 1; }); s = o; } opts.sort = s; return q; },
      skip: function (n) { opts.skip = n; return q; }, limit: function (n) { opts.limit = n; return q; },
      select: function (p) { opts.proj = p; return q; }, project: function (p) { opts.proj = p; return q; },
      populate: function (p) { opts.pop.push(p); return q; }, lean: function () { opts.lean = true; return q; },
      exec: function () { return q.toArray(); },
      toArray: function () {
        return new Promise(function (res) { setTimeout(function () {
          var rows = (MDB[name] || []).filter(function (d) { return mMatch(d, filter); });
          if (opts.sort) { var ks = Object.keys(opts.sort).reverse(); ks.forEach(function (k) { var d = opts.sort[k]; rows = rows.slice().sort(function (a, b) { return cmpv(getPath(a, k), getPath(b, k)) * d; }); }); }
          rows = rows.slice(opts.skip || 0); if (opts.limit) rows = rows.slice(0, opts.limit);
          rows = rows.map(function (d) { return project(clone(d), opts.proj); });
          if (wrap) rows = rows.map(function (d) { return wrap(d, opts.pop, opts.lean); });
          res(opts.single ? (rows[0] || null) : rows);
        }, 5); });
      },
      then: function (a, b) { return q.toArray().then(a, b); }, catch: function (b) { return q.toArray().catch(b); },
      _single: function () { opts.single = true; opts.limit = 1; return q; }
    };
    return q;
  }
  function collection(name) {
    MDB[name] = MDB[name] || [];
    function later(f) { return new Promise(function (res, rej) { setTimeout(function () { try { res(f()); } catch (e) { rej(e); } }, 5); }); }
    return {
      insertOne: function (d) { return later(function () { var x = clone(d); if (!x._id) x._id = oid(); MDB[name].push(x); return { acknowledged: true, insertedId: x._id }; }); },
      insertMany: function (ds) { return later(function () { var ids = ds.map(function (d) { var x = clone(d); if (!x._id) x._id = oid(); MDB[name].push(x); return x._id; }); return { acknowledged: true, insertedCount: ids.length, insertedIds: ids }; }); },
      find: function (f, o) { var c = Cursor(name, f); if (o && o.projection) c.project(o.projection); return c; },
      findOne: function (f, o) { var c = Cursor(name, f)._single(); if (o && o.projection) c.project(o.projection); return c.toArray(); },
      updateOne: function (f, u, o) { return later(function () { var d = MDB[name].filter(function (x) { return mMatch(x, f); })[0]; if (!d && o && o.upsert) { d = { _id: oid() }; Object.assign(d, f); MDB[name].push(d); } if (d) mUpdate(d, u); return { acknowledged: true, matchedCount: d ? 1 : 0, modifiedCount: d ? 1 : 0 }; }); },
      updateMany: function (f, u) { return later(function () { var ds = MDB[name].filter(function (x) { return mMatch(x, f); }); ds.forEach(function (d) { mUpdate(d, u); }); return { acknowledged: true, matchedCount: ds.length, modifiedCount: ds.length }; }); },
      deleteOne: function (f) { return later(function () { var d = MDB[name].filter(function (x) { return mMatch(x, f); })[0]; if (d) MDB[name].splice(MDB[name].indexOf(d), 1); return { acknowledged: true, deletedCount: d ? 1 : 0 }; }); },
      deleteMany: function (f) { return later(function () { var ds = MDB[name].filter(function (x) { return mMatch(x, f); }); ds.forEach(function (d) { MDB[name].splice(MDB[name].indexOf(d), 1); }); return { acknowledged: true, deletedCount: ds.length }; }); },
      countDocuments: function (f) { return later(function () { return MDB[name].filter(function (x) { return mMatch(x, f); }).length; }); },
      distinct: function (k, f) { return later(function () { var s = []; MDB[name].filter(function (x) { return mMatch(x, f); }).forEach(function (d) { [].concat(getPath(d, k)).forEach(function (v) { if (v !== undefined && !s.some(function (y) { return eq(y, v); })) s.push(v); }); }); return s; }); },
      aggregate: function (pipe) { return { toArray: function () { return later(function () { var rows = clone(MDB[name]); pipe.forEach(function (st) { var op = Object.keys(st)[0], a = st[op];
        if (op === '$match') rows = rows.filter(function (d) { return mMatch(d, a); });
        else if (op === '$sort') Object.keys(a).reverse().forEach(function (k) { rows.sort(function (x, y) { return cmpv(getPath(x, k), getPath(y, k)) * a[k]; }); });
        else if (op === '$limit') rows = rows.slice(0, a); else if (op === '$skip') rows = rows.slice(a);
        else if (op === '$project') rows = rows.map(function (d) { return project(d, a); });
        else if (op === '$group') { var g = {}; rows.forEach(function (d) { var key = typeof a._id === 'string' && a._id[0] === '$' ? getPath(d, a._id.slice(1)) : a._id; var kk = JSON.stringify(key); g[kk] = g[kk] || { _id: key, _rows: [] }; g[kk]._rows.push(d); });
          rows = Object.keys(g).map(function (kk) { var o = { _id: g[kk]._id }; Object.keys(a).forEach(function (f) { if (f === '_id') return; var acc = a[f], aop = Object.keys(acc)[0], ex = acc[aop]; var vals = g[kk]._rows.map(function (d) { return typeof ex === 'string' && ex[0] === '$' ? +getPath(d, ex.slice(1)) : +ex; });
            o[f] = aop === '$sum' ? vals.reduce(function (x, y) { return x + y; }, 0) : aop === '$avg' ? vals.reduce(function (x, y) { return x + y; }, 0) / vals.length : aop === '$min' ? Math.min.apply(null, vals) : aop === '$max' ? Math.max.apply(null, vals) : vals.length; }); return o; }); }
        else if (op === '$count') rows = [(function () { var o = {}; o[a] = rows.length; return o; })()];
      }); return rows; }); } }; }
    };
  }
  var mongoDb = { collection: collection, listCollections: function () { return { toArray: function () { return Promise.resolve(Object.keys(MDB).map(function (n) { return { name: n }; })); } }; } };
  W.db = mongoDb;
  W.seedMongo = function (data) { Object.keys(data).forEach(function (k) { MDB[k] = clone(data[k]).map(function (d) { if (!d._id) d._id = oid(); return d; }); }); };
  MODULES.mongodb = { MongoClient: function (uri) { return { connect: function () { console.log('[mongodb] connected to ' + (uri || 'mongodb://localhost:27017') + ' (simulated)'); return Promise.resolve(this); }, db: function () { return mongoDb; }, close: function () { return Promise.resolve(); } }; }, ObjectId: function (s) { return s || oid(); } };

  function Schema(def, opts) { this.def = def || {}; this.opts = opts || {}; this.methods = {}; this.statics = {}; this.virtuals = {}; this.pre = function () {}; this.index = function () {}; this.set = function () {}; }
  Schema.Types = { ObjectId: 'ObjectId', Mixed: 'Mixed', String: String, Number: Number, Boolean: Boolean, Date: Date };
  function vErr(errors) { var e = new Error('Validation failed: ' + Object.keys(errors).map(function (k) { return k + ': ' + errors[k].message; }).join(', ')); e.name = 'ValidationError'; e.errors = errors; return e; }
  function castDoc(schema, data, partial) {
    var errors = {}, out = {};
    Object.keys(schema.def).forEach(function (k) {
      var d = schema.def[k], spec = (typeof d === 'function' || Array.isArray(d) || typeof d === 'string') ? { type: d } : d, v = data[k];
      if (v === undefined && !partial && spec.default !== undefined) v = typeof spec.default === 'function' ? spec.default() : clone(spec.default);
      if (v === undefined && Array.isArray(spec.type) && !partial) v = [];
      var req = spec.required; if (Array.isArray(req)) req = req[0];
      if ((v === undefined || v === null || v === '') && req && !partial) { errors[k] = { message: (Array.isArray(spec.required) ? spec.required[1] : 'Path `' + k + '` is required.') }; return; }
      if (v === undefined) return;
      if (spec.type === Number || spec.type === 'Number') { var n = Number(v); if (isNaN(n)) { errors[k] = { message: 'Cast to Number failed for value "' + v + '" at path "' + k + '"' }; return; } v = n;
        if (spec.min !== undefined && v < [].concat(spec.min)[0]) errors[k] = { message: 'Path `' + k + '` (' + v + ') is less than minimum allowed value (' + [].concat(spec.min)[0] + ').' };
        if (spec.max !== undefined && v > [].concat(spec.max)[0]) errors[k] = { message: 'Path `' + k + '` (' + v + ') is more than maximum allowed value (' + [].concat(spec.max)[0] + ').' }; }
      if (spec.type === String || spec.type === 'String') { v = String(v); if (spec.trim) v = v.trim(); if (spec.lowercase) v = v.toLowerCase(); if (spec.uppercase) v = v.toUpperCase();
        if (spec.enum && (Array.isArray(spec.enum) ? spec.enum : spec.enum.values || []).indexOf(v) < 0) errors[k] = { message: '`' + v + '` is not a valid enum value for path `' + k + '`.' };
        if (spec.minlength && v.length < [].concat(spec.minlength)[0]) errors[k] = { message: 'Path `' + k + '` is shorter than the minimum allowed length (' + [].concat(spec.minlength)[0] + ').' };
        if (spec.maxlength && v.length > [].concat(spec.maxlength)[0]) errors[k] = { message: 'Path `' + k + '` is longer than the maximum allowed length (' + [].concat(spec.maxlength)[0] + ').' };
        if (spec.match && !new RegExp([].concat(spec.match)[0]).test(v)) errors[k] = { message: 'Path `' + k + '` is invalid (' + v + ').' }; }
      if (spec.type === Boolean) v = v === true || v === 'true' || v === 1;
      if (spec.type === Date) v = new Date(v).toISOString();
      out[k] = v;
    });
    Object.keys(data).forEach(function (k) { if (!(k in schema.def) && k !== '_id' && (schema.opts.strict === false)) out[k] = data[k]; });
    if (Object.keys(errors).length) throw vErr(errors);
    return out;
  }
  var MODELS = {};
  function mongooseModel(name, schema) {
    if (MODELS[name]) return MODELS[name];
    var coll = name.toLowerCase() + (/s$/.test(name) ? 'es' : 's');
    MDB[coll] = MDB[coll] || [];
    function wrap(raw, pops, lean) {
      var d = raw;
      (pops || []).forEach(function (p) { var path = typeof p === 'string' ? p : p.path; var spec = schema.def[path]; var ref = spec && (spec.ref || (Array.isArray(spec) && spec[0] && spec[0].ref) || (spec.type && Array.isArray(spec.type) && spec.type[0].ref)); var M = ref && MODELS[ref]; if (!M) return;
        var look = function (id) { var f = (MDB[M._coll] || []).filter(function (x) { return eq(x._id, id); })[0]; return f ? project(clone(f), typeof p === 'object' ? p.select : null) : null; };
        d[path] = Array.isArray(d[path]) ? d[path].map(look) : look(d[path]); });
      if (lean) return d;
      return new Model(d, true);
    }
    function Model(data, existing) { var self = this; Object.assign(self, existing ? data : {}); if (!existing) self._data = data || {}; Object.keys(schema.methods).forEach(function (m) { Object.defineProperty(self, m, { value: schema.methods[m].bind(self), enumerable: false }); }); }
    Object.defineProperty(Model.prototype, 'save', { enumerable: false, value: function () { var self = this; return new Promise(function (res, rej) { setTimeout(function () { try {
      var isNew = !self._id; var src = isNew ? self._data : self; var doc = castDoc(schema, src, false);
      Object.keys(schema.def).forEach(function (k) { var s = schema.def[k]; if (s && s.unique && MDB[coll].some(function (x) { return !eq(x._id, self._id) && eq(x[k], doc[k]); })) { var e = new Error('E11000 duplicate key error collection: shop.' + coll + ' index: ' + k + '_1 dup key: { ' + k + ': "' + doc[k] + '" }'); e.code = 11000; e.keyValue = {}; e.keyValue[k] = doc[k]; throw e; } });
      var now = new Date().toISOString();
      if (isNew) { doc._id = oid(); if (schema.opts.timestamps) { doc.createdAt = now; doc.updatedAt = now; } doc.__v = 0; MDB[coll].push(doc); }
      else { var ex = MDB[coll].filter(function (x) { return eq(x._id, self._id); })[0]; Object.assign(ex, doc); if (schema.opts.timestamps) ex.updatedAt = now; doc = ex; }
      delete self._data; Object.assign(self, clone(doc)); res(self); } catch (e) { rej(e); } }, 5); }); } });
    Object.defineProperty(Model.prototype, 'toObject', { enumerable: false, value: function () { return clone(this); } });
    Object.defineProperty(Model.prototype, 'toJSON', { enumerable: false, value: function () { var o = {}; var self = this; Object.keys(self).forEach(function (k) { if (k !== '_data') o[k] = self[k]; }); if (schema.opts.toJSON && schema.opts.toJSON.transform) schema.opts.toJSON.transform(self, o); return o; } });
    Object.defineProperty(Model.prototype, 'deleteOne', { enumerable: false, value: function () { var self = this; return new Promise(function (res) { var i = MDB[coll].findIndex(function (x) { return eq(x._id, self._id); }); if (i >= 0) MDB[coll].splice(i, 1); res({ deletedCount: i >= 0 ? 1 : 0 }); }); } });
    Model._coll = coll; Model.modelName = name; Model.schema = schema;
    function q(filter) { return Cursor(coll, filter, wrap); }
    Model.find = function (f, proj) { var c = q(f); if (proj) c.select(proj); return c; };
    Model.findOne = function (f, proj) { var c = q(f)._single(); if (proj) c.select(proj); return c; };
    Model.findById = function (id, proj) { if (!/^[0-9a-f]{24}$/i.test(String(id))) { var e = new Error('Cast to ObjectId failed for value "' + id + '" (type string) at path "_id" for model "' + name + '"'); e.name = 'CastError'; var c = q({ _id: '__never__' }); c.toArray = function () { return Promise.reject(e); }; c.then = function (a, b) { return c.toArray().then(a, b); }; c.exec = c.toArray; return c; } return Model.findOne({ _id: id }, proj); };
    Model.create = function (d) { if (Array.isArray(d)) return Promise.all(d.map(function (x) { return new Model(x).save(); })); return new Model(d).save(); };
    Model.insertMany = function (ds) { return Promise.all(ds.map(function (x) { return new Model(x).save(); })); };
    Model.countDocuments = function (f) { return collection(coll).countDocuments(f); };
    Model.deleteMany = function (f) { return collection(coll).deleteMany(f || {}); };
    Model.deleteOne = function (f) { return collection(coll).deleteOne(f); };
    Model.updateOne = function (f, u) { return collection(coll).updateOne(f, u); };
    Model.updateMany = function (f, u) { return collection(coll).updateMany(f, u); };
    Model.findOneAndUpdate = function (f, u, o) { o = o || {}; return new Promise(function (res, rej) { setTimeout(function () { try { var d = MDB[coll].filter(function (x) { return mMatch(x, f); })[0]; if (!d) return res(null); var before = clone(d); var upd = Object.keys(u).some(function (k) { return k[0] === '$'; }) ? u : { $set: u }; if (o.runValidators && upd.$set) castDoc(schema, upd.$set, true); mUpdate(d, u); if (schema.opts.timestamps) d.updatedAt = new Date().toISOString(); res(wrap(clone(o.new || o.returnDocument === 'after' ? d : before))); } catch (e) { rej(e); } }, 5); }); };
    Model.findByIdAndUpdate = function (id, u, o) { return Model.findOneAndUpdate({ _id: id }, u, o); };
    Model.findOneAndDelete = function (f) { return new Promise(function (res) { setTimeout(function () { var d = MDB[coll].filter(function (x) { return mMatch(x, f); })[0]; if (d) MDB[coll].splice(MDB[coll].indexOf(d), 1); res(d ? wrap(clone(d)) : null); }, 5); }); };
    Model.findByIdAndDelete = function (id) { return Model.findOneAndDelete({ _id: id }); };
    Model.aggregate = function (p) { return collection(coll).aggregate(p).toArray(); };
    Model.seed = function (rows) { MDB[coll] = clone(rows).map(function (d) { if (!d._id) d._id = oid(); if (schema.opts.timestamps && !d.createdAt) d.createdAt = d.updatedAt = new Date().toISOString(); return d; }); };
    Object.keys(schema.statics).forEach(function (k) { Model[k] = schema.statics[k].bind(Model); });
    MODELS[name] = Model;
    return Model;
  }
  MODULES.mongoose = { connect: function (uri) { console.log('[mongoose] connected to ' + (uri || 'mongodb://localhost:27017') + ' (simulated)'); return Promise.resolve(MODULES.mongoose); }, Schema: Schema, model: mongooseModel, models: MODELS, Types: { ObjectId: function (s) { return s || oid(); } }, isValidObjectId: function (s) { return /^[0-9a-f]{24}$/i.test(String(s)); }, connection: { on: function () {}, once: function (e, f) { if (e === 'open') setTimeout(f, 0); } }, set: function () {} };

  /* ---------------- axios with a simulated Safaricom Daraja sandbox ---------------- */
  var STK = {};
  function axErr(status, data, msg) { var e = new Error(msg || ('Request failed with status code ' + status)); e.response = { status: status, data: data }; e.isAxiosError = true; return e; }
  function daraja(method, url, data, headers) {
    var h = {}; Object.keys(headers || {}).forEach(function (k) { h[k.toLowerCase()] = headers[k]; });
    return new Promise(function (res, rej) { setTimeout(function () {
      if (/oauth\/v1\/generate/.test(url)) {
        if (!/^Basic\s+\S+/.test(h.authorization || '')) return rej(axErr(400, { errorCode: '400.008.01', errorMessage: 'Invalid Authentication passed' }));
        return res({ status: 200, data: { access_token: 'SIM' + rid(26), expires_in: '3599' } });
      }
      if (!/^Bearer\s+SIM/.test(h.authorization || '')) return rej(axErr(401, { errorCode: '404.001.03', errorMessage: 'Invalid Access Token' }));
      if (/stkpush\/v1\/processrequest/.test(url)) {
        var d = data || {}, need = ['BusinessShortCode', 'Password', 'Timestamp', 'TransactionType', 'Amount', 'PartyA', 'PartyB', 'PhoneNumber', 'CallBackURL', 'AccountReference', 'TransactionDesc'];
        var miss = need.filter(function (k) { return d[k] === undefined || d[k] === ''; });
        if (miss.length) return rej(axErr(400, { errorCode: '400.002.02', errorMessage: 'Bad Request - Invalid ' + miss[0] }));
        if (!/^2547\d{8}$|^2541\d{8}$/.test(String(d.PhoneNumber))) return rej(axErr(400, { errorCode: '400.002.02', errorMessage: 'Bad Request - Invalid PhoneNumber' }));
        if (!/^\d{14}$/.test(String(d.Timestamp))) return rej(axErr(400, { errorCode: '400.002.02', errorMessage: 'Bad Request - Invalid Timestamp' }));
        var expect = btoa(String(d.BusinessShortCode) + W.process.env.MPESA_PASSKEY + String(d.Timestamp));
        if (d.Password !== expect) return rej(axErr(400, { errorCode: '400.002.02', errorMessage: 'Bad Request - Invalid Password (it must be Base64 of Shortcode + Passkey + Timestamp)' }));
        if (!(Number(d.Amount) >= 1)) return rej(axErr(400, { errorCode: '400.002.02', errorMessage: 'Bad Request - Invalid Amount' }));
        var mid = rid(5) + '-' + rid(4) + '-' + rid(4) + '-' + rid(4) + '-' + rid(10), cid = 'ws_CO_' + new Date().toISOString().replace(/\D/g, '').slice(0, 14) + rid(6);
        STK[cid] = { status: 'pending', req: d, mid: mid };
        showPhone(cid);
        return res({ status: 200, data: { MerchantRequestID: mid, CheckoutRequestID: cid, ResponseCode: '0', ResponseDescription: 'Success. Request accepted for processing', CustomerMessage: 'Success. Request accepted for processing' } });
      }
      if (/stkpushquery\/v1\/query/.test(url)) {
        var s = STK[(data || {}).CheckoutRequestID];
        if (!s) return rej(axErr(500, { errorCode: '500.001.1001', errorMessage: 'The transaction is being processed' }));
        if (s.status === 'pending') return rej(axErr(500, { errorCode: '500.001.1001', errorMessage: 'The transaction is being processed' }));
        return res({ status: 200, data: { ResponseCode: '0', ResultCode: s.code, ResultDesc: s.desc, CheckoutRequestID: data.CheckoutRequestID, MerchantRequestID: s.mid } });
      }
      rej(axErr(404, { errorMessage: 'Resource not found (simulated sandbox supports oauth, stkpush and stkpushquery)' }));
    }, 250); });
  }
  function completeStk(cid, pay) {
    var s = STK[cid]; if (!s || s.status !== 'pending') return;
    var d = s.req, ok = pay;
    s.status = 'done'; s.code = ok ? '0' : '1032'; s.desc = ok ? 'The service request is processed successfully.' : 'Request cancelled by user';
    var cb = { Body: { stkCallback: { MerchantRequestID: s.mid, CheckoutRequestID: cid, ResultCode: ok ? 0 : 1032, ResultDesc: s.desc } } };
    if (ok) { var ts = new Date(); var t = ts.getFullYear() + ('0' + (ts.getMonth() + 1)).slice(-2) + ('0' + ts.getDate()).slice(-2) + ('0' + ts.getHours()).slice(-2) + ('0' + ts.getMinutes()).slice(-2) + ('0' + ts.getSeconds()).slice(-2);
      cb.Body.stkCallback.CallbackMetadata = { Item: [{ Name: 'Amount', Value: Number(d.Amount) }, { Name: 'MpesaReceiptNumber', Value: 'S' + 'K' + rid(8).toUpperCase().replace(/[^A-Z0-9]/g, 'X') }, { Name: 'Balance' }, { Name: 'TransactionDate', Value: Number(t) }, { Name: 'PhoneNumber', Value: Number(d.PhoneNumber) }] }; }
    var path = String(d.CallBackURL).replace(/^https?:\/\/[^/]+/, '') || '/';
    logEvent('📲 Safaricom → POST ' + path + ' (callback, ResultCode ' + (ok ? 0 : 1032) + ')');
    if (SERVER.app) request('POST', path, cb).then(function (r) { logEvent('Your callback route answered ' + r.status); });
    var ph = DOC.getElementById('nl-phone-' + cid); if (ph) ph.remove();
  }
  W.__stk = STK; W.__completeStk = completeStk;
  W.__autoPay = W.__autoPay === undefined ? null : W.__autoPay;
  function showPhone(cid) {
    var s = STK[cid], d = s.req;
    logEvent('📱 STK push sent to ' + d.PhoneNumber + ' for KES ' + d.Amount);
    if (W.__autoPay !== null && W.__autoPay !== undefined) { setTimeout(function () { completeStk(cid, !!W.__autoPay); }, 400); return; }
    var box = DOC.createElement('div'); box.id = 'nl-phone-' + cid; box.className = 'nl-phone';
    box.innerHTML = '<div class="nl-ph-top">Safaricom SIM Toolkit (simulated)</div><p>Pay KES <b>' + esc(d.Amount) + '</b> to <b>' + esc(d.AccountReference) + '</b>, account ' + esc(d.PartyB) + '.<br>Enter M-PESA PIN:</p><input type="password" maxlength="4" placeholder="••••" aria-label="M-Pesa PIN"><div class="nl-ph-b"><button type="button" data-a="cancel">Cancel</button><button type="button" data-a="ok">Send</button></div>';
    DOC.body.appendChild(box);
    box.querySelector('[data-a=ok]').onclick = function () { completeStk(cid, true); };
    box.querySelector('[data-a=cancel]').onclick = function () { completeStk(cid, false); };
    setTimeout(function () { if (STK[cid].status === 'pending') { logEvent('⌛ No PIN entered: the customer timed out (ResultCode 1037 in real life). Simulating a cancel.'); completeStk(cid, false); } }, 60000);
  }
  function axiosCall(method, url, data, config) {
    config = config || {}; var full = (config.baseURL || '') + url, headers = config.headers || {};
    if (config.auth) headers.Authorization = 'Basic ' + btoa(config.auth.username + ':' + config.auth.password);
    if (/safaricom\.co\.ke/.test(full)) return daraja(method, full, data, headers);
    if (/^\//.test(full) && SERVER.app) return request(method, full + (config.params ? '?' + Object.keys(config.params).map(function (k) { return k + '=' + encodeURIComponent(config.params[k]); }).join('&') : ''), data, headers).then(function (r) { var o = { status: r.status, data: r.body, headers: r.headers }; if (r.status >= 400) throw axErr(r.status, r.body); return o; });
    var qs = config.params ? (full.indexOf('?') >= 0 ? '&' : '?') + Object.keys(config.params).map(function (k) { return k + '=' + encodeURIComponent(config.params[k]); }).join('&') : '';
    return fetch(full + qs, { method: method, headers: Object.assign({ 'Content-Type': 'application/json' }, headers), body: data === undefined ? undefined : JSON.stringify(data) }).then(function (r) { return r.text().then(function (t) { var b; try { b = JSON.parse(t); } catch (e) { b = t; } if (!r.ok) throw axErr(r.status, b); return { status: r.status, data: b }; }); });
  }
  function makeAxios(defaults) {
    var ax = function (cfg) { return axiosCall((cfg.method || 'get').toUpperCase(), cfg.url, cfg.data, Object.assign({}, defaults, cfg)); };
    ['get', 'delete', 'head'].forEach(function (m) { ax[m] = function (u, c) { return axiosCall(m.toUpperCase(), u, undefined, Object.assign({}, defaults, c)); }; });
    ['post', 'put', 'patch'].forEach(function (m) { ax[m] = function (u, d, c) { return axiosCall(m.toUpperCase(), u, d, Object.assign({}, defaults, c, { headers: Object.assign({}, defaults && defaults.headers, c && c.headers) })); }; });
    ax.create = function (d) { return makeAxios(Object.assign({}, defaults, d)); };
    ax.defaults = defaults || {}; ax.interceptors = { request: { use: function () {} }, response: { use: function () {} } };
    return ax;
  }
  MODULES.axios = makeAxios({});

  /* ---------------- email, SMS ---------------- */
  MODULES.nodemailer = { createTransport: function (opts) { return { sendMail: function (m, cb) { var id = '<' + rid(12) + '@digitika.dev>'; OUTBOX.push({ kind: 'Email', to: m.to, subject: m.subject, body: m.text || String(m.html || '').replace(/<[^>]+>/g, ' ') }); logEvent('✉️ Email to ' + m.to + ': ' + m.subject); drawOutbox(); var info = { messageId: id, accepted: [].concat(m.to), response: '250 OK (simulated)' }; if (cb) { cb(null, info); return; } return Promise.resolve(info); }, verify: function () { return Promise.resolve(true); } }; } };
  MODULES.africastalking = function (o) { return { SMS: { send: function (m) { var to = [].concat(m.to); to.forEach(function (n) { OUTBOX.push({ kind: 'SMS', to: n, subject: m.from ? 'From ' + m.from : '', body: m.message }); }); logEvent('💬 SMS to ' + to.join(', ') + ': ' + String(m.message).slice(0, 60)); drawOutbox();
    return Promise.resolve({ SMSMessageData: { Message: 'Sent to ' + to.length + '/' + to.length + ' Total Cost: KES ' + (0.8 * to.length).toFixed(4), Recipients: to.map(function (n) { return { statusCode: /^\+2547\d{8}$|^\+2541\d{8}$/.test(n) ? 101 : 403, number: n, status: /^\+2547\d{8}$|^\+2541\d{8}$/.test(n) ? 'Success' : 'InvalidPhoneNumber', cost: 'KES 0.8000', messageId: 'ATXid_' + rid(16) }; }) } }); } } }; };
  W.__outbox = OUTBOX;

  /* ---------------- socket.io (simulated, server and clients in one page) ---------------- */
  var IO = null;
  function Emitter() { var h = {}; return { on: function (e, f) { (h[e] = h[e] || []).push(f); return this; }, _emit: function (e, args) { (h[e] || []).forEach(function (f) { try { f.apply(null, args); } catch (x) { console.error(x); } }); } }; }
  function SocketServer() {
    var srv = Emitter(), sockets = [], rooms = {};
    function deliver(list, e, args) { list.forEach(function (s) { setTimeout(function () { try { s._client._emit(e, args); } catch (x) { console.error('socket deliver: ' + (x && x.stack || x)); } }, 10); }); }
    srv.emit = function (e) { var a = [].slice.call(arguments, 1); logEvent('📡 io.emit("' + e + '") to ' + sockets.length + ' client(s)'); deliver(sockets, e, a); };
    srv.to = srv.in = function (room) { return { emit: function (e) { var a = [].slice.call(arguments, 1); deliver(sockets.filter(function (s) { return s.rooms.has(room); }), e, a); } }; };
    srv._connect = function (client, name) {
      var s = Emitter(); s.id = rid(20); s.rooms = new Set([s.id]); s._client = client; s.handshake = { auth: client.auth || {}, query: {} }; s.data = {};
      s.emit = function (e) { var a = [].slice.call(arguments, 1); deliver([s], e, a); };
      s.join = function (r) { s.rooms.add(r); }; s.leave = function (r) { s.rooms.delete(r); };
      s.broadcast = { emit: function (e) { var a = [].slice.call(arguments, 1); deliver(sockets.filter(function (x) { return x !== s; }), e, a); }, to: function (r) { return { emit: function (e) { var a = [].slice.call(arguments, 1); deliver(sockets.filter(function (x) { return x !== s && x.rooms.has(r); }), e, a); } }; } };
      s.to = function (r) { return s.broadcast.to(r); };
      s.disconnect = function () { sockets.splice(sockets.indexOf(s), 1); s._emit('disconnect', ['client namespace disconnect']); };
      sockets.push(s); client._server = s;
      setTimeout(function () { try { srv._emit('connection', [s]); client._emit('connect', []); } catch (x) { console.error('socket connect: ' + (x && x.stack || x)); } }, 5);
      return s;
    };
    srv.sockets = { sockets: { size: 0 } }; Object.defineProperty(srv, 'engine', { get: function () { return { clientsCount: sockets.length }; } });
    srv.use = function () {};
    IO = srv; return srv;
  }
  MODULES['socket.io'] = { Server: function () { return SocketServer(); } };
  W.connectClient = function (name, auth) { if (!IO) { console.error('connectClient: no socket.io server yet. Create one with new Server(server) first.'); var dummy = Emitter(); dummy.emit = function () {}; dummy.disconnect = function () {}; return dummy; } var c = Emitter(); c.name = name || 'client'; c.auth = auth; c.id = null; c.emit = function (e) { var a = [].slice.call(arguments, 1); var srvSock = c._server; logEvent('↗ ' + c.name + ' emits "' + e + '"'); setTimeout(function () { try { srvSock._emit(e, a); } catch (x) { console.error('socket emit: ' + (x && x.stack || x)); } }, 10); }; c.disconnect = function () { c._server.disconnect(); }; IO._connect(c, name); return c; };

  /* ---------------- tiny Jest + supertest ---------------- */
  var TESTS = [], SUITE = [], BEFORE = [];
  W.__tests = null;
  function fmt(v) { try { return JSON.stringify(v); } catch (e) { return String(v); } }
  function expect(actual) {
    function mk(neg) {
      function ck(ok, msg) { if (neg ? ok : !ok) throw new Error(msg.replace('{not}', neg ? 'not ' : '')); }
      var m = {
        toBe: function (e) { ck(Object.is(actual, e), 'Expected ' + fmt(actual) + ' {not}to be ' + fmt(e)); },
        toEqual: function (e) { ck(JSON.stringify(actual) === JSON.stringify(e), 'Expected ' + fmt(actual) + ' {not}to equal ' + fmt(e)); },
        toStrictEqual: function (e) { ck(JSON.stringify(actual) === JSON.stringify(e), 'Expected ' + fmt(actual) + ' {not}to strictly equal ' + fmt(e)); },
        toBeTruthy: function () { ck(!!actual, 'Expected ' + fmt(actual) + ' {not}to be truthy'); }, toBeFalsy: function () { ck(!actual, 'Expected ' + fmt(actual) + ' {not}to be falsy'); },
        toBeNull: function () { ck(actual === null, 'Expected ' + fmt(actual) + ' {not}to be null'); }, toBeDefined: function () { ck(actual !== undefined, 'Expected value {not}to be defined'); }, toBeUndefined: function () { ck(actual === undefined, 'Expected ' + fmt(actual) + ' {not}to be undefined'); },
        toContain: function (e) { ck(actual != null && actual.indexOf(e) >= 0, 'Expected ' + fmt(actual) + ' {not}to contain ' + fmt(e)); },
        toHaveLength: function (n) { ck(actual != null && actual.length === n, 'Expected length ' + (actual && actual.length) + ' {not}to be ' + n); },
        toHaveProperty: function (k, v) { var has = actual != null && getPath(actual, k) !== undefined; ck(arguments.length > 1 ? has && eq(getPath(actual, k), v) : has, 'Expected object {not}to have property ' + k); },
        toBeGreaterThan: function (n) { ck(actual > n, 'Expected ' + actual + ' {not}to be greater than ' + n); }, toBeLessThan: function (n) { ck(actual < n, 'Expected ' + actual + ' {not}to be less than ' + n); },
        toBeGreaterThanOrEqual: function (n) { ck(actual >= n, 'Expected ' + actual + ' {not}to be >= ' + n); }, toBeLessThanOrEqual: function (n) { ck(actual <= n, 'Expected ' + actual + ' {not}to be <= ' + n); },
        toBeCloseTo: function (n, d) { ck(Math.abs(actual - n) < Math.pow(10, -(d === undefined ? 2 : d)) / 2, 'Expected ' + actual + ' {not}to be close to ' + n); },
        toMatch: function (re) { ck(new RegExp(re).test(actual), 'Expected ' + fmt(actual) + ' {not}to match ' + re); },
        toMatchObject: function (o) { ck(Object.keys(o).every(function (k) { return JSON.stringify(actual && actual[k]) === JSON.stringify(o[k]); }), 'Expected ' + fmt(actual) + ' {not}to match object ' + fmt(o)); },
        toThrow: function (msg) { var threw = false, em = ''; try { actual(); } catch (e) { threw = true; em = e.message; } ck(threw && (!msg || em.indexOf(msg) >= 0 || (msg instanceof RegExp && msg.test(em))), 'Expected function {not}to throw' + (msg ? ' "' + msg + '"' : '') + (threw ? ' (it threw "' + em + '")' : '')); }
      };
      return m;
    }
    var api = mk(false); api.not = mk(true);
    api.resolves = new Proxy({}, { get: function (_, k) { return function () { var a = arguments; return Promise.resolve(actual).then(function (v) { return expect(v)[k].apply(null, a); }); }; } });
    api.rejects = new Proxy({}, { get: function (_, k) { return function () { var a = arguments; return Promise.resolve(actual).then(function () { throw new Error('Expected promise to reject'); }, function (e) { return expect(function () { throw e; })[k].apply(null, a); }); }; } });
    return api;
  }
  W.expect = expect;
  W.describe = function (name, fn) { SUITE.push(name); try { fn(); } finally { SUITE.pop(); } };
  W.test = W.it = function (name, fn) { TESTS.push({ name: SUITE.concat(name).join(' › '), fn: fn, before: BEFORE.slice() }); scheduleRun(); };
  W.beforeEach = function (fn) { BEFORE.push(fn); };
  W.beforeAll = function (fn) { fn(); };
  W.afterAll = W.afterEach = function () {};
  var runScheduled = false;
  function scheduleRun() {
    if (runScheduled) return; runScheduled = true;
    setTimeout(function () {
      var results = [], i = 0;
      function nextTest() {
        if (i >= TESTS.length) { W.__tests = results; drawTests(results); return; }
        var t = TESTS[i++];
        Promise.resolve().then(function () { return t.before.reduce(function (p, b) { return p.then(function () { return b(); }); }, Promise.resolve()); })
          .then(function () { return t.fn(); })
          .then(function () { results.push({ name: t.name, ok: true }); }, function (e) { results.push({ name: t.name, ok: false, err: e && e.message || String(e) }); })
          .then(nextTest);
      }
      nextTest();
    }, 50);
  }
  function supertest(app) {
    function call(method, path) {
      var body, headers = {}, expects = [];
      var chain = {
        send: function (b) { body = b; return chain; }, set: function (k, v) { if (typeof k === 'object') Object.assign(headers, k); else headers[k] = v; return chain; },
        expect: function (a, b) { expects.push([a, b]); return chain; },
        then: function (ok, bad) {
          var saved = SERVER.app; SERVER.app = app;
          return request(method, path, body, headers).then(function (r) { SERVER.app = saved || app;
            var out = { status: r.status, body: r.body, text: r.text, headers: r.headers, statusCode: r.status };
            expects.forEach(function (e) { if (typeof e[0] === 'number' && r.status !== e[0]) throw new Error('expected ' + e[0] + ' "' + (STATUS[e[0]] || '') + '", got ' + r.status + ' "' + (STATUS[r.status] || '') + '"'); if (typeof e[0] === 'function') e[0](out); if (typeof e[0] === 'string' && r.headers[e[0].toLowerCase()] !== undefined && e[1] instanceof RegExp && !e[1].test(r.headers[e[0].toLowerCase()])) throw new Error('header ' + e[0] + ' mismatch'); });
            return out; }).then(ok, bad);
        }
      };
      return chain;
    }
    var o = {}; ['get', 'post', 'put', 'patch', 'delete'].forEach(function (m) { o[m] = function (p) { return call(m.toUpperCase(), p); }; }); return o;
  }
  MODULES.supertest = supertest;

  /* ---------------- require ---------------- */
  W.require = function (name) {
    if (name in MODULES) return MODULES[name];
    var e = new Error("Cannot find module '" + name + "'. This browser lab includes: " + Object.keys(MODULES).join(', ') + '.'); e.code = 'MODULE_NOT_FOUND'; throw e;
  };

  /* ---------------- the lab UI (API tester, events, outbox, tests) ---------------- */
  var STYLE = '.nl{font:14px/1.45 system-ui,Arial,sans-serif;color:#1d1320}.nl h3{font-size:15px;margin:0 0 6px}.nl-card{border:1px solid #e4d6df;border-radius:10px;padding:10px 12px;margin:0 0 10px;background:#fff}.nl-bar{display:flex;gap:6px;flex-wrap:wrap;align-items:center}.nl select,.nl input,.nl textarea{font:13px ui-monospace,Menlo,monospace;border:1px solid #d7c6d2;border-radius:6px;padding:6px 8px}.nl input.nl-path{flex:1;min-width:160px}.nl textarea{width:100%;box-sizing:border-box;min-height:56px;margin-top:6px}.nl button{font:600 13px system-ui;background:#7a1f6b;color:#fff;border:0;border-radius:6px;padding:7px 14px;cursor:pointer}.nl-res pre{background:#1e0f1b;color:#f6eef3;border-radius:8px;padding:10px;max-height:240px;overflow:auto;margin:6px 0 0;white-space:pre-wrap;word-break:break-word;font:12.5px ui-monospace,Menlo,monospace}.nl-st{font-weight:700}.nl-st.ok{color:#1b7a3a}.nl-st.bad{color:#b3261e}.nl-routes{font:12.5px ui-monospace,Menlo,monospace;color:#5b4656}.nl-routes span{display:inline-block;background:#f6eef3;border-radius:5px;padding:1px 6px;margin:2px 4px 2px 0;cursor:pointer}.nl-ev{font:12.5px ui-monospace,Menlo,monospace;max-height:140px;overflow:auto}.nl-ev div{border-bottom:1px dashed #eadde6;padding:2px 0}.nl-t div{padding:3px 0}.nl-t .ok{color:#1b7a3a}.nl-t .bad{color:#b3261e}.nl-phone{position:fixed;right:12px;bottom:12px;width:230px;background:#0b3d1e;color:#e9ffe9;border-radius:18px;padding:14px;box-shadow:0 8px 30px rgba(0,0,0,.35);font:13px system-ui;z-index:9}.nl-phone .nl-ph-top{font-weight:700;font-size:12px;margin-bottom:6px;color:#8be28b}.nl-phone input{width:100%;box-sizing:border-box;margin:4px 0 8px;font-size:18px;letter-spacing:6px;text-align:center}.nl-ph-b{display:flex;justify-content:space-between}.nl-phone button{background:#1b7a3a}.nl-phone button[data-a=cancel]{background:#5a6b5f}';
  var ui = null;
  var pendingUI = [];
  function whenBody(f) { if (DOC.body) return f(); if (!pendingUI.length) DOC.addEventListener('DOMContentLoaded', function () { pendingUI.splice(0).forEach(function (g) { g(); }); }); pendingUI.push(f); }
  function ensureUI() {
    if (ui) return ui;
    var st = DOC.createElement('style'); st.textContent = STYLE; DOC.head.appendChild(st);
    ui = DOC.createElement('div'); ui.className = 'nl'; ui.id = 'nl';
    DOC.body.insertBefore(ui, DOC.body.firstChild);
    return ui;
  }
  function renderUI() {
    if (!DOC.body) return whenBody(renderUI);
    var u = ensureUI(); if (u.querySelector('.nl-api')) { drawRoutes(); return; }
    u.insertAdjacentHTML('beforeend', '<div class="nl-card nl-api"><h3>🟢 Server running at http://localhost:' + SERVER.port + ' <small style="font-weight:400;color:#7a6a75">(simulated in your browser)</small></h3>' +
      '<div class="nl-routes"></div><div class="nl-bar" style="margin-top:8px"><select class="nl-m" aria-label="Method"><option>GET</option><option>POST</option><option>PUT</option><option>PATCH</option><option>DELETE</option></select>' +
      '<input class="nl-path" value="/" aria-label="Path"><button type="button" class="nl-send">Send</button></div>' +
      '<textarea class="nl-body" placeholder=\'JSON body for POST/PUT/PATCH, e.g. {"title": "Kintu"}\' aria-label="Request body"></textarea>' +
      '<input class="nl-h" style="width:100%;box-sizing:border-box;margin-top:6px" placeholder="Headers (optional), e.g. Authorization: Bearer eyJ..." aria-label="Headers">' +
      '<div class="nl-res"></div></div><div class="nl-card"><h3>Server events</h3><div class="nl-ev"><div style="color:#7a6a75">Requests, emails, SMS and M-Pesa events appear here.</div></div></div>');
    var send = u.querySelector('.nl-send');
    send.onclick = function () {
      var m = u.querySelector('.nl-m').value, p = u.querySelector('.nl-path').value, b = u.querySelector('.nl-body').value.trim(), hs = {}, hv = u.querySelector('.nl-h').value.trim();
      if (hv) hv.split(/;\s*(?=[A-Za-z-]+:)/).forEach(function (line) { var i = line.indexOf(':'); if (i > 0) hs[line.slice(0, i).trim()] = line.slice(i + 1).trim(); });
      var body; if (b && m !== 'GET') { try { body = JSON.parse(b); } catch (e) { body = b; hs['Content-Type'] = hs['Content-Type'] || 'application/json'; } }
      request(m, p, body, hs).then(showRes, function (e) { u.querySelector('.nl-res').innerHTML = '<pre>' + esc(e.message) + '</pre>'; });
    };
    drawRoutes();
  }
  function showRes(r) {
    var el = ui.querySelector('.nl-res'); if (!el) return;
    logEvent(r.timeout ? '⚠ No response after 5 s' : 'Response ' + r.status + ' in ' + r.ms + ' ms');
    el.innerHTML = '<div style="margin-top:8px">' + (r.timeout ? '<span class="nl-st bad">No response</span>: your route never called res.json(), res.send() or next(). The request hangs.' : '<span class="nl-st ' + (r.status < 400 ? 'ok' : 'bad') + '">' + r.status + ' ' + esc(r.statusText) + '</span> · ' + r.ms + ' ms · ' + esc(r.headers['content-type'] || '')) + '</div>' +
      (r.timeout ? '' : '<pre>' + esc(typeof r.body === 'object' && r.body !== null ? JSON.stringify(r.body, null, 2) : r.text) + '</pre>');
  }
  W.__showRes = showRes;
  W.__wait = W.__wait || function (ms) { return new Promise(function (r) { setTimeout(r, ms || 60); }); };
  function drawRoutes() {
    var el = ui && ui.querySelector('.nl-routes'); if (!el) return;
    var seen = {};
    el.innerHTML = 'Routes: ' + (SERVER.routes.filter(function (r) { var k = r.method + r.path; if (seen[k]) return false; seen[k] = 1; return true; }).map(function (r) { return '<span data-m="' + r.method + '" data-p="' + esc(r.path) + '">' + r.method + ' ' + esc(r.path) + '</span>'; }).join('') || '<i>none yet</i>') + '<br><small>Click a route to fill it in. Routes inside routers show their own path; add the mount prefix (e.g. /api).</small>';
    Array.prototype.forEach.call(el.querySelectorAll('span'), function (s) { s.onclick = function () { ui.querySelector('.nl-m').value = s.getAttribute('data-m'); ui.querySelector('.nl-path').value = s.getAttribute('data-p'); }; });
  }
  function logEvent(t) { EVENTS.push(t); if (!DOC.body) return whenBody(function () { EVENTS.pop(); logEvent(t); }); var u = ensureUI(), ev = u.querySelector('.nl-ev'); if (!ev) { u.insertAdjacentHTML('beforeend', '<div class="nl-card"><h3>Events</h3><div class="nl-ev"></div></div>'); ev = u.querySelector('.nl-ev'); } var d = DOC.createElement('div'); d.textContent = t; ev.appendChild(d); ev.scrollTop = 1e6; }
  W.__events = EVENTS;
  function drawOutbox() { if (!DOC.body) return whenBody(drawOutbox); var u = ensureUI(), ob = u.querySelector('.nl-ob'); if (!ob) { u.insertAdjacentHTML('beforeend', '<div class="nl-card"><h3>Outbox (emails and SMS sent by your code)</h3><div class="nl-ob nl-ev"></div></div>'); ob = u.querySelector('.nl-ob'); }
    ob.innerHTML = OUTBOX.map(function (m) { return '<div><b>' + m.kind + '</b> to ' + esc(m.to) + (m.subject ? ' · ' + esc(m.subject) : '') + '<br>' + esc(String(m.body).slice(0, 200)) + '</div>'; }).join(''); }
  function drawTests(rs) { if (!DOC.body) return whenBody(function () { drawTests(rs); }); var u = ensureUI(); var t = u.querySelector('.nl-t'); if (!t) { u.insertAdjacentHTML('afterbegin', '<div class="nl-card"><h3>Test results</h3><div class="nl-t"></div></div>'); t = u.querySelector('.nl-t'); }
    var pass = rs.filter(function (r) { return r.ok; }).length;
    t.innerHTML = '<div><b>' + (pass === rs.length ? '✅ ' : '❌ ') + pass + ' of ' + rs.length + ' tests passed</b></div>' + rs.map(function (r) { return '<div class="' + (r.ok ? 'ok' : 'bad') + '">' + (r.ok ? '✓ ' : '✗ ') + esc(r.name) + (r.ok ? '' : '<br><small>' + esc(r.err) + '</small>') + '</div>'; }).join('');
    rs.forEach(function (r) { (r.ok ? console.log : console.error)((r.ok ? 'PASS ' : 'FAIL ') + r.name + (r.ok ? '' : ': ' + r.err)); }); }
})();
