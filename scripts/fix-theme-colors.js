'use strict';
const fs = require('fs');
let c = fs.readFileSync('public/js/theme.js', 'utf8');

// Replace DARK object values
const DARK_NEW = `    '--bg': '#0f1117', '--s1': '#1a1d27', '--s2': '#22263a', '--s3': '#2a2f42',
    '--line': '#2e3347', '--line2': '#3d4460',
    '--g': '#4ade80', '--g-dim': 'rgba(74,222,128,.1)', '--g-bdr': 'rgba(74,222,128,.2)', '--g-text': '#4ade80',
    '--sky': '#60a5fa', '--sky-dim': 'rgba(96,165,250,.1)', '--sky-bdr': 'rgba(96,165,250,.2)',
    '--amber': '#fbbf24', '--amber-dim': 'rgba(251,191,36,.1)', '--amber-bdr': 'rgba(251,191,36,.2)',
    '--rose': '#f87171', '--rose-dim': 'rgba(248,113,113,.1)', '--rose-bdr': 'rgba(248,113,113,.2)',
    '--text': '#e2e8f0', '--text2': '#94a3b8', '--text3': '#64748b',
    '--purple': '#a78bfa', '--purple-dim': 'rgba(167,139,250,.1)', '--purple-bdr': 'rgba(167,139,250,.2)',`;

// Replace the dark vars block (between DARK = { and first });)
c = c.replace(
  /'--bg': '#[0-9a-f]+',[\s\S]*?'--purple-bdr': '[^']+',/,
  DARK_NEW
);

// Also fix toggle button color in updateToggleUI
c = c.replace(/isDarkMode \? '#[0-9a-zA-Z]+' : /g, "isDarkMode ? '#4ade80' : ");

fs.writeFileSync('public/js/theme.js', c, 'utf8');
console.log('theme.js DARK colors updated');

// Verify syntax
const { execSync } = require('child_process');
try {
  execSync('node --check public/js/theme.js', { stdio: 'pipe' });
  console.log('Syntax OK');
} catch(e) {
  console.error('Syntax error:', e.stderr.toString().slice(0,100));
}
