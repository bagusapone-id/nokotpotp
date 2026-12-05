'use strict';

const SITE_URL = 'https://ratunokos.site';
const OG_IMAGE_URL = `${SITE_URL}/og-image.svg`;

const PAGE_METADATA = Object.freeze({
  '/': {
    title: 'Ratu Nokos - Beli Nokos WhatsApp dan Verifikasi OTP Instan',
    description: 'Ratu Nokos (ratunokos) - beli Nokos WhatsApp murah untuk verifikasi OTP Instan. Lebih dari 5.000 pengguna dan 10.000+ verifikasi OTP Instan. Nokos Indonesia & luar negeri, proses cepat, refund 100%, mulai Rp 1.200.',
    keywords: 'ratunokos, ratunokos.site, ratu nokos, nokos, beli Nokos WhatsApp, Nokos OTP Instan, verifikasi OTP Instan, Nokos murah, Nokos WhatsApp murah, Nokos sementara, OTP WhatsApp Indonesia, Ratu Nokos, beli Nokos WA, Nokos Indonesia, nomor kosong WhatsApp, nomor kosong OTP, beli nomor kosong, Nokos nomor kosong, nomor kosong verifikasi, Nokos murah Indonesia, ratunokos otp, ratunokos wa, beli nokos murah, nokos wa murah',
    name: 'Beranda',
    indexable: true,
  },
  '/login': {
    title: 'Masuk Akun - Ratu Nokos',
    description: 'Masuk ke akun Ratu Nokos untuk membeli Nokos WhatsApp dan verifikasi OTP Instan.',
    keywords: 'login Ratu Nokos, masuk akun Ratu Nokos, beli Nokos OTP Instan',
    name: 'Masuk',
  },
  '/register': {
    title: 'Daftar Gratis - Ratu Nokos',
    description: 'Daftar akun Ratu Nokos gratis dan mulai beli Nokos WhatsApp untuk verifikasi OTP Instan.',
    keywords: 'daftar Ratu Nokos, registrasi Ratu Nokos, daftar beli Nokos OTP Instan, daftar gratis',
    name: 'Daftar',
  },
  '/beranda': {
    title: 'Beli Nokos WhatsApp dan OTP Instan - Ratu Nokos',
    description: 'Pilih Nokos WhatsApp Indonesia atau luar negeri untuk verifikasi OTP Instan. Stok selalu tersedia, proses otomatis.',
    keywords: 'beli Nokos WhatsApp dan OTP Instan, Nokos WA murah, OTP Instan murah, Ratu Nokos beranda',
    name: 'Beranda',
  },
  '/riwayat': {
    title: 'Riwayat Transaksi - Ratu Nokos',
    description: 'Lihat riwayat order Nokos WhatsApp dan deposit pada akun Ratu Nokos.',
    keywords: 'riwayat order Ratu Nokos, riwayat deposit, histori transaksi OTP Instan',
    name: 'Riwayat',
  },
  '/profil': {
    title: 'Profil Akun - Ratu Nokos',
    description: 'Lihat informasi profil dan detail akun Ratu Nokos.',
    keywords: 'profil akun Ratu Nokos, informasi akun',
    name: 'Profil',
  },
  '/referral': {
    title: 'Program Referral - Ratu Nokos',
    description: 'Undang teman ke Ratu Nokos dan dapatkan komisi dari setiap deposit mereka. Program referral tanpa batas.',
    keywords: 'referral Ratu Nokos, kode undangan, komisi referral, penghasilan referral Nokos OTP Instan',
    name: 'Referral',
  },
  '/withdrawal': {
    title: 'Tarik Saldo - Ratu Nokos',
    description: 'Tarik saldo Ratu Nokos ke DANA, GoPay, atau SeaBank. Gratis biaya admin, minimal Rp 15.000.',
    keywords: 'tarik saldo Ratu Nokos, withdraw saldo, cairkan saldo Nokos OTP Instan',
    name: 'Penarikan',
  },
  '/admin': {
    title: 'Administrasi - Ratu Nokos',
    description: 'Halaman administrasi internal Ratu Nokos.',
    keywords: 'administrasi Ratu Nokos',
    name: 'Administrasi',
  },
  '/exam.html': {
    title: 'Pengelola URL Internal - Ratu Nokos',
    description: 'Halaman utilitas internal Ratu Nokos.',
    keywords: 'utilitas internal Ratu Nokos',
    name: 'Utilitas',
  },
  '/dynamicui.html': {
    title: 'Pratinjau WebView Internal - Ratu Nokos',
    description: 'Halaman pratinjau WebView internal Ratu Nokos.',
    keywords: 'pratinjau WebView Ratu Nokos',
    name: 'Pratinjau',
  },
});

