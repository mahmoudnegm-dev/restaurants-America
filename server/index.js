'use strict';

/**
 * Fresh Foods - Express server.
 *
 *   npm install && npm start   ->  http://localhost:3000
 *
 * Serves the static site from the repository root and the JSON API under /api.
 */

const path = require('node:path');
const express = require('express');
const { getDb, ROOT } = require('./db');
const { seedDatabase } = require('./seed');
const api = require('./routes');

const PORT = Number(process.env.PORT || 3000);
const app = express();

app.disable('x-powered-by');
app.set('trust proxy', 1);

/* ------------------------------------------------------------ middleware */

app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Permissions-Policy', 'geolocation=(), microphone=(), camera=()');
  res.setHeader(
    'Content-Security-Policy',
    [
      "default-src 'self'",
      "img-src 'self' data:",
      "style-src 'self' 'unsafe-inline' https://cdnjs.cloudflare.com",
      "font-src 'self' https://cdnjs.cloudflare.com data:",
      "script-src 'self'",
      "connect-src 'self'",
      "frame-src https://www.openstreetmap.org",
      "form-action 'self'",
      "base-uri 'self'",
      "object-src 'none'"
    ].join('; ')
  );
  next();
});

app.use(express.json({ limit: '64kb' }));
app.use(express.urlencoded({ extended: false, limit: '64kb' }));

// Small in-memory rate limiter for the public write endpoints.
const buckets = new Map();
function rateLimit({ windowMs, max, key }) {
  return (req, res, next) => {
    const id = `${key}:${req.ip}`;
    const now = Date.now();
    const bucket = buckets.get(id);
    if (!bucket || bucket.resetAt < now) {
      buckets.set(id, { count: 1, resetAt: now + windowMs });
      return next();
    }
    bucket.count += 1;
    if (bucket.count > max) {
      res.setHeader('Retry-After', Math.ceil((bucket.resetAt - now) / 1000));
      return res.status(429).json({ error: 'Too many requests. Please try again in a few minutes.' });
    }
    next();
  };
}

setInterval(() => {
  const now = Date.now();
  for (const [key, bucket] of buckets) {
    if (bucket.resetAt < now) buckets.delete(key);
  }
}, 60_000).unref();

app.use('/api/orders', (req, res, next) => (req.method === 'POST' ? rateLimit({ windowMs: 600_000, max: 12, key: 'orders' })(req, res, next) : next()));
app.use('/api/reservations', (req, res, next) => (req.method === 'POST' ? rateLimit({ windowMs: 600_000, max: 12, key: 'reservations' })(req, res, next) : next()));
app.use('/api/contact', (req, res, next) => (req.method === 'POST' ? rateLimit({ windowMs: 600_000, max: 8, key: 'contact' })(req, res, next) : next()));
app.use('/api/admin/login', (req, res, next) => (req.method === 'POST' ? rateLimit({ windowMs: 900_000, max: 15, key: 'login' })(req, res, next) : next()));

/* ------------------------------------------------------------------- api */

app.use('/api', api);

app.use('/api', (req, res) => {
  res.status(404).json({ error: 'Unknown API endpoint.' });
});

/* ---------------------------------------------------------------- static */

const BLOCKED = ['/server', '/tests', '/node_modules', '/data/restaurant.db', '/package.json', '/package-lock.json', '/.env', '/.git'];
app.use((req, res, next) => {
  const pathname = req.path.toLowerCase();
  if (BLOCKED.some((prefix) => pathname === prefix || pathname.startsWith(prefix + '/'))) {
    return res.status(404).type('text/plain').send('Not found');
  }
  next();
});

app.use(
  express.static(ROOT, {
    extensions: ['html'],
    index: 'index.html',
    setHeaders(res, filePath) {
      if (/\.(png|jpe?g|webp|gif|svg|avif)$/i.test(filePath)) {
        res.setHeader('Cache-Control', 'public, max-age=604800');
      } else if (/\.(css|js)$/i.test(filePath)) {
        res.setHeader('Cache-Control', 'public, max-age=3600');
      } else {
        res.setHeader('Cache-Control', 'no-cache');
      }
    }
  })
);

app.use((req, res) => {
  res.status(404).type('html').send(
    '<!doctype html><meta charset="utf-8"><title>Page not found - Fresh Foods</title>' +
      '<body style="font-family:Arial,sans-serif;text-align:center;padding:80px 20px">' +
      '<h1 style="font-size:40px;margin:0 0 10px">Page not found</h1>' +
      '<p style="color:#555">The page you asked for is not on the menu.</p>' +
      '<p><a href="/" style="color:#111">Back to the home page</a></p></body>'
  );
});

/* ------------------------------------------------------------- errors */

app.use((error, req, res, next) => {
  if (res.headersSent) return next(error);
  const status = error.status && Number.isInteger(error.status) ? error.status : 500;
  if (status >= 500) {
    console.error('[api]', error);
  }
  res.status(status).json({
    error: status >= 500 ? 'Something went wrong on our side. Please try again.' : error.message
  });
});

/* ----------------------------------------------------------------- boot */

const db = getDb();
seedDatabase(db);

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`Fresh Foods is running on http://localhost:${PORT}`);
    console.log(`Admin dashboard:  http://localhost:${PORT}/admin/`);
  });
}

module.exports = app;
