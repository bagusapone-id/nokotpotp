'use strict';
// Page-leave fade — semua link internal trigger fade-out 150ms sebelum navigasi
(function() {
  var style = document.createElement('style');
  style.textContent = 'body.page-leaving{opacity:0!important;transition:opacity .15s ease!important}';
  document.head.appendChild(style);

  document.addEventListener('click', function(e) {
    var a = e.target.closest('a[href]');
    if (!a) return;
    var href = a.getAttribute('href');
    if (!href || href.startsWith('#') || href.startsWith('javascript') || a.target === '_blank') return;
    if (href.startsWith('/') || href.startsWith('.')) {
      e.preventDefault();
      document.body.classList.add('page-leaving');
      setTimeout(function() { window.location.href = href; }, 150);
    }
  });
})();
