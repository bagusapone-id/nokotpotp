'use strict';
/**
 * Fix warna pink → hijau di JS files dengan cara aman
 * Hanya replace hex color dan rgba — tidak menyentuh quotes
 */
const fs = require('fs');

const COLOR_MAP = [
  ['#f472b6', '#3fb950'],
  ['#ec4899', '#3fb950'],
  ['#db2777', '#2da44e'],
  ['#be185d', '#1a7e3f'],
  ['rgba(219,39,119,.1)', 'rgba(63,185,80,.1)'],
  ['rgba(219,39,119,.2)', 'rgba(63,185,80,.2)'],
  ['rgba(244,114,182', 'rgba(63,185,80'],
  ['rgba(236,72,153', 'rgba(63,185,80'],
];

const FILES = [
  'public/js/user-panel.js',
  'public/js/admin-panel.js',
];

FILES.forEach(f => {
  if (!fs.existsSync(f)) return;
  let content = fs.readFileSync(f, 'utf8');
  let changed = 0;
  COLOR_MAP.forEach(([from, to]) => {
    const before = content;
    content = content.split(from).join(to);
    if (content !== before) changed++;
  });
  fs.writeFileSync(f, content, 'utf8');
  console.log(f, '- replacements:', changed);
  
  // Verify syntax
  try {
    require('vm').Script(content);
    console.log('  syntax OK');
  } catch(e) {
    console.error('  SYNTAX ERROR:', e.message.slice(0,80));
  }
});
