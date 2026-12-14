'use strict';
const fs = require('fs');

// Color system baru — proper dark theme dengan kontras baik
const NEW_ROOT = `    :root{
      --bg:#0f1117;
      --s1:#1a1d27;
      --s2:#22263a;
      --s3:#2a2f42;
      --line:#2e3347;
      --line2:#3d4460;
      --g:#4ade80;
      --g-dim:rgba(74,222,128,.1);
      --g-bdr:rgba(74,222,128,.2);
      --g-text:#4ade80;
      --sky:#60a5fa;
      --sky-dim:rgba(96,165,250,.1);
      --sky-bdr:rgba(96,165,250,.2);
      --amber:#fbbf24;
      --amber-dim:rgba(251,191,36,.1);
      --amber-bdr:rgba(251,191,36,.2);
      --rose:#f87171;
      --rose-dim:rgba(248,113,113,.1);
      --rose-bdr:rgba(248,113,113,.2);
      --purple:#a78bfa;
      --purple-dim:rgba(167,139,250,.1);
      --purple-bdr:rgba(167,139,250,.2);
      --text:#e2e8f0;
      --text2:#94a3b8;
      --text3:#64748b;
      --ok:var(--g-text);
      --ok-dim:var(--g-dim);
      --ok-bdr:var(--g-bdr);
      --err:var(--rose);
      --mono:'Outfit',sans-serif;
    }`;

const files = [
  'public/index.html',
  'public/withdrawal.html',
  'public/referral.html',
];

files.forEach(path => {
  let c = fs.readFileSync(path, 'utf8');

  // Replace :root block
  c = c.replace(/:root\s*\{[^}]*\}/s, NEW_ROOT);

  // Fix body background & color
  c = c.replace(
    /body\{([^}]*?)background:[^;]+;([^}]*?)color:[^;]+;/,
    'body{$1background:#0f1117;$2color:#e2e8f0;'
  );
  // Also handle body!important overrides
  c = c.replace(/background:#070809!important/g, 'background:#0f1117!important');
  c = c.replace(/color:#f0f4f8!important/g, 'color:#e2e8f0!important');

  // Fix btn-primary text color (hijau baru lebih terang, perlu dark text)
  c = c.replace(/\.btn-primary\{background:var\(--g-text\);color:#[0-9a-f]+/g,
    '.btn-primary{background:var(--g-text);color:#052e16');

  fs.writeFileSync(path, c, 'utf8');
  console.log('Fixed:', path);
});

console.log('\nColor system baru:');
console.log('  --bg:    #0f1117 (dark navy, bukan pure black)');
console.log('  --s1:    #1a1d27 (card surface, visible separation)');
console.log('  --s2:    #22263a (input/inset)');
console.log('  --line:  #2e3347 (border visible)');
console.log('  --text:  #e2e8f0 (off-white, tidak pure white)');
console.log('  --text2: #94a3b8 (secondary, readable)');
console.log('  --text3: #64748b (muted, masih ada)');
console.log('  --g-text:#4ade80 (hijau natural, bukan neon)');
