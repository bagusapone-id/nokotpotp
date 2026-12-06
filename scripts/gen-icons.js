'use strict';
const sharp = require('sharp');
const fs    = require('fs');
const path  = require('path');

// Baca langsung dari logo.svg agar selalu sinkron
const svg = fs.readFileSync(path.join(__dirname, '../public/logo.svg'));

async function main() {
  await sharp(svg).resize(192, 192).png().toFile(path.join(__dirname, '../public/icon-192.png'));
  console.log('icon-192.png done');
  await sharp(svg).resize(512, 512).png().toFile(path.join(__dirname, '../public/icon-512.png'));
  console.log('icon-512.png done');
}

main().catch(e => { console.error(e.message); process.exit(1); });
