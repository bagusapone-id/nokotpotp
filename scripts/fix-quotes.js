'use strict';
const fs = require('fs');

const files = [
  'public/js/theme.js',
  'public/js/user-panel.js',
  'public/js/withdrawal.js',
  'public/js/referral.js',
  'public/js/page-loading.js',
  'public/js/page-leaving.js',
  'public/js/admin-panel.js',
];

files.forEach(f => {
  let c = fs.readFileSync(f, 'utf8');
  const original = c;

  // Fix 'use strict'
  c = c.replace(/^-use strict-;/m, "'use strict';");

  // Fix event listener string args: addEventListener(-error-, → addEventListener('error',
  c = c.replace(/addEventListener\(-([a-zA-Z]+)-,/g, "addEventListener('$1',");

  // Fix getElementById, querySelector etc
  c = c.replace(/getElementById\(-([^-)]+)-\)/g, "getElementById('$1')");
  c = c.replace(/querySelector\('([^']+)'\)/g, "querySelector('$1')"); // keep valid
  c = c.replace(/querySelectorAll\(-([^-)]+)-\)/g, "querySelectorAll('$1')");
  c = c.replace(/setAttribute\(-([^-)]+)-,/g, "setAttribute('$1',");
  c = c.replace(/getAttribute\(-([^-)]+)-\)/g, "getAttribute('$1')");
  c = c.replace(/removeAttribute\(-([^-)]+)-\)/g, "removeAttribute('$1')");

  // Fix classList operations: .classList.add(-hidden-) → .classList.add('hidden')
  c = c.replace(/\.classList\.(add|remove|toggle|contains|replace)\(-([^-)]+)-\)/g, ".classList.$1('$2')");

  // Fix style.display = -none- → style.display = 'none'
  c = c.replace(/\.style\.display = -([a-zA-Z]+)-/g, ".style.display = '$1'");
  c = c.replace(/\.style\.(display|visibility|background|color|width|height|opacity) = -([^-;\n]+)-/g, ".style.$1 = '$2'");

  // Fix string literals in assignments: = -value- ;
  c = c.replace(/ = -([a-zA-Z0-9_-]+)- ;/g, " = '$1' ;");
  c = c.replace(/ = -([a-zA-Z0-9_-]+)-;/g, " = '$1';");

  // Fix data- attributes lookup: dataset, localStorage keys
  c = c.replace(/localStorage\.getItem\(-([^-)]+)-\)/g, "localStorage.getItem('$1')");
  c = c.replace(/localStorage\.setItem\(-([^-)]+)-,/g, "localStorage.setItem('$1',");
  c = c.replace(/localStorage\.removeItem\(-([^-)]+)-\)/g, "localStorage.removeItem('$1')");
  c = c.replace(/sessionStorage\.getItem\(-([^-)]+)-\)/g, "sessionStorage.getItem('$1')");
  c = c.replace(/sessionStorage\.setItem\(-([^-)]+)-,/g, "sessionStorage.setItem('$1',");

  // Fix window.addEventListener(-type-, → window.addEventListener('type',
  c = c.replace(/window\.addEventListener\(-([a-zA-Z]+)-,/g, "window.addEventListener('$1',");
  c = c.replace(/document\.addEventListener\(-([a-zA-Z]+)-,/g, "document.addEventListener('$1',");

  // Fix string return values: return -value-
  c = c.replace(/return -([a-zA-Z]+)-;/g, "return '$1';");

  // Fix object property string values: key: -value-
  c = c.replace(/: -([a-zA-Z0-9]+)-,/g, ": '$1',");
  c = c.replace(/: -([a-zA-Z0-9]+)-\n/g, ": '$1'\n");

  if (c !== original) {
    fs.writeFileSync(f, c, 'utf8');
    console.log('Fixed:', f);
  } else {
    console.log('No changes:', f);
  }
});

console.log('\nChecking syntax...');
const { execSync } = require('child_process');
files.forEach(f => {
  try {
    execSync('node --check ' + f, { stdio: 'pipe' });
    console.log('  OK:', f);
  } catch(e) {
    console.error('  ERROR:', f, e.stderr.toString().split('\n')[0]);
  }
});
