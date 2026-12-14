'use strict';
const fs = require('fs');
let svg = fs.readFileSync('public/og-image.svg', 'utf8');

// Warna pink → hijau
svg = svg.replace(/#f472b6/g, '#3fb950');
svg = svg.replace(/#ec4899/g, '#3fb950');
svg = svg.replace(/#db2777/g, '#2da44e');
svg = svg.replace(/rgba\(244,114,182/g, 'rgba(63,185,80');
svg = svg.replace(/rgba\(236,72,153/g, 'rgba(63,185,80');
svg = svg.replace(/rgba\(219,39,119/g, 'rgba(45,164,78');

// Brand
svg = svg.replace(/Ratu Nokos/g, 'Nokos OTP');
svg = svg.replace(/ratunokos\.site/g, 'notp.ratunokos.site');

// Logo R paths → N paths (simple replace path data)
svg = svg.replace(
  /<!-- Stem kiri -->/,
  '<!-- N kiri -->'
);
// Ganti path R bowl dengan stem kanan N
svg = svg.replace(
  /<!-- Bowl atas \(R\) -->/,
  '<!-- N diagonal -->'
);
svg = svg.replace(
  /d="M34 37 L34 37 Q72 37 72 55 Q72 73 34 73"/,
  'd="M34 37 L91 91"'
);
svg = svg.replace(
  /<!-- Leg kanan bawah -->/,
  '<!-- N kanan -->'
);
svg = svg.replace(
  /d="M46 73 L91 91"/,
  'd="M91 37 L91 91"'
);

// Logo title
svg = svg.replace(/<title[^>]*>Ratu Nokos<\/title>/, '<title>Nokos OTP</title>');
svg = svg.replace(/Monogram R Ratu Nokos/, 'Monogram N Nokos OTP');

fs.writeFileSync('public/og-image.svg', svg, 'utf8');

const remaining = (svg.match(/#f472b6|#ec4899|#db2777|Ratu Nokos/g) || []);
console.log('Remaining pink/brand:', remaining.length === 0 ? 'NONE ✅' : remaining);
console.log('Done');
