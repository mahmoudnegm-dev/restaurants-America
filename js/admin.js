/* Fresh Foods - admin dashboard logic (vanilla JS, no framework). */
(function () {
  'use strict';

  var state = {
    categories: [],
    items: [],
    itemsById: {},
    orders: [],
    reservations: [],
    messages: [],
    editingId: null,
    menuFilter: 'all',
    orderFilter: 'all',
    reservationFilter: 'all'
  };

  var PANEL_META = {
    overview: { title: 'Overview', subtitle: 'Today at a glance.' },
    menu: { title: 'Menu items', subtitle: 'Add, edit and hide dishes.' },
    orders: { title: 'Orders', subtitle: 'Every order placed through the website.' },
    reservations: { title: 'Reservations', subtitle: 'Table requests from the website.' },
    messages: { title: 'Messages', subtitle: 'Contact form submissions.' }
  };

  var ORDER_STATUSES = ['pending', 'confirmed', 'preparing', 'ready', 'completed', 'cancelled'];
  var RESERVATION_STATUSES = ['pending', 'confirmed', 'seated', 'completed', 'cancelled'];

  function $(selector, root) {
    return (root || document).querySelector(selector);
  }

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  function money(value) {
    return window.FF.money(value);
  }

  function formatDate(value) {
    if (!value) return '-';
    var iso = String(value).replace(' ', 'T');
    if (iso.charAt(iso.length - 1) !== 'Z') iso += 'Z';
    var date = new Date(iso);
    if (Number.isNaN(date.getTime())) return String(value);
    return date.toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit'
    });
  }

  function toast(message, type) {
    var stack = $('[data-toast-stack]');
    if (!stack) {
      stack = el('div', 'toast-stack');
      stack.setAttribute('data-toast-stack', '');
      document.body.appendChild(stack);
    }
    var node = el('div', 'toast' + (type === 'error' ? ' toast--error' : ''));
    var icon = el('i', type === 'error' ? 'fa-solid fa-circle-exclamation' : 'fa-solid fa-circle-check');
    node.appendChild(icon);
    node.appendChild(el('span', null, message));
    stack.appendChild(node);
    window.setTimeout(function () {
      node.style.opacity = '0';
      window.setTimeout(function () {
        node.remove();
      }, 220);
    }, 3000);
  }

  function api(path, options) {
    return window.FF.request(path, options).catch(function (error) {
      if (error && error.status === 401) {
        window.location.replace('index.html');
      }
      throw error;
    });
  }

  function statusTag(status) {
    var map = {
      pending: 'tag--amber',
      confirmed: 'tag--blue',
      preparing: 'tag--amber',
      ready: 'tag--green',
      seated: 'tag--blue',
      completed: 'tag--green',
      cancelled: 'tag--red'
    };
    return el('span', 'tag ' + (map[status] || ''), status);
  }

  function statusSelect(current, allowed, onChange) {
    var select = el('select', 'status-select');
    allowed.forEach(function (status) {
      var option = el('option', null, status);
      option.value = status;
      if (status === current) option.selected = true;
      select.appendChild(option);
    });
    select.addEventListener('change', function () {
      onChange(select.value, select);
    });
    return select;
  }

  /* ------------------------------------------------------------- panels */

  function setPanel(name) {
    if (!PANEL_META[name]) name = 'overview';
    document.querySelectorAll('[data-panel-link]').forEach(function (button) {
      button.classList.toggle('is-active', button.getAttribute('data-panel-link') === name);
    });
    document.querySelectorAll('[data-panel]').forEach(function (panel) {
      panel.classList.toggle('is-active', panel.getAttribute('data-panel') === name);
    });
    var meta = PANEL_META[name];
    $('[data-page-title]').textContent = meta.title;
    $('[data-page-subtitle]').textContent = meta.subtitle;
    if (window.location.hash !== '#' + name) {
      history.replaceState(null, '', '#' + name);
    }
    var sidebar = $('[data-sidebar]');
    if (sidebar) sidebar.classList.remove('is-open');

    if (name === 'menu') loadMenu();
    if (name === 'orders') loadOrders();
    if (name === 'reservations') loadReservations();
    if (name === 'messages') loadMessages();
    if (name === 'overview') loadOverview();
  }

  /* ----------------------------------------------------------- overview */

  function loadOverview() {
    api('api/admin/overview')
      .then(function (data) {
        var stats = data.stats;
        $('[data-stat="ordersToday"]').textContent = String(stats.ordersToday);
        $('[data-stat="revenueToday"]').textContent = money(stats.revenueToday);
        $('[data-stat="openOrders"]').textContent = String(stats.openOrders);
        $('[data-stat="reservationsToday"]').textContent = String(stats.reservationsToday);
        $('[data-stat-sub="ordersToday"]').textContent = stats.menuItems + ' dishes on the menu, ' + stats.soldOutItems + ' sold out';
        $('[data-stat-sub="reservationsToday"]').textContent =
          stats.guestsToday + ' guests today, ' + stats.upcomingReservations + ' upcoming';

        var ordersBody = $('[data-recent-orders]');
        ordersBody.innerHTML = '';
        if (!data.recentOrders.length) {
          ordersBody.appendChild(el('tr', null, '')).appendChild(el('td', 'empty', 'No orders yet.')).colSpan = 4;
        }
        data.recentOrders.forEach(function (order) {
          var row = el('tr');
          row.appendChild(el('td', 'cell-title', order.reference));
          var customer = el('td');
          customer.appendChild(el('div', 'cell-title', order.customer_name));
          customer.appendChild(el('div', 'cell-sub', order.fulfilment));
          row.appendChild(customer);
          row.appendChild(el('td', null, money(order.total)));
          var statusCell = el('td');
          statusCell.appendChild(statusTag(order.status));
          row.appendChild(statusCell);
          ordersBody.appendChild(row);
        });

        var reservationsBody = $('[data-recent-reservations]');
        reservationsBody.innerHTML = '';
        data.recentReservations.forEach(function (reservation) {
          var row = el('tr');
          row.appendChild(el('td', 'cell-title', reservation.reference));
          row.appendChild(el('td', null, reservation.name));
          row.appendChild(el('td', null, reservation.date + ' ' + reservation.time));
          var statusCell = el('td');
          statusCell.appendChild(statusTag(reservation.status));
          row.appendChild(statusCell);
          reservationsBody.appendChild(row);
        });
        if (!data.recentReservations.length) {
          var empty = el('tr');
          var cell = el('td', 'empty', 'No reservations yet.');
          cell.colSpan = 4;
          empty.appendChild(cell);
          reservationsBody.appendChild(empty);
        }

        setBadge('orders', stats.openOrders);
        setBadge('reservations', stats.upcomingReservations);
        setBadge('messages', stats.unreadMessages);
      })
      .catch(function (error) {
        toast(error.message || 'Could not load the overview.', 'error');
      });
  }

  function setBadge(name, count) {
    var node = $('[data-badge-' + name + ']');
    if (!node) return;
    node.textContent = String(count);
    node.hidden = !count;
  }

  /* --------------------------------------------------------------- menu */

  function loadCategories() {
    return api('api/admin/categories').then(function (data) {
      state.categories = data.categories;
      var filter = $('[data-menu-filter]');
      filter.innerHTML = '';
      var all = el('option', null, 'All categories');
      all.value = 'all';
      filter.appendChild(all);
      state.categories.forEach(function (category) {
        var option = el('option', null, category.name);
        option.value = String(category.id);
        filter.appendChild(option);
      });
      var select = $('#item-category');
      select.innerHTML = '';
      state.categories.forEach(function (category) {
        var option = el('option', null, category.name);
        option.value = String(category.id);
        select.appendChild(option);
      });
    });
  }

  function loadMenu() {
    var tasks = state.categories.length ? Promise.resolve() : loadCategories();
    tasks
      .then(function () {
        return api('api/admin/menu');
      })
      .then(function (data) {
        state.items = [];
        state.itemsById = {};
        data.categories.forEach(function (category) {
          category.items.forEach(function (item) {
            item.categoryName = category.name;
            state.items.push(item);
            state.itemsById[item.id] = item;
          });
        });
        renderMenu();
      })
      .catch(function (error) {
        toast(error.message || 'Could not load the menu.', 'error');
      });
  }

  function renderMenu() {
    var body = $('[data-menu-table]');
    body.innerHTML = '';
    var filter = state.menuFilter;
    var rows = state.items.filter(function (item) {
      return filter === 'all' || String(item.category_id) === filter;
    });

    var soldOut = state.items.filter(function (item) {
      return !item.is_available;
    }).length;
    $('[data-menu-summary]').textContent =
      state.items.length + ' dishes, ' + soldOut + ' currently sold out';

    if (!rows.length) {
      var emptyRow = el('tr');
      var cell = el('td', 'empty', 'No dishes in this category yet.');
      cell.colSpan = 5;
      emptyRow.appendChild(cell);
      body.appendChild(emptyRow);
      return;
    }

    rows.forEach(function (item) {
      var row = el('tr');

      var dishCell = el('td');
      var wrap = el('div');
      wrap.style.display = 'flex';
      wrap.style.alignItems = 'center';
      wrap.style.gap = '11px';
      var img = el('img', 'thumb');
      img.src = '../' + item.image.replace(/^\.?\//, '');
      img.alt = item.name;
      img.loading = 'lazy';
      img.addEventListener('error', function () {
        img.src = '../images/Food-Plate.png';
      });
      var info = el('div');
      info.appendChild(el('div', 'cell-title', item.name));
      info.appendChild(el('div', 'cell-sub', item.badge ? item.badge : 'No badge'));
      wrap.appendChild(img);
      wrap.appendChild(info);
      dishCell.appendChild(wrap);
      row.appendChild(dishCell);

      row.appendChild(el('td', null, item.categoryName));
      row.appendChild(el('td', null, money(item.price)));

      var availableCell = el('td');
      var label = el('label', 'switch');
      var checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.checked = Boolean(item.is_available);
      checkbox.setAttribute('aria-label', 'Available: ' + item.name);
      checkbox.addEventListener('change', function () {
        updateItem(item, { is_available: checkbox.checked }, function (ok) {
          if (!ok) checkbox.checked = !checkbox.checked;
        });
      });
      label.appendChild(checkbox);
      availableCell.appendChild(label);
      row.appendChild(availableCell);

      var actions = el('td');
      actions.style.textAlign = 'right';
      var actionsWrap = el('div', 'row-actions');
      var edit = el('button', 'btn btn-outline btn-sm', 'Edit');
      edit.type = 'button';
      edit.addEventListener('click', function () {
        openItemModal(item);
      });
      var remove = el('button', 'btn btn-danger btn-sm', 'Delete');
      remove.type = 'button';
      remove.addEventListener('click', function () {
        if (!window.confirm('Delete "' + item.name + '" from the menu?')) return;
        api('api/admin/menu-items/' + item.id, { method: 'DELETE' })
          .then(function () {
            toast(item.name + ' deleted.');
            loadMenu();
          })
          .catch(function (error) {
            toast(error.message || 'Could not delete the dish.', 'error');
          });
      });
      actionsWrap.appendChild(edit);
      actionsWrap.appendChild(remove);
      actions.appendChild(actionsWrap);
      row.appendChild(actions);

      body.appendChild(row);
    });
  }

  function updateItem(item, patch, done) {
    var payload = {
      category_id: item.category_id,
      name: item.name,
      description: item.description,
      price: item.price,
      image: item.image,
      badge: item.badge || '',
      is_available: patch.hasOwnProperty('is_available') ? patch.is_available : Boolean(item.is_available),
      is_featured: patch.hasOwnProperty('is_featured') ? patch.is_featured : Boolean(item.is_featured)
    };
    api('api/admin/menu-items/' + item.id, { method: 'PUT', body: payload })
      .then(function (data) {
        Object.assign(item, data.item);
        toast('"' + item.name + '" updated.');
        renderMenu();
        if (done) done(true);
      })
      .catch(function (error) {
        toast(error.message || 'Could not update the dish.', 'error');
        if (done) done(false);
      });
  }

  /* ------------------------------------------------------------- orders */

  function loadOrders() {
    var query = state.orderFilter === 'all' ? '' : '?status=' + encodeURIComponent(state.orderFilter);
    api('api/admin/orders' + query)
      .then(function (data) {
        state.orders = data.orders;
        renderOrders();
        var open = data.orders.filter(function (order) {
          return ['pending', 'confirmed', 'preparing', 'ready'].indexOf(order.status) !== -1;
        }).length;
        setBadge('orders', open);
      })
      .catch(function (error) {
        toast(error.message || 'Could not load orders.', 'error');
      });
  }

  function renderOrders() {
    var body = $('[data-orders-table]');
    body.innerHTML = '';
    if (!state.orders.length) {
      var emptyRow = el('tr');
      var cell = el('td', 'empty', 'No orders yet.');
      cell.colSpan = 7;
      emptyRow.appendChild(cell);
      body.appendChild(emptyRow);
      return;
    }

    state.orders.forEach(function (order) {
      var row = el('tr');
      row.appendChild(el('td', 'cell-title', order.reference));

      var customer = el('td');
      customer.appendChild(el('div', 'cell-title', order.customer_name));
      customer.appendChild(el('div', 'cell-sub', order.phone));
      row.appendChild(customer);

      var itemsCell = el('td');
      var itemsToggle = el('button', 'btn btn-outline btn-sm', order.items.length + ' item' + (order.items.length === 1 ? '' : 's'));
      itemsToggle.type = 'button';
      itemsCell.appendChild(itemsToggle);
      row.appendChild(itemsCell);

      var typeCell = el('td');
      typeCell.appendChild(el('span', 'tag', order.fulfilment));
      row.appendChild(typeCell);
      row.appendChild(el('td', null, money(order.total)));
      row.appendChild(el('td', 'cell-sub', formatDate(order.created_at)));

      var statusCell = el('td');
      statusCell.appendChild(
        statusSelect(order.status, ORDER_STATUSES, function (value, select) {
          select.disabled = true;
          api('api/admin/orders/' + order.id, { method: 'PATCH', body: { status: value } })
            .then(function (data) {
              order.status = data.order.status;
              toast(order.reference + ' marked ' + data.order.status + '.');
              loadOrders();
            })
            .catch(function (error) {
              toast(error.message || 'Could not update the order.', 'error');
              select.disabled = false;
            });
        })
      );
      row.appendChild(statusCell);
      body.appendChild(row);

      var detailRow = el('tr');
      var detailCell = el('td');
      detailCell.colSpan = 7;
      detailCell.style.background = '#fcfbf8';
      detailCell.hidden = true;
      var list = el('div');
      order.items.forEach(function (line) {
        var item = el('div', 'summary-line');
        item.appendChild(el('span', null, line.quantity + ' x ' + line.name));
        item.appendChild(el('strong', null, money(line.line_total)));
        list.appendChild(item);
      });
      if (order.address) list.appendChild(el('p', 'cell-sub', 'Deliver to: ' + order.address));
      if (order.email) list.appendChild(el('p', 'cell-sub', 'Email: ' + order.email));
      if (order.notes) list.appendChild(el('p', 'cell-sub', 'Notes: ' + order.notes));
      detailCell.appendChild(list);
      detailRow.appendChild(detailCell);
      body.appendChild(detailRow);

      itemsToggle.addEventListener('click', function () {
        detailCell.hidden = !detailCell.hidden;
      });
    });
  }

  /* ------------------------------------------------------- reservations */

  function loadReservations() {
    var query = state.reservationFilter === 'all' ? '' : '?status=' + encodeURIComponent(state.reservationFilter);
    api('api/admin/reservations' + query)
      .then(function (data) {
        state.reservations = data.reservations;
        renderReservations();
      })
      .catch(function (error) {
        toast(error.message || 'Could not load reservations.', 'error');
      });
  }

  function renderReservations() {
    var body = $('[data-reservations-table]');
    body.innerHTML = '';
    if (!state.reservations.length) {
      var emptyRow = el('tr');
      var cell = el('td', 'empty', 'No reservations yet.');
      cell.colSpan = 7;
      emptyRow.appendChild(cell);
      body.appendChild(emptyRow);
      return;
    }

    state.reservations.forEach(function (reservation) {
      var row = el('tr');
      row.appendChild(el('td', 'cell-title', reservation.reference));
      row.appendChild(el('td', null, reservation.name));
      row.appendChild(el('td', null, reservation.date));
      row.appendChild(el('td', null, reservation.time));
      row.appendChild(el('td', null, reservation.guests + ' guests'));
      var contact = el('td');
      contact.appendChild(el('div', 'cell-sub', reservation.phone));
      if (reservation.email) contact.appendChild(el('div', 'cell-sub', reservation.email));
      row.appendChild(contact);

      var statusCell = el('td');
      statusCell.appendChild(
        statusSelect(reservation.status, RESERVATION_STATUSES, function (value, select) {
          select.disabled = true;
          api('api/admin/reservations/' + reservation.id, { method: 'PATCH', body: { status: value } })
            .then(function (data) {
              reservation.status = data.reservation.status;
              toast(reservation.reference + ' marked ' + data.reservation.status + '.');
              loadReservations();
            })
            .catch(function (error) {
              toast(error.message || 'Could not update the reservation.', 'error');
              select.disabled = false;
            });
        })
      );
      row.appendChild(statusCell);
      body.appendChild(row);
    });
  }

  /* ----------------------------------------------------------- messages */

  function loadMessages() {
    api('api/admin/messages')
      .then(function (data) {
        state.messages = data.messages;
        renderMessages();
        setBadge(
          'messages',
          data.messages.filter(function (message) {
            return !message.is_read;
          }).length
        );
      })
      .catch(function (error) {
        toast(error.message || 'Could not load messages.', 'error');
      });
  }

  function renderMessages() {
    var root = $('[data-messages-list]');
    root.innerHTML = '';
    if (!state.messages.length) {
      root.appendChild(el('p', 'empty', 'No messages yet.'));
      return;
    }
    state.messages.forEach(function (message) {
      var item = el('article', 'message-item' + (message.is_read ? '' : ' is-unread'));
      var head = el('div', 'message-head');
      var left = el('div');
      left.appendChild(el('strong', null, message.subject || 'No subject'));
      left.appendChild(el('div', 'cell-sub', message.name + ' - ' + message.email));
      head.appendChild(left);
      var right = el('div', 'row-actions');
      right.appendChild(el('span', 'cell-sub', formatDate(message.created_at)));
      var toggle = el('button', 'btn btn-outline btn-sm', message.is_read ? 'Mark unread' : 'Mark read');
      toggle.type = 'button';
      toggle.addEventListener('click', function () {
        api('api/admin/messages/' + message.id, { method: 'PATCH', body: { is_read: !message.is_read } })
          .then(function () {
            loadMessages();
          })
          .catch(function (error) {
            toast(error.message || 'Could not update the message.', 'error');
          });
      });
      right.appendChild(toggle);
      head.appendChild(right);
      item.appendChild(head);
      item.appendChild(el('p', 'message-body', message.body));
      root.appendChild(item);
    });
  }

  /* -------------------------------------------------------------- modal */

  function openItemModal(item) {
    var modal = $('[data-item-modal]');
    var form = $('[data-item-form]');
    var alertBox = $('[data-item-alert]');
    form.reset();
    alertBox.className = 'alert';
    state.editingId = item ? item.id : null;
    $('[data-item-modal-title]').textContent = item ? 'Edit dish' : 'Add dish';

    if (item) {
      form.elements.name.value = item.name;
      form.elements.category_id.value = String(item.category_id);
      form.elements.price.value = String(item.price);
      form.elements.description.value = item.description;
      form.elements.image.value = item.image;
      form.elements.badge.value = item.badge || '';
      form.elements.is_available.checked = Boolean(item.is_available);
      form.elements.is_featured.checked = Boolean(item.is_featured);
    } else {
      form.elements.image.value = 'images/Food-Plate.png';
      form.elements.is_available.checked = true;
    }
    modal.classList.add('is-open');
    form.elements.name.focus();
  }

  function closeItemModal() {
    $('[data-item-modal]').classList.remove('is-open');
    state.editingId = null;
  }

  function submitItem(event) {
    event.preventDefault();
    var form = $('[data-item-form]');
    var alertBox = $('[data-item-alert]');
    var button = $('[data-item-submit]');
    var payload = {
      name: form.elements.name.value.trim(),
      category_id: Number(form.elements.category_id.value),
      price: Number(form.elements.price.value),
      description: form.elements.description.value.trim(),
      image: form.elements.image.value.trim(),
      badge: form.elements.badge.value.trim(),
      is_available: form.elements.is_available.checked,
      is_featured: form.elements.is_featured.checked
    };

    if (!payload.name || !payload.image || !payload.price) {
      alertBox.textContent = 'Name, price and image are required.';
      alertBox.className = 'alert alert--error is-visible';
      return;
    }

    button.disabled = true;
    var request = state.editingId
      ? api('api/admin/menu-items/' + state.editingId, { method: 'PUT', body: payload })
      : api('api/admin/menu-items', { method: 'POST', body: payload });

    request
      .then(function () {
        toast(state.editingId ? 'Dish updated.' : 'Dish added to the menu.');
        closeItemModal();
        loadMenu();
      })
      .catch(function (error) {
        alertBox.textContent = error.message || 'Could not save the dish.';
        alertBox.className = 'alert alert--error is-visible';
      })
      .finally(function () {
        button.disabled = false;
      });
  }

  /* ---------------------------------------------------------------- boot */

  document.addEventListener('DOMContentLoaded', function () {
    api('api/admin/me')
      .then(function (data) {
        document.querySelectorAll('[data-admin-name]').forEach(function (node) {
          node.textContent = data.admin.username;
        });
        loadCategories().then(loadOverview);
      })
      .catch(function (error) {
        if (error && error.status === 401) return;
        toast(
          error && error.code === 'no-api'
            ? 'The dashboard needs the Node API. Run "npm start" and open http://localhost:3000/admin/.'
            : 'Could not reach the API. Is the server running?',
          'error'
        );
      });

    document.querySelectorAll('[data-panel-link]').forEach(function (button) {
      button.addEventListener('click', function () {
        setPanel(button.getAttribute('data-panel-link'));
      });
    });

    document.querySelectorAll('[data-goto]').forEach(function (button) {
      button.addEventListener('click', function () {
        setPanel(button.getAttribute('data-goto'));
      });
    });

    $('[data-refresh]').addEventListener('click', function () {
      var active = document.querySelector('.side-nav button.is-active');
      setPanel(active ? active.getAttribute('data-panel-link') : 'overview');
      toast('Refreshed.');
    });

    $('[data-sidebar-toggle]').addEventListener('click', function () {
      $('[data-sidebar]').classList.toggle('is-open');
    });

    $('[data-logout]').addEventListener('click', function () {
      api('api/admin/logout', { method: 'POST' })
        .then(function () {
          window.location.replace('index.html');
        })
        .catch(function () {
          window.location.replace('index.html');
        });
    });

    $('[data-menu-filter]').addEventListener('change', function (event) {
      state.menuFilter = event.target.value;
      renderMenu();
    });
    $('[data-order-filter]').addEventListener('change', function (event) {
      state.orderFilter = event.target.value;
      loadOrders();
    });
    $('[data-reservation-filter]').addEventListener('change', function (event) {
      state.reservationFilter = event.target.value;
      loadReservations();
    });

    $('[data-add-item]').addEventListener('click', function () {
      openItemModal(null);
    });
    document.querySelectorAll('[data-item-modal-close]').forEach(function (button) {
      button.addEventListener('click', closeItemModal);
    });
    $('[data-item-modal]').addEventListener('click', function (event) {
      if (event.target === $('[data-item-modal]')) closeItemModal();
    });
    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape') closeItemModal();
    });
    $('[data-item-form]').addEventListener('submit', submitItem);

    var initial = (window.location.hash || '#overview').replace('#', '');
    setPanel(PANEL_META[initial] ? initial : 'overview');
  });
})();
