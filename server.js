require('dotenv').config();
const express = require('express');
const fs = require('fs');
const path = require('path');

require('./src/config/firebase');

const purchaseRoutes  = require('./src/routes/purchaseRoutes');
const orderRoutes     = require('./src/routes/orderRoutes');
const cancelRoutes    = require('./src/routes/cancelRoutes');
const adminRoutes     = require('./src/routes/adminRoutes');
const registerRoutes  = require('./src/routes/registerRoutes');
const depositRoutes   = require('./src/routes/depositRoutes');
const userRoutes      = require('./src/routes/userRoutes');
const withdrawalRoutes = require('./src/routes/withdrawalRoutes');
const cleanupRoutes    = require('./src/routes/cleanupRoutes');
const {
  getPageMetadata,
  getErrorMetadata,
  renderSeoDocument,
  generateRobotsTxt,
  generateSitemapXml,
} = require('./src/services/seoMetadata');

const app  = express();
const PORT = process.env.PORT || 3000;

app.post('/api/deposit/webhook', express.raw({ type: 'application/json' }));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// ── SEO page helper ──────────────────────────────────────────────────────────
function serveSeoPage(fileName, pathname) {
  const filePath = path.join(__dirname, 'public', fileName);
  return (req, res, next) => {
    const metadata = getPageMetadata(pathname);
    fs.promises
      .readFile(filePath, 'utf8')
      .then((template) => {
        res.set('X-Robots-Tag', metadata.robots);
        res.set('Cache-Control', 'public, max-age=300, stale-while-revalidate=86400');
        res.type('html').send(renderSeoDocument(template, metadata));
      })
      .catch(next);
  };
}

function redirectToPath(pathname) {
  return (req, res) => {
    const queryIndex = req.originalUrl.indexOf('?');
    const query = queryIndex === -1 ? '' : req.originalUrl.slice(queryIndex);
    res.redirect(301, `${pathname}${query}`);
  };
}

// ── Dynamic robots.txt & sitemap.xml ────────────────────────────────────────
app.get('/robots.txt', (req, res) => {
  res.set('Cache-Control', 'public, max-age=3600');
  res.type('text/plain').send(generateRobotsTxt());
});

app.get('/sitemap.xml', (req, res) => {
  res.set('Cache-Control', 'public, max-age=3600');
  res.type('application/xml').send(generateSitemapXml());
});

// ── Canonical redirect helpers ───────────────────────────────────────────────
app.get(['/index.html', '/public/index.html'], redirectToPath('/'));
app.get('/public/robots.txt', redirectToPath('/robots.txt'));
app.get('/public/sitemap.xml', redirectToPath('/sitemap.xml'));
app.get(['/withdrawal.html', '/public/withdrawal.html'], redirectToPath('/withdrawal'));
app.get(['/referral.html', '/public/referral.html'], redirectToPath('/referral'));
app.get(['/admin.html', '/public/admin.html'], redirectToPath('/admin'));
app.get('/daftar', redirectToPath('/register'));

// ── SEO-injected page routes ─────────────────────────────────────────────────
app.get('/',           serveSeoPage('index.html',      '/'));
app.get('/login',      serveSeoPage('index.html',      '/login'));
app.get('/register',   serveSeoPage('index.html',      '/register'));
app.get('/beranda',    serveSeoPage('index.html',      '/beranda'));
app.get('/riwayat',    serveSeoPage('index.html',      '/riwayat'));
app.get('/withdrawal', serveSeoPage('withdrawal.html', '/withdrawal'));
app.get('/referral',   serveSeoPage('referral.html',   '/referral'));
app.get('/admin',          serveSeoPage('admin.html',      '/admin'));
app.get('/admin/*',        serveSeoPage('admin.html',      '/admin'));
app.get('/exam.html',      serveSeoPage('exam.html',       '/exam.html'));
app.get('/dynamicui.html', serveSeoPage('dynamicui.html',  '/dynamicui.html'));

// ── Static assets ────────────────────────────────────────────────────────────
app.use(express.static(path.join(__dirname, 'public'), { maxAge: '1d' }));

// ── Health check ─────────────────────────────────────────────────────────────
app.get('/healthz', (req, res) => {
  res.set('X-Robots-Tag', 'noindex, nofollow');
  res.status(200).json({ status: 'OK', timestamp: new Date().toISOString() });
});

// ── API routes ───────────────────────────────────────────────────────────────
app.use('/api', (req, res, next) => {
  res.set('X-Robots-Tag', 'noindex, nofollow, nosnippet');
  next();
});

app.use('/api/register',    registerRoutes);
app.use('/api/purchase',    purchaseRoutes);
app.use('/api/orders',      orderRoutes);
app.use('/api/orders',      cancelRoutes);
app.use('/api/admin',       adminRoutes);
app.use('/api/deposit',     depositRoutes);
app.use('/api/user',        userRoutes);
app.use('/api/withdrawals', withdrawalRoutes);
app.use('/api/cron',        cleanupRoutes);

app.use('/api', (req, res) => {
  res.set('X-Robots-Tag', 'noindex, nofollow, nosnippet');
  res.status(404).json({ error: 'Not found' });
});

// ── 404 fallback ─────────────────────────────────────────────────────────────
app.use((req, res) => {
  if (req.path.startsWith('/api/')) {
    return res.status(404).set('X-Robots-Tag', 'noindex, nofollow').json({ error: 'Not found' });
  }
  const metadata = getErrorMetadata(404, req.path);
  const filePath = path.join(__dirname, 'public', '404.html');
  fs.promises
    .readFile(filePath, 'utf8')
    .then((template) => {
      res.status(404).set('X-Robots-Tag', metadata.robots);
      res.type('html').send(renderSeoDocument(template, metadata));
    })
    .catch(() => {
      res.status(404).set('X-Robots-Tag', 'noindex, nofollow').type('text').send('Not found');
    });
});

// ── Error handler ─────────────────────────────────────────────────────────────
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  console.error('[server] request error:', err.message);
  if (req.path.startsWith('/api/')) {
    return res.status(500).set('X-Robots-Tag', 'noindex, nofollow').json({ error: 'Server error' });
  }
  const metadata = getErrorMetadata(500, req.path);
  const filePath = path.join(__dirname, 'public', '500.html');
  fs.promises
    .readFile(filePath, 'utf8')
    .then((template) => {
      res.status(500).set('X-Robots-Tag', metadata.robots);
      res.type('html').send(renderSeoDocument(template, metadata));
    })
    .catch(() => {
      res.status(500).set('X-Robots-Tag', 'noindex, nofollow').type('text').send('Server error');
    });
});

module.exports = app;

if (require.main === module && !process.env.VERCEL) {
  app.listen(PORT, () => {
    console.log(`[Server] Panel Nokos OTP running on port ${PORT}`);
  });
}
