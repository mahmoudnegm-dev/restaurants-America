/* Fresh Foods - home page: featured dishes loaded from the API. */
(function () {
  'use strict';

  document.addEventListener('DOMContentLoaded', function () {
    var grid = document.querySelector('[data-featured-grid]');
    if (!grid) return;

    window.FF.getMenu()
      .then(function (result) {
        var items = window.FF.flatten(result.menu);
        var countNode = document.querySelector('[data-menu-count]');
        if (countNode) countNode.textContent = String(items.length);
        var featured = items.filter(function (item) {
          return item.is_featured && item.is_available;
        });
        if (featured.length < 6) {
          items.forEach(function (item) {
            if (featured.length < 6 && featured.indexOf(item) === -1 && item.is_available) featured.push(item);
          });
        }
        grid.innerHTML = '';
        featured.slice(0, 6).forEach(function (item) {
          grid.appendChild(window.FFDishCard(item));
        });
        window.FFCart.bindAddButtons(grid);
      })
      .catch(function () {
        grid.innerHTML = '<p class="empty-state">The menu is unavailable right now. Please try again in a moment.</p>';
      });
  });
})();
