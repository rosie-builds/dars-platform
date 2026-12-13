'use strict';
const http = require('node:http');
const path = require('node:path');
const fs = require('node:fs');
const { parseCookies, readBody, parseUrlEncoded, parseMultipart, Router, serveStatic } = require('./lib/http');
const { db: openDb, now } = require('./lib/db');
const { userFromToken } = require('./lib/auth');
const { t: makeT, categoryLabel } = require('./lib/i18n');
const { e, icon, siteLayout, brandMark } = require('./lib/ui');

const PORT = Number(process.env.PORT || 4321);
const PUBLIC_DIR = path.join(__dirname, 'public');
const db = openDb();

const router = new Router();
require('./routes/public').register(router);
require('./routes/student').register(router);
require('./routes/teacher').register(router);
require('./routes/admin').register(router);

function notFound(ctx, message) {
  const body = `<div class="empty" style="padding:80px 20px">${icon('help')}
    <h2 style="font-size:22px;color:#241B2E">404</h2><p>${e(message || 'الصفحة مش موجودة')}</p>
    <a class="btn btn-ghost btn-sm" href="/">الرئيسية</a></div>`;
  ctx.send(siteLayout(ctx, { title: '404', body }), 404);
}

function forbidden(ctx, message) {
  const body = `<div class="empty" style="padding:80px 20px">${icon('shield')}
    <h2 style="font-size:22px;color:#241B2E">403</h2><p>${e(message)}</p>
    <a class="btn btn-ghost btn-sm" href="/">الرئيسية</a></div>`;
  ctx.send(siteLayout(ctx, { title: '403', body }), 403);
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://' + (req.headers.host || 'localhost'));
  const pathname = decodeURIComponent(url.pathname);

  // static assets
  if (req.method === 'GET' && (pathname.startsWith('/styles.css') || pathname.startsWith('/app.js') || pathname.startsWith('/fonts/') || pathname.startsWith('/favicon'))) {
    if (serveStatic(PUBLIC_DIR, pathname, res)) return;
    res.writeHead(404); return res.end('not found');
  }

  const cookies = parseCookies(req.headers.cookie);
  let body = {};
  let files = [];
  if (req.method === 'POST') {
    try {
      const raw = await readBody(req);
      const type = req.headers['content-type'] || '';
      if (type.includes('multipart/form-data')) {
        const m = /boundary=(?:"([^"]+)"|([^;]+))/i.exec(type);
        const parsed = parseMultipart(raw, (m[1] || m[2]).trim());
        body = parsed.fields; files = parsed.files;
      } else {
        body = parseUrlEncoded(raw);
      }
    } catch (err) {
      res.writeHead(413); return res.end('payload too large');
    }
  }

  const user = userFromToken(db, cookies.sid);
  const locale = (cookies.locale === 'en' || cookies.locale === 'ar') ? cookies.locale : (user ? user.locale : 'ar');
  const t = makeT(locale);

  const ctx = {
    req, res, db, user, locale, t, body, files, cookies,
    catLabel: categoryLabel(locale),
    params: {}, query: url.searchParams, path: pathname,
    flashMsg: cookies.flash || '', flashKind: cookies.flashKind || 'ok',
    setCookie(name, value, maxAge) {
      const prev = res.getHeader('Set-Cookie') || [];
      const arr = Array.isArray(prev) ? prev.slice() : [prev];
      arr.push(`${name}=${encodeURIComponent(value)}; Path=/; Max-Age=${maxAge}; SameSite=Lax; HttpOnly`);
      res.setHeader('Set-Cookie', arr);
    },
    setFlash(msg, kind) {
      ctx.setCookie('flash', msg, 20);
      ctx.setCookie('flashKind', kind || 'ok', 20);
    },
    send(html, status) {
      // clear one-shot flash cookies in the same response that renders them
      if (cookies.flash || cookies.flashKind) {
        const prev = res.getHeader('Set-Cookie');
        const arr = (Array.isArray(prev) ? prev.slice() : prev ? [prev] : []);
        arr.push('flash=; Path=/; Max-Age=0', 'flashKind=; Path=/; Max-Age=0');
        res.setHeader('Set-Cookie', arr);
      }
      res.writeHead(status || 200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(html);
    },
    redirect(loc) { res.writeHead(302, { Location: loc }); res.end(); },
    json(obj) { res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(obj)); }
  };

  const match = router.match(req.method, pathname);
  if (!match.route) {
    if (match.pathMatched) return notFound(ctx, locale === 'ar' ? 'الطريقة غير مدعومة' : 'Method not allowed');
    return notFound(ctx);
  }
  ctx.params = match.params;

  // role gates
  const guarded = [['/app', 'any'], ['/checkout', 'any'], ['/files', 'any'], ['/teach', 'teacher'], ['/admin', 'admin']];
  for (const [prefix, need] of guarded) {
    if (pathname === prefix || pathname.startsWith(prefix + '/')) {
      if (!user) return ctx.redirect('/login?next=' + encodeURIComponent(pathname));
      if (need !== 'any' && user.role !== need) {
        return forbidden(ctx, locale === 'ar' ? 'الصفحة دي مخصصة لحساب ' + (need === 'teacher' ? 'مدرس' : 'إدارة') + '.' : 'This area is for ' + need + ' accounts.');
      }
    }
  }

  try {
    await match.route.handler(ctx);
  } catch (err) {
    console.error('[error]', req.method, pathname, err);
    if (!res.headersSent) {
      res.writeHead(500, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(`<pre style="padding:24px;font-family:monospace">500 · ${e(err.message)}\n\n${e(err.stack || '')}</pre>`);
    }
  }
});

server.listen(PORT, () => {
  console.log(`Dars running on http://localhost:${PORT}`);
  console.log(`DB: ${process.env.DB_PATH || path.join(__dirname, 'data', 'app.db')}`);
});
