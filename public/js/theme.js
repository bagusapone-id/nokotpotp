'use strict';
// ── Theme Manager — load di <head> sebelum CSS ──

// Global fallback: kalau ada script error (mis. Firebase SDK gagal load),
// tunggu sebentar lalu tampilkan load-error-modal
window.addEventListener('error', function(e) {
  if (e.target && e.target.tagName === 'SCRIPT') {
    setTimeout(function() {
      var modal = document.getElementById('load-error-modal');
      var splash = document.querySelector('[data-page-loader]');
      if (modal) modal.style.display = 'flex';
      if (splash) splash.hidden = true;
    }, 500);
  }
}, true);

var ThemeManager = (function() {
  var LIGHT = {
    '--bg': '#fafafa', '--s1': '#ffffff', '--s2': '#f3f4f6', '--s3': '#e9eaec',
    '--line': '#e2e3e5', '--line2': '#c8cacd',
    '--g': '#ec4899', '--g-dim': 'rgba(236,72,153,.08)', '--g-bdr': 'rgba(236,72,153,.3)', '--g-text': '#db2777',
    '--sky': '#2563eb', '--sky-dim': 'rgba(37,99,235,.08)', '--sky-bdr': 'rgba(37,99,235,.25)',
    '--amber': '#b45309', '--amber-dim': 'rgba(180,83,9,.08)', '--amber-bdr': 'rgba(180,83,9,.25)',
    '--rose': '#dc2626', '--rose-dim': 'rgba(220,38,38,.08)', '--rose-bdr': 'rgba(220,38,38,.22)',
    '--text': '#111827', '--text2': '#4b5563', '--text3': '#9ca3af',
    '--purple': '#7c3aed', '--purple-dim': 'rgba(124,58,237,.08)', '--purple-bdr': 'rgba(124,58,237,.25)',
  };

  var DARK = {
    '--bg': '#06090f', '--s1': '#0d1117', '--s2': '#161b22', '--s3': '#21262d',
    '--line': '#30363d', '--line2': '#484f58',
    '--g': '#ec4899', '--g-dim': 'rgba(236,72,153,.12)', '--g-bdr': 'rgba(236,72,153,.28)', '--g-text': '#ec4899',
    '--sky': '#58a6ff', '--sky-dim': 'rgba(88,166,255,.1)', '--sky-bdr': 'rgba(88,166,255,.25)',
    '--amber': '#d29922', '--amber-dim': 'rgba(210,153,34,.1)', '--amber-bdr': 'rgba(210,153,34,.28)',
    '--rose': '#f85149', '--rose-dim': 'rgba(248,81,73,.1)', '--rose-bdr': 'rgba(248,81,73,.25)',
    '--text': '#e6edf3', '--text2': '#848d97', '--text3': '#484f58',
    '--purple': '#a371f7', '--purple-dim': 'rgba(163,113,247,.12)', '--purple-bdr': 'rgba(163,113,247,.28)',
  };

  function applyTheme(isDarkMode) {
    var vars = isDarkMode ? DARK : LIGHT;
    var root = document.documentElement;
    for (var k in vars) {
      root.style.setProperty(k, vars[k]);
    }
    // Set body hanya jika sudah ada
    if (document.body) {
      document.body.style.background = vars['--bg'];
      document.body.style.color = vars['--text'];
    }
    root.setAttribute('data-theme', isDarkMode ? 'dark' : 'light');
  }

  function isDark() {
    return localStorage.getItem('theme') === 'dark';
  }

  function updateToggleUI(isDarkMode) {
    document.querySelectorAll('[data-theme-toggle]').forEach(function(btn) {
      btn.setAttribute('aria-pressed', isDarkMode ? 'true' : 'false');
      btn.style.background = isDarkMode ? '#db2777' : '#c8cacd';
    });
    var knob = document.getElementById('theme-toggle-knob');
    if (knob) knob.style.transform = isDarkMode ? 'translateX(20px)' : 'translateX(0)';
    var label = document.querySelector('[data-theme-label]');
    if (label) label.textContent = isDarkMode ? 'Mode Gelap' : 'Mode Terang';
  }

  function toggle() {
    var next = !isDark();
    localStorage.setItem('theme', next ? 'dark' : 'light');
    applyTheme(next);
    updateToggleUI(next);
  }

  // Apply CSS variables segera (body belum ada, skip body style)
  applyTheme(isDark());

  // Set body background + init toggle UI setelah DOM ready
  document.addEventListener('DOMContentLoaded', function() {
    var dark = isDark();
    var vars = dark ? DARK : LIGHT;
    if (document.body) {
      document.body.style.background = vars['--bg'];
      document.body.style.color = vars['--text'];
    }
    updateToggleUI(dark);
  });

  return { toggle: toggle, isDark: isDark, applyTheme: applyTheme };
})();
