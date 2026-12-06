'use strict';
const puppeteer = require('puppeteer-core');
const path = require('path');
const fs = require('fs');

// Cari Chrome/Edge yang terinstall
const CHROME_PATHS = [
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  process.env.CHROME_PATH,
].filter(Boolean);

async function main() {
  const executablePath = CHROME_PATHS.find(p => fs.existsSync(p));
  if (!executablePath) {
    console.error('Chrome/Edge tidak ditemukan. Set CHROME_PATH env.');
    process.exit(1);
  }
  console.log('Using:', executablePath);

  const browser = await puppeteer.launch({ executablePath, headless: true });
  const page = await browser.newPage();
  await page.setViewport({ width: 1200, height: 630, deviceScaleFactor: 1 });

  const htmlPath = 'file:///' + path.join(__dirname, '..', 'public', 'og-image.html').replace(/\\/g, '/');
  await page.goto(htmlPath, { waitUntil: 'networkidle0' });

  const outPath = path.join(__dirname, '..', 'public', 'og-image.png');
  await page.screenshot({ path: outPath, type: 'png', clip: { x:0, y:0, width:1200, height:630 } });
  await browser.close();

  console.log('og-image.png saved:', outPath);
}

main().catch(e => { console.error(e.message); process.exit(1); });
