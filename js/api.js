/* Fresh Foods - tiny API client with a static fallback for GitHub Pages. */
(function () {
  'use strict';

  var script = document.currentScript;
  var base = '/';
  if (script && script.src) {
    base = new URL('../', script.src).pathname;
  }

  function apiUrl(path) {
    return base + String(path).replace(/^\/+/, '');
  }

  function request(path, options) {
    var config = Object.assign({ credentials: 'same-origin', headers: {} }, options || {});
    if (config.body && typeof config.body !== 'string') {
      config.headers['Content-Type'] = 'application/json';
      config.body = JSON.stringify(config.body);
    }
    return fetch(apiUrl(path), config).then(function (response) {
      return response
        .json()
        .catch(function () {
          return {};
        })
        .then(function (data) {
          if (!response.ok) {
            var error = new Error(data && data.error ? data.error : 'Something went wrong. Please try again.');
            error.status = response.status;
            throw error;
          }
          return data;
        });
    });
  }

  var cachedMenu = null;

  /** Returns { menu, live } - live=false means the static snapshot was used. */
  function getMenu() {
    if (cachedMenu) return Promise.resolve(cachedMenu);
    return request('api/menu')
      .then(function (data) {
        if (!data || !Array.isArray(data.categories) || !data.categories.length) {
          throw new Error('empty menu');
        }
        cachedMenu = { menu: data, live: true };
        return cachedMenu;
      })
      .catch(function () {
        return fetch(apiUrl('data/menu.json'), { cache: 'no-cache' })
          .then(function (response) {
            if (!response.ok) throw new Error('Menu is unavailable right now.');
            return response.json();
          })
          .then(function (data) {
            cachedMenu = { menu: data, live: false };
            return cachedMenu;
          });
      });
  }

  function flatten(menu) {
    var items = [];
    (menu.categories || []).forEach(function (category) {
      (category.items || []).forEach(function (item) {
        items.push(Object.assign({ category: category.name, categorySlug: category.slug }, item));
      });
    });
    return items;
  }

  function money(value) {
    return '$' + Number(value || 0).toFixed(2);
  }

  window.FF = {
    base: base,
    apiUrl: apiUrl,
    request: request,
    getMenu: getMenu,
    flatten: flatten,
    money: money
  };
})();
