'use strict';
const sharp = require('sharp');
const fs = require('fs');
const path = require('path');

const svg = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128">
  <path d="M34 37 L34 91" fill="none" stroke="#3fb950" stroke-linecap="square" stroke-linejoin="miter" stroke-width="12"/>
  <path d="M34 37 L91 91" fill="none" stroke="#3fb950" stroke-linecap="square" stroke-linejoin="miter" stroke-width="12"/>
  <path d="M91 37 L91 91" fill="none" stroke="#3fb950" stroke-linecap="square" stroke-linejoin="miter" stroke-width="12"/>
</svg>`);

async function main() {
  // Generate 16x16 dan 32x32 PNG
  const p16 = await sharp(svg).resize(16,16).png().toBuffer();
  const p32 = await sharp(svg).resize(32,32).png().toBuffer();
  const p48 = await sharp(svg).resize(48,48).png().toBuffer();

  // ICO format = concatenasi PNG dalam format ICO
  // Simple ICO: hanya 1 image (32x32) — browser akan scale
  // Gunakan p32 langsung sebagai favicon.ico (modern browser terima PNG-in-ICO)
  const ico = buildIco([p16, p32, p48]);
  fs.writeFileSync(path.join(__dirname, '..', 'public', 'favicon.ico'), ico);
  console.log('favicon.ico done (' + ico.length + ' bytes)');

  // Juga update apple-touch-icon
  await sharp(svg).resize(180, 180).png().toFile(
    path.join(__dirname, '..', 'public', 'apple-touch-icon.png')
  );
  console.log('apple-touch-icon.png done');
}

function buildIco(pngBuffers) {
  // ICO header
  const count = pngBuffers.length;
  const headerSize = 6 + count * 16;
  let offset = headerSize;

  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // type = 1 (ICO)
  header.writeUInt16LE(count, 4);

  const dirEntries = [];
  for (const png of pngBuffers) {
    // Parse PNG untuk width/height
    const w = png.readUInt32BE(16);
    const h = png.readUInt32BE(20);
    const entry = Buffer.alloc(16);
    entry.writeUInt8(w >= 256 ? 0 : w, 0);
    entry.writeUInt8(h >= 256 ? 0 : h, 1);
    entry.writeUInt8(0, 2); // color count
    entry.writeUInt8(0, 3); // reserved
    entry.writeUInt16LE(1, 4); // color planes
    entry.writeUInt16LE(32, 6); // bits per pixel
    entry.writeUInt32LE(png.length, 8);
    entry.writeUInt32LE(offset, 12);
    offset += png.length;
    dirEntries.push(entry);
  }

  return Buffer.concat([header, ...dirEntries, ...pngBuffers]);
}

main().catch(e => { console.error(e.message); process.exit(1); });
