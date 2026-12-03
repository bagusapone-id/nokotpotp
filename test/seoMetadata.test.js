'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  PAGE_METADATA,
  buildSeoMarkup,
  generateRobotsTxt,
  generateSitemapXml,
  getPageMetadata,
  renderSeoDocument,
} = require('../src/services/seoMetadata');

test('each routed page has a unique title, description, and canonical URL', () => {
  const pages = Object.keys(PAGE_METADATA).map(getPageMetadata);
  assert.equal(new Set(pages.map(page => page.title)).size, pages.length);
  assert.equal(new Set(pages.map(page => page.description)).size, pages.length);
  assert.equal(new Set(pages.map(page => page.canonicalUrl)).size, pages.length);
  assert.ok(pages.every(page => page.canonicalUrl.startsWith('https://ratunokos.site/')));
});

test('indexable sitemap contains only the public home page', () => {
  const sitemap = generateSitemapXml();
  assert.match(sitemap, /<loc>https:\/\/ratunokos\.site\/<\/loc>/);
  assert.doesNotMatch(sitemap, /\/(login|register|daftar|admin|api|profil|withdrawal|riwayat)(?:\/|<)/);
});

test('robots blocks private routes and advertises the canonical sitemap', () => {
  const robots = generateRobotsTxt();
  assert.match(robots, /Disallow: \/admin/);
  assert.match(robots, /Disallow: \/api/);
  assert.match(robots, /Disallow: \/profil/);
  assert.match(robots, /Sitemap: https:\/\/ratunokos\.site\/sitemap\.xml/);
});

test('SEO document exposes unique page metadata and schema.org data', () => {
  const html = renderSeoDocument('<head><!-- SEO_METADATA --></head>', '/login');
  assert.match(html, /<title>Masuk Akun \| Ratu Nokos<\/title>/);
  assert.match(html, /name="robots" content="noindex, nofollow"/);
  assert.match(html, /property="og:site_name" content="Ratu Nokos"/);
  assert.match(html, /name="twitter:card" content="summary_large_image"/);
  const jsonLd = html.match(/<script type="application\/ld\+json">(.+?)<\/script>/)[1];
  assert.equal(JSON.parse(jsonLd)['@context'], 'https://schema.org');
});