function getPageMetadata(pathname) {
  const page = PAGE_METADATA[pathname];
  if (!page) throw new Error(`SEO metadata is not defined for ${pathname}`);

  return {
    ...page,
    pathname,
    canonicalUrl: `${SITE_URL}${pathname === '/' ? '/' : pathname}`,
    robots: page.indexable ? 'index, follow' : 'noindex, nofollow',
  };
}

function getErrorMetadata(statusCode, pathname) {
  const isNotFound = statusCode === 404;
  return {
    pathname,
    title: isNotFound ? 'Halaman Tidak Ditemukan - Ratu Nokos' : 'Gangguan Server - Ratu Nokos',
    description: isNotFound
      ? 'Halaman yang kamu cari tidak ditemukan di Ratu Nokos.'
      : 'Terjadi gangguan saat memproses permintaan di Ratu Nokos.',
    keywords: 'Ratu Nokos',
    name: isNotFound ? 'Halaman tidak ditemukan' : 'Gangguan server',
    indexable: false,
    robots: 'noindex, nofollow',
    canonicalUrl: `${SITE_URL}${pathname}`,
  };
}

function escapeAttribute(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function createStructuredData(page) {
  const breadcrumbNames = page.pathname === '/'
    ? [{ name: 'Beranda', path: '/' }]
    : [{ name: 'Beranda', path: '/' }, { name: page.name, path: page.pathname }];
  const graph = [
    {
      '@type': 'WebPage',
      name: page.title,
      description: page.description,
      url: page.canonicalUrl,
      inLanguage: 'id-ID',
      isPartOf: { '@id': `${SITE_URL}/#website` },
    },
    {
      '@type': 'BreadcrumbList',
      itemListElement: breadcrumbNames.map((breadcrumb, index) => ({
        '@type': 'ListItem',
        position: index + 1,
        name: breadcrumb.name,
        item: `${SITE_URL}${breadcrumb.path === '/' ? '/' : breadcrumb.path}`,
      })),
    },
  ];

  if (page.pathname === '/') {
    graph.push(
      {
        '@type': 'Organization',
        '@id': `${SITE_URL}/#organization`,
        name: 'Ratu Nokos',
        alternateName: ['ratunokos', 'Nokos', 'RatuNokos', 'ratunokos.site'],
        url: SITE_URL,
        logo: `${SITE_URL}/icon-512.png`,
        description: 'Layanan beli Nokos WhatsApp untuk verifikasi OTP Instan. Murah, cepat, refund 100%.',
      },
      {
        '@type': 'WebSite',
        '@id': `${SITE_URL}/#website`,
        name: 'Ratu Nokos',
        url: SITE_URL,
        inLanguage: 'id-ID',
        publisher: { '@id': `${SITE_URL}/#organization` },
        potentialAction: {
          '@type': 'SearchAction',
          target: { '@type': 'EntryPoint', urlTemplate: `${SITE_URL}/?q={search_term_string}` },
          'query-input': 'required name=search_term_string',
        },
      },
      {
        '@type': 'Service',
        name: 'Nokos WhatsApp dan OTP Instan',
        provider: { '@id': `${SITE_URL}/#organization` },
        description: 'Beli Nokos WhatsApp untuk verifikasi OTP Instan. Tersedia Nokos Indonesia dan luar negeri, mulai Rp 1.200. Nokos murah, proses otomatis, refund 100%.',
        offers: {
          '@type': 'Offer',
          priceCurrency: 'IDR',
          price: '1200',
          availability: 'https://schema.org/InStock',
        },
        areaServed: 'ID',
        inLanguage: 'id-ID',
      }
    );
  }

  return { '@context': 'https://schema.org', '@graph': graph };
}

function buildSeoMarkup(pageOrPathname) {
  const page = typeof pageOrPathname === 'string'
    ? getPageMetadata(pageOrPathname)
    : pageOrPathname;
  const title = escapeAttribute(page.title);
  const description = escapeAttribute(page.description);
  const keywords = escapeAttribute(page.keywords);
  const canonicalUrl = escapeAttribute(page.canonicalUrl);
  const structuredData = JSON.stringify(createStructuredData(page)).replace(/</g, '\\u003c');

  return [
    `<title>${title}</title>`,
    `<meta name="description" content="${description}">`,
    `<meta name="keywords" content="${keywords}">`,
    `<meta name="robots" content="${page.robots}">`,
    `<meta name="googlebot" content="${page.robots}">`,
    '<meta name="theme-color" content="#fafafa">',
    `<link rel="canonical" href="${canonicalUrl}">`,
    '<link rel="icon" href="/favicon.ico" sizes="any">',
    '<link rel="icon" type="image/png" sizes="192x192" href="/icon-192.png">',
    '<link rel="icon" type="image/png" sizes="512x512" href="/icon-512.png">',
    '<link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png">',
    '<link rel="manifest" href="/manifest.webmanifest">',
    '<meta name="apple-mobile-web-app-capable" content="yes">',
    '<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">',
    `<meta name="apple-mobile-web-app-title" content="${escapeAttribute(page.name)}">`,
    `<meta property="og:title" content="${title}">`,
    `<meta property="og:description" content="${description}">`,
    `<meta property="og:url" content="${canonicalUrl}">`,
    `<meta property="og:type" content="website">`,
    '<meta property="og:site_name" content="Ratu Nokos">',
    '<meta property="og:locale" content="id_ID">',
    `<meta property="og:image" content="${OG_IMAGE_URL}">`,
    '<meta property="og:image:type" content="image/svg+xml">',
    '<meta property="og:image:width" content="1200">',
    '<meta property="og:image:height" content="630">',
    `<meta property="og:image:alt" content="${title}">`,
    '<meta name="twitter:card" content="summary_large_image">',
    `<meta name="twitter:title" content="${title}">`,
    `<meta name="twitter:description" content="${description}">`,
    `<meta name="twitter:image" content="${OG_IMAGE_URL}">`,
    `<script type="application/ld+json">${structuredData}</script>`,
  ].join('\n  ');
}

function renderSeoDocument(template, pageOrPathname) {
  const marker = '<!-- SEO_METADATA -->';
  if (!template.includes(marker)) {
    throw new Error('SEO metadata marker is missing from the HTML template');
  }
  return template.replace(marker, buildSeoMarkup(pageOrPathname));
}

function generateRobotsTxt() {
  return [
    'User-agent: *',
    'Allow: /',
    'Disallow: /admin',
    'Disallow: /api',
    'Disallow: /login',
    'Disallow: /register',
    'Disallow: /daftar',
    'Disallow: /beranda',
    'Disallow: /riwayat',
    'Disallow: /profil',
    'Disallow: /referral',
    'Disallow: /withdrawal',
    'Disallow: /deposit',
    'Disallow: /dashboard',
    'Disallow: /auth/callback',
    'Disallow: /__/auth/handler',
    'Disallow: /exam.html',
    'Disallow: /dynamicui.html',
    '',
    `Sitemap: ${SITE_URL}/sitemap.xml`,
    '',
  ].join('\n');
}

function generateSitemapXml() {
  const urls = Object.keys(PAGE_METADATA)
    .filter(pathname => PAGE_METADATA[pathname].indexable)
    .map(pathname => `${SITE_URL}${pathname === '/' ? '/' : pathname}`);
  const entries = urls.map(url => `  <url><loc>${url}</loc></url>`).join('\n');
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    entries,
    '</urlset>',
    '',
  ].join('\n');
}

module.exports = {
  SITE_URL,
  PAGE_METADATA,
  getPageMetadata,
  getErrorMetadata,
  buildSeoMarkup,
  renderSeoDocument,
  generateRobotsTxt,
  generateSitemapXml,
};
