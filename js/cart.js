/* Fresh Foods - cart state, drawer and badge. The cart lives in localStorage. */
(function () {
  'use strict';

  var KEY = 'ff_cart_v1';
  var DELIVERY_FEE = 25;
  var FREE_DELIVERY_FROM = 500;
  var VAT_RATE = 0.14; // Egyptian VAT, already included in the menu prices
  var listeners = [];

  function read() {
    try {
      var raw = JSON.parse(window.localStorage.getItem(KEY) || '[]');
      return Array.isArray(raw)
        ? raw.filter(function (line) {
            return line && typeof line.id === 'number' && line.quantity > 0;
          })
        : [];
    } catch (error) {
      return [];
    }
  }

  function write(lines) {
    window.localStorage.setItem(KEY, JSON.stringify(lines));
    renderBadge(lines);
    renderDrawer(lines);
    listeners.forEach(function (fn) {
      fn(lines);
    });
  }

  function add(item, quantity) {
    var lines = read();
    var existing = lines.find(function (line) {
      return line.id === item.id;
    });
    var qty = Math.max(1, Math.min(20, quantity || 1));
    if (existing) {
      existing.quantity = Math.min(20, existing.quantity + qty);
    } else {
      lines.push({ id: item.id, name: item.name, price: item.price, image: item.image, quantity: qty });
    }
    write(lines);
  }

  function setQuantity(id, quantity) {
    var lines = read();
    var line = lines.find(function (entry) {
      return entry.id === id;
    });
    if (!line) return;
    line.quantity = Math.max(0, Math.min(20, quantity));
    write(
      lines.filter(function (entry) {
        return entry.quantity > 0;
      })
    );
  }

  function remove(id) {
    write(
      read().filter(function (line) {
        return line.id !== id;
      })
    );
  }

  function clear() {
    write([]);
  }

  function count() {
    return read().reduce(function (total, line) {
      return total + line.quantity;
    }, 0);
  }

  function totals(fulfilment) {
    var lines = read();
    var subtotal = lines.reduce(function (sum, line) {
      return sum + line.price * line.quantity;
    }, 0);
    var delivery =
      fulfilment === 'pickup' ? 0 : subtotal >= FREE_DELIVERY_FROM || subtotal === 0 ? 0 : DELIVERY_FEE;
    // Menu prices already include VAT, so the VAT is reported, not added on top.
    var tax = Math.round((subtotal * 100 * VAT_RATE) / (1 + VAT_RATE)) / 100;
    return {
      subtotal: Math.round(subtotal * 100) / 100,
      delivery: delivery,
      tax: tax,
      total: Math.round((subtotal + delivery) * 100) / 100
    };
  }

  function money(value) {
    return window.FF ? window.FF.money(value) : 'EGP ' + Number(value).toFixed(2);
  }

  function renderBadge(lines) {
    var badge = document.querySelector('[data-cart-count]');
    if (!badge) return;
    var total = (lines || read()).reduce(function (sum, line) {
      return sum + line.quantity;
    }, 0);
    badge.textContent = String(total);
    badge.setAttribute('data-empty', total === 0 ? 'true' : 'false');
  }

  function lineTemplate(line) {
    var wrapper = document.createElement('div');
    wrapper.className = 'cart-line';

    var img = document.createElement('img');
    img.src = line.image;
    img.alt = line.name;
    img.loading = 'lazy';

    var info = document.createElement('div');
    var title = document.createElement('h4');
    title.textContent = line.name;
    var price = document.createElement('span');
    price.textContent = money(line.price) + ' each';
    var qty = document.createElement('div');
    qty.className = 'qty';

    var minus = document.createElement('button');
    minus.type = 'button';
    minus.setAttribute('aria-label', 'Decrease quantity of ' + line.name);
    minus.textContent = '\u2212';
    minus.addEventListener('click', function () {
      setQuantity(line.id, line.quantity - 1);
    });

    var value = document.createElement('span');
    value.textContent = String(line.quantity);

    var plus = document.createElement('button');
    plus.type = 'button';
    plus.setAttribute('aria-label', 'Increase quantity of ' + line.name);
    plus.textContent = '+';
    plus.addEventListener('click', function () {
      setQuantity(line.id, line.quantity + 1);
    });

    qty.appendChild(minus);
    qty.appendChild(value);
    qty.appendChild(plus);
    info.appendChild(title);
    info.appendChild(price);
    info.appendChild(qty);

    var linePrice = document.createElement('div');
    linePrice.className = 'cart-line-price';
    linePrice.textContent = money(line.price * line.quantity);

    wrapper.appendChild(img);
    wrapper.appendChild(info);
    wrapper.appendChild(linePrice);
    return wrapper;
  }

  function ensureDrawer() {
    var drawer = document.querySelector('[data-cart-drawer]');
    if (drawer) return drawer;

    drawer = document.createElement('aside');
    drawer.className = 'cart-drawer';
    drawer.setAttribute('data-cart-drawer', '');
    drawer.setAttribute('aria-label', 'Your order');
    drawer.innerHTML =
      '<div class="cart-head">' +
      '<h2>Your order</h2>' +
      '<button class="cart-close" type="button" data-cart-close aria-label="Close cart"><i class="fa-solid fa-xmark"></i></button>' +
      '</div>' +
      '<div class="cart-body" data-cart-body></div>' +
      '<div class="cart-foot" data-cart-foot></div>';

    var overlay = document.createElement('div');
    overlay.className = 'cart-overlay';
    overlay.setAttribute('data-cart-overlay', '');
    document.body.appendChild(overlay);
    document.body.appendChild(drawer);

    overlay.addEventListener('click', close);
    drawer.querySelector('[data-cart-close]').addEventListener('click', close);
    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape') close();
    });
    return drawer;
  }

  function open() {
    ensureDrawer();
    renderDrawer(read());
    document.querySelector('[data-cart-drawer]').classList.add('is-open');
    document.querySelector('[data-cart-overlay]').classList.add('is-open');
    document.body.style.overflow = 'hidden';
  }

  function close() {
    var drawer = document.querySelector('[data-cart-drawer]');
    var overlay = document.querySelector('[data-cart-overlay]');
    if (drawer) drawer.classList.remove('is-open');
    if (overlay) overlay.classList.remove('is-open');
    document.body.style.overflow = '';
  }

  function renderDrawer(lines) {
    var drawer = document.querySelector('[data-cart-drawer]');
    if (!drawer) return;
    var body = drawer.querySelector('[data-cart-body]');
    var foot = drawer.querySelector('[data-cart-foot]');
    body.innerHTML = '';
    foot.innerHTML = '';

    if (!lines.length) {
      var empty = document.createElement('div');
      empty.className = 'cart-empty';
      empty.innerHTML =
        '<i class="fa-solid fa-bag-shopping"></i><p>Your cart is empty.</p><p>Browse the menu and add something tasty.</p>';
      body.appendChild(empty);
      var browse = document.createElement('a');
      browse.className = 'btn btn-primary btn-block';
      browse.href = 'menu.html';
      browse.textContent = 'Browse the menu';
      foot.appendChild(browse);
      return;
    }

    lines.forEach(function (line) {
      body.appendChild(lineTemplate(line));
    });

    var totals = window.FFCart.totals('delivery');
    var row = document.createElement('div');
    row.className = 'cart-row';
    row.innerHTML = '<span>Subtotal</span><span>' + money(totals.subtotal) + '</span>';
    var note = document.createElement('p');
    note.className = 'form-note';
    note.textContent = 'Delivery is EGP 25, free from EGP 500. All prices include 14% VAT.';
    var checkout = document.createElement('a');
    checkout.className = 'btn btn-primary btn-block';
    checkout.href = 'checkout.html';
    checkout.textContent = 'Go to checkout';
    foot.appendChild(row);
    foot.appendChild(note);
    foot.appendChild(checkout);
  }

  function bindAddButtons(root) {
    (root || document).querySelectorAll('[data-add-to-cart]').forEach(function (button) {
      if (button.dataset.bound === '1') return;
      button.dataset.bound = '1';
      button.addEventListener('click', function () {
        add(
          {
            id: Number(button.getAttribute('data-id')),
            name: button.getAttribute('data-name'),
            price: Number(button.getAttribute('data-price')),
            image: button.getAttribute('data-image')
          },
          1
        );
        window.FFToast(button.getAttribute('data-name') + ' added to your order');
      });
    });
  }

  document.addEventListener('DOMContentLoaded', function () {
    renderBadge(read());
    document.querySelectorAll('[data-cart-open]').forEach(function (opener) {
      opener.addEventListener('click', function (event) {
        event.preventDefault();
        open();
      });
    });
    bindAddButtons(document);
  });

  window.FFCart = {
    read: read,
    add: add,
    setQuantity: setQuantity,
    remove: remove,
    clear: clear,
    count: count,
    totals: totals,
    open: open,
    close: close,
    bindAddButtons: bindAddButtons,
    subscribe: function (fn) {
      listeners.push(fn);
    }
  };
})();
