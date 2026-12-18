/* Fresh Foods - gallery lightbox. */
(function () {
  'use strict';

  document.addEventListener('DOMContentLoaded', function () {
    var items = Array.prototype.slice.call(document.querySelectorAll('[data-gallery-item]'));
    var lightbox = document.querySelector('[data-lightbox]');
    if (!items.length || !lightbox) return;

    var image = lightbox.querySelector('img');
    var index = 0;

    function show(next) {
      index = (next + items.length) % items.length;
      var source = items[index].querySelector('img');
      image.src = source.src;
      image.alt = source.alt;
      lightbox.classList.add('is-open');
      document.body.style.overflow = 'hidden';
    }

    function close() {
      lightbox.classList.remove('is-open');
      document.body.style.overflow = '';
    }

    items.forEach(function (item, position) {
      item.addEventListener('click', function () {
        show(position);
      });
    });

    lightbox.querySelector('[data-lightbox-close]').addEventListener('click', close);
    lightbox.querySelector('[data-lightbox-prev]').addEventListener('click', function () {
      show(index - 1);
    });
    lightbox.querySelector('[data-lightbox-next]').addEventListener('click', function () {
      show(index + 1);
    });
    lightbox.addEventListener('click', function (event) {
      if (event.target === lightbox) close();
    });
    document.addEventListener('keydown', function (event) {
      if (!lightbox.classList.contains('is-open')) return;
      if (event.key === 'Escape') close();
      if (event.key === 'ArrowRight') show(index + 1);
      if (event.key === 'ArrowLeft') show(index - 1);
    });
  });
})();
