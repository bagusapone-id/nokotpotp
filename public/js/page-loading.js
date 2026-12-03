'use strict';

(() => {
  const loader = document.querySelector('[data-page-loader]');
  if (!loader) return;

  window.showPageLoader = () => {
    loader.hidden = false;
  };

  window.hidePageLoader = () => {
    loader.hidden = true;
  };

  document.addEventListener('click', event => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey ||
        event.ctrlKey || event.shiftKey || event.altKey) return;

    const target = event.target;
    const link = target instanceof Element ? target.closest('a[href]') : null;
    if (!link || link.hasAttribute('download') ||
        (link.target && link.target !== '_self')) return;

    const destination = new URL(link.href, window.location.href);
    if (destination.origin !== window.location.origin) return;
    if (destination.pathname === window.location.pathname &&
        destination.search === window.location.search && destination.hash) return;

    window.showPageLoader();
  });

  window.addEventListener('pageshow', event => {
    if (event.persisted) window.hidePageLoader();
  });
})();
