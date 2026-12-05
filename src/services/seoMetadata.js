'use strict';

const SITE_URL = 'https://notp.ratunokos.site';
const OG_IMAGE_URL = `${SITE_URL}/og-image.svg`;

const PAGE_METADATA = Object.freeze({
  '/': {
    title: 'Nokos OTP - Beli Nomor WhatsApp dan Verifikasi OTP Instan',
    description: 'Nokos OTP (notp.ratunokos.site) - beli nomor Nokos WhatsApp murah untuk verifikasi OTP Instan. Nomor Indonesia & luar negeri, proses cepat, refund 100%, mulai Rp 1.200.',
    keywords: 'nokos otp, nokos otp site, nokosotp, beli nomor wa, nokos wa murah, verifikasi otp whatsapp, nomor kosong indonesia, nomor kosong luar negeri, beli nokos whatsapp, otp instan, nokos indo, nokos luar, ratu nokos, ratunokos, ratunokos.site, notp ratunokos, beli nomor kosong, nomor sementara whatsapp, otp whatsapp murah, nomor kosong otp, nokos murah indonesia',
    name: 'Beranda',
    indexable: true,
  },
  '/login': {
    title: 'Masuk Akun - Nokos OTP',
    description: 'Masuk ke akun Nokos OTP untuk membeli nomor WhatsApp dan verifikasi OTP Instan.',
    keywords: 'login nokos otp, masuk akun nokos otp, beli nokos otp instan',
    name: 'Masuk',
    indexable: false,
  },
  '/register': {
    title: 'Daftar Gratis - Nokos OTP',
    description: 'Daftar akun Nokos OTP gratis dan mulai beli nomor WhatsApp untuk verifikasi OTP Instan.',
    keywords: 'daftar nokos otp, registrasi nokos otp, daftar beli nokos otp instan',
    name: 'Daftar',
    indexable: false,
  },
  '/beranda': {
    title: 'Beli Nomor WhatsApp dan OTP Instan - Nokos OTP',
    description: 'Pilih nomor WhatsApp Indonesia atau luar negeri untuk verifikasi OTP Instan. Stok selalu tersedia, proses otomatis.',
    keywords: 'beli nomor whatsapp, otp instan, nokos indo, nokos luar, nokos otp beranda',
    name: 'Beranda',
    indexable: false,
  },
  '/riwayat': {
    title: 'Riwayat Transaksi - Nokos OTP',
    description: 'Lihat riwayat order nomor WhatsApp dan deposit pada akun Nokos OTP.',
    keywords: 'riwayat order nokos otp, riwayat deposit, histori transaksi otp instan',
    name: 'Riwayat',
    indexable: false,
  },
  '/referral': {
    title: 'Program Referral - Nokos OTP',
    description: 'Undang teman ke Nokos OTP dan dapatkan komisi dari setiap deposit mereka. Program referral tanpa batas.',
    keywords: 'referral nokos otp, kode undangan, komisi referral, penghasilan referral otp instan',
    name: 'Referral',
    indexable: false,
  },
  '/withdrawal': {
    title: 'Tarik Saldo - Nokos OTP',
    description: 'Tarik saldo Nokos OTP ke DANA, GoPay, atau SeaBank. Gratis biaya admin, minimal Rp 15.000.',
    keywords: 'tarik saldo nokos otp, withdraw saldo, cairkan saldo nokos otp instan',
    name: 'Penarikan',
    indexable: false,
  },
  '/admin': {
    title: 'Administrasi - Nokos OTP',
    description: 'Halaman administrasi internal Nokos OTP.',
    keywords: 'administrasi nokos otp',
    name: 'Administrasi',
    indexable: false,
  },
  '/exam.html': {
    title: 'Pengelola URL Internal - Nokos OTP',
    description: 'Halaman utilitas internal Nokos OTP.',
    keywords: 'utilitas internal nokos otp',
    name: 'Utilitas',
    indexable: false,
  },
  '/dynamicui.html': {
    title: 'Pratinjau WebView Internal - Nokos OTP',
    description: 'Halaman pratinjau WebView internal Nokos OTP.',
    keywords: 'pratinjau WebView nokos otp',
    name: 'Pratinjau',
    indexable: false,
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
    title: isNotFound
      ? 'Halaman Tidak Ditemukan - Nokos OTP'
      : 'Gangguan Server - Nokos OTP',
    description: isNotFound
      ? 'Halaman yang kamu cari tidak ditemukan di Nokos OTP.'
      : 'Terjadi gangguan saat memproses permintaan di Nokos OTP.',
    keywords: 'Nokos OTP',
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
  const breadcrumbNames =
    page.pathname === '/'
      ? [{ name: 'Beranda', path: '/' }]
      : [
          { name: 'Beranda', path: '/' },
          { name: page.name, path: page.pathname },
        ];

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
        name: 'Nokos OTP',
        alternateName: ['nokosotp', 'nokos otp', 'notp.ratunokos.site', 'ratu nokos', 'ratunokos'],
        url: SITE_URL,
        logo: `${SITE_URL}/logo.svg`,
        description:
          'Layanan beli nomor WhatsApp (Nokos) untuk verifikasi OTP Instan. Murah, cepat, refund 100%.',
        parentOrganization: {
          '@type': 'Organization',
          name: 'Ratu Nokos',
          url: 'https://ratunokos.site',
        },
      },
      {
        '@type': 'WebSite',
        '@id': `${SITE_URL}/#website`,
        name: 'Nokos OTP',
        url: SITE_URL,
        inLanguage: 'id-ID',
        publisher: { '@id': `${SITE_URL}/#organization` },
        potentialAction: {
          '@type': 'SearchAction',
          target: {
            '@type': 'EntryPoint',
            urlTemplate: `${SITE_URL}/?q={search_term_string}`,
          },
          'query-input': 'required name=search_term_string',
        },
      },
      {
        '@type': 'Service',
        name: 'Nomor WhatsApp dan OTP Instan',
        provider: { '@id': `${SITE_URL}/#organization` },
        description:
          'Beli nomor WhatsApp (Nokos) untuk verifikasi OTP Instan. Tersedia nomor Indonesia dan luar negeri, mulai Rp 1.200. Murah, proses otomatis, refund 100%.',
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
  const page =
    typeof pageOrPathname === 'string'
      ? getPageMetadata(pageOrPathname)
      : pageOrPathname;

  const title = escapeAttribute(page.title);
  const description = escapeAttribute(page.description);
  const keywords = escapeAttribute(page.keywords);
  const canonicalUrl = escapeAttribute(page.canonicalUrl);
  const structuredData = JSON.stringify(createStructuredData(page)).replace(
    /</g,
    '\\u003c'
  );

  return [
    `<title>${title}</title>`,
    `<meta name="description" content="${description}">`,
    `<meta name="keywords" content="${keywords}">`,
    `<meta name="robots" content="${page.robots}">`,
    `<meta name="googlebot" content="${page.robots}">`,
    `<link rel="canonical" href="${canonicalUrl}">`,
    '<link rel="icon" type="image/svg+xml" href="/logo.svg">',
    '<link rel="apple-touch-icon" href="/logo.svg">',
    `<meta property="og:title" content="${title}">`,
    `<meta property="og:description" content="${description}">`,
    `<meta property="og:url" content="${canonicalUrl}">`,
    '<meta property="og:type" content="website">',
    '<meta property="og:site_name" content="Nokos OTP">',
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
    'Disallow: /referral',
    'Disallow: /withdrawal',
    'Disallow: /deposit',
    '',
    `Sitemap: ${SITE_URL}/sitemap.xml`,
    '',
  ].join('\n');
}

function generateSitemapXml() {
  const urls = Object.keys(PAGE_METADATA)
    .filter((pathname) => PAGE_METADATA[pathname].indexable)
    .map((pathname) => `${SITE_URL}${pathname === '/' ? '/' : pathname}`);
  const entries = urls
    .map((url) => `  <url><loc>${url}</loc></url>`)
    .join('\n');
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
