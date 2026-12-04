'use strict';
const sharp = require('sharp');
const path = require('path');

const svg = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128">
  <path d="M34 37 L34 91" fill="none" stroke="#f472b6" stroke-linecap="square" stroke-linejoin="miter" stroke-width="12"/>
  <path d="M34 37 Q72 37 72 55 Q72 73 34 73" fill="none" stroke="#f472b6" stroke-linecap="square" stroke-linejoin="miter" stroke-width="12"/>
  <path d="M46 73 L91 91" fill="none" stroke="#f472b6" stroke-linecap="square" stroke-linejoin="miter" stroke-width="12"/>
</svg>`);

async function main() {
  await sharp(svg).resize(192, 192).png().toFile(path.join(__dirname, '../public/icon-192.png'));
  console.log('icon-192.png done');
  await sharp(svg).resize(512, 512).png().toFile(path.join(__dirname, '../public/icon-512.png'));
  console.log('icon-512.png done');
}

main().catch(e => { console.error(e.message); process.exit(1); });
