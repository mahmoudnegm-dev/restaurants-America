/* Fresh Foods - menu page: category tabs, live search and add-to-cart. */
(function () {
  'use strict';

  document.addEventListener('DOMContentLoaded', function () {
    var tabsRoot = document.querySelector('[data-category-tabs]');
    var listRoot = document.querySelector('[data-menu-list]');
    var searchInput = document.querySelector('[data-menu-search]');
    var countNode = document.querySelector('[data-menu-count]');
    if (!listRoot) return;

    var state = { menu: null, category: 'all', term: '' };

    function render() {
      if (!state.menu) return;
      listRoot.innerHTML = '';
      var shown = 0;

      state.menu.categories.forEach(function (category) {
        if (state.category !== 'all' && state.category !== category.slug) return;

        var items = (category.items || []).filter(function (item) {
          if (!state.term) return true;
          var haystack = (item.name + ' ' + item.description + ' ' + (item.badge || '')).toLowerCase();
          return haystack.indexOf(state.term) !== -1;
        });
        if (!items.length) return;
        shown += items.length;

        var block = document.createElement('section');
        block.className = 'category-block';
        block.id = 'category-' + category.slug;

        var heading = document.createElement('h2');
        heading.textContent = category.name;
        var blurb = document.createElement('p');
        blurb.textContent = items.length + (items.length === 1 ? ' dish' : ' dishes');
        block.appendChild(heading);
        block.appendChild(blurb);

        var grid = document.createElement('div');
        grid.className = 'dish-grid';
        items.forEach(function (item) {
          grid.appendChild(window.FFDishCard(item));
        });
        block.appendChild(grid);
        listRoot.appendChild(block);
        window.FFCart.bindAddButtons(grid);
      });

      if (!shown) {
        listRoot.innerHTML =
          '<div class="empty-state"><i class="fa-solid fa-utensils"></i><p>Nothing matched that search. Try another dish.</p></div>';
      }
      if (countNode) {
        countNode.textContent = shown ? shown + ' dishes on the menu' : '';
      }
    }

    function renderTabs() {
      if (!tabsRoot) return;
      tabsRoot.innerHTML = '';
      var all = document.createElement('button');
      all.type = 'button';
      all.textContent = 'All';
      all.className = state.category === 'all' ? 'is-active' : '';
      all.addEventListener('click', function () {
        state.category = 'all';
        renderTabs();
        render();
      });
      tabsRoot.appendChild(all);

      state.menu.categories.forEach(function (category) {
        var button = document.createElement('button');
        button.type = 'button';
        button.textContent = category.name;
        button.className = state.category === category.slug ? 'is-active' : '';
        button.addEventListener('click', function () {
          state.category = category.slug;
          renderTabs();
          render();
        });
        tabsRoot.appendChild(button);
      });
    }

    if (searchInput) {
      var timer = null;
      searchInput.addEventListener('input', function () {
        window.clearTimeout(timer);
        timer = window.setTimeout(function () {
          state.term = searchInput.value.trim().toLowerCase();
          render();
        }, 120);
      });
    }

    window.FF.getMenu()
      .then(function (result) {
        state.menu = result.menu;
        renderTabs();
        render();
        if (!result.live) {
          var note = document.querySelector('[data-static-note]');
          if (note) note.hidden = false;
        }
      })
      .catch(function () {
        listRoot.innerHTML =
          '<div class="empty-state"><i class="fa-solid fa-utensils"></i><p>The menu could not be loaded. Please refresh the page.</p></div>';
      });
  });
})();
