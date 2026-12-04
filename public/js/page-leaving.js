'use strict';
// Page-leave fade — body fade out saat navigasi pergi
(function() {
  var style = document.createElement('style');
  style.textContent = 'body{transition:opacity .15s ease}body.page-leaving{opacity:0}';
  document.head.appendChild(style);

  // Gunakan pagehide/beforeunload untuk trigger fade — tidak intercept klik sama sekali
  window.addEventListener('pagehide', function() {
    document.body.classList.add('page-leaving');
  });

  // Reset saat back/forward dari bfcache
  window.addEventListener('pageshow', function(e) {
    if (e.persisted) {
      document.body.classList.remove('page-leaving');
      document.body.style.opacity = '';
    }
  });
})();
