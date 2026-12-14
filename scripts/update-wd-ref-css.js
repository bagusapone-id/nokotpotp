'use strict';
const fs = require('fs');

const NEW_ROOT = `    :root{
      --bg:#070809;--s1:#0e1115;--s2:#151920;--s3:#1a1f28;
      --line:#1f252f;--line2:#283040;
      --g:#22c55e;--g-dim:rgba(34,197,94,.08);--g-bdr:rgba(34,197,94,.18);--g-text:#22c55e;
      --sky:#3b82f6;--sky-dim:rgba(59,130,246,.08);--sky-bdr:rgba(59,130,246,.18);
      --amber:#f59e0b;--amber-dim:rgba(245,158,11,.08);--amber-bdr:rgba(245,158,11,.18);
      --rose:#ef4444;--rose-dim:rgba(239,68,68,.08);--rose-bdr:rgba(239,68,68,.18);
      --purple:#8b5cf6;--purple-dim:rgba(139,92,246,.08);--purple-bdr:rgba(139,92,246,.18);
      --text:#f0f4f8;--text2:#566070;--text3:#2d3748;
      --mono:'Outfit',sans-serif;
    }`;

const BODY_OVERRIDE = `\n    body{background:#070809!important;color:#f0f4f8!important}`;

function updateFile(path) {
  let content = fs.readFileSync(path, 'utf8');
  // Replace :root block
  content = content.replace(/:root\s*\{[^}]+\}/, NEW_ROOT + BODY_OVERRIDE);
  // Also update body background/color if set directly
  content = content.replace(/body\{margin:0;background:#[0-9a-f]+;color:#[0-9a-f]+/,
    'body{margin:0;background:#070809;color:#f0f4f8');
  fs.writeFileSync(path, content, 'utf8');
  console.log('Updated:', path);
}

updateFile('public/withdrawal.html');
updateFile('public/referral.html');
console.log('Done');
