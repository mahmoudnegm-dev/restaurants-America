/* Fresh Foods - checkout: order summary plus the real order submission. */
(function () {
  'use strict';

  document.addEventListener('DOMContentLoaded', function () {
    var linesRoot = document.querySelector('[data-summary-lines]');
    var totalsRoot = document.querySelector('[data-summary-totals]');
    var form = document.querySelector('[data-order-form]');
    var emptyState = document.querySelector('[data-empty-cart]');
    var checkoutBody = document.querySelector('[data-checkout-body]');
    var success = document.querySelector('[data-order-success]');
    var alertBox = document.querySelector('[data-form-alert]');
    var addressField = document.querySelector('[data-address-field]');
    var addressInput = document.querySelector('#address');
    if (!form || !linesRoot) return;

    var fulfilment = 'delivery';

    function currentFulfilment() {
      var checked = form.querySelector('input[name="fulfilment"]:checked');
      return checked ? checked.value : 'delivery';
    }

    function render() {
      var lines = window.FFCart.read();
      linesRoot.innerHTML = '';
      if (!lines.length) {
        if (emptyState) emptyState.hidden = false;
        if (checkoutBody) checkoutBody.hidden = true;
        return;
      }
      if (emptyState) emptyState.hidden = true;
      if (checkoutBody) checkoutBody.hidden = false;

      lines.forEach(function (line) {
        var row = document.createElement('div');
        row.className = 'summary-line';
        var label = document.createElement('span');
        label.textContent = line.name + ' \u00d7 ' + line.quantity;
        var value = document.createElement('strong');
        value.textContent = window.FF.money(line.price * line.quantity);
        row.appendChild(label);
        row.appendChild(value);
        linesRoot.appendChild(row);
      });

      var totals = window.FFCart.totals(currentFulfilment());
      totalsRoot.innerHTML = '';
      var rows = [
        { label: 'Subtotal', value: totals.subtotal },
        { label: fulfilment === 'pickup' ? 'Pickup' : 'Delivery', value: totals.delivery, free: true },
        { label: 'VAT (14%) included', value: totals.tax }
      ];
      rows.forEach(function (row) {
        var line = document.createElement('div');
        line.className = 'summary-line';
        var label = document.createElement('span');
        label.textContent = row.label;
        var value = document.createElement('strong');
        value.textContent = row.free && row.value === 0 ? 'Free' : window.FF.money(row.value);
        line.appendChild(label);
        line.appendChild(value);
        totalsRoot.appendChild(line);
      });
      var total = document.createElement('div');
      total.className = 'summary-total';
      var totalLabel = document.createElement('span');
      totalLabel.textContent = 'Total';
      var totalValue = document.createElement('span');
      totalValue.textContent = window.FF.money(totals.total);
      total.appendChild(totalLabel);
      total.appendChild(totalValue);
      totalsRoot.appendChild(total);
    }

    form.querySelectorAll('input[name="fulfilment"]').forEach(function (input) {
      input.addEventListener('change', function () {
        fulfilment = currentFulfilment();
        if (addressField) addressField.hidden = fulfilment === 'pickup';
        if (addressInput) addressInput.required = fulfilment === 'delivery';
        render();
      });
    });

    function showAlert(message, type) {
      if (!alertBox) return;
      alertBox.textContent = message;
      alertBox.className = 'form-alert is-visible ' + (type === 'error' ? 'form-alert--error' : 'form-alert--success');
    }

    function hideAlert() {
      if (alertBox) alertBox.className = 'form-alert';
    }

    form.addEventListener('submit', function (event) {
      event.preventDefault();
      hideAlert();
      var lines = window.FFCart.read();
      if (!lines.length) {
        showAlert('Your cart is empty.', 'error');
        return;
      }

      var button = form.querySelector('button[type="submit"]');
      var payload = {
        name: form.elements.name.value,
        phone: form.elements.phone.value,
        email: form.elements.email.value,
        fulfilment: currentFulfilment(),
        address: form.elements.address ? form.elements.address.value : '',
        notes: form.elements.notes.value,
        items: lines.map(function (line) {
          return { id: line.id, quantity: line.quantity };
        })
      };

      button.disabled = true;
      button.textContent = 'Placing your order...';

      window.FF.request('api/orders', { method: 'POST', body: payload })
        .then(function (data) {
          window.FFCart.clear();
          if (success) {
            success.querySelector('[data-order-reference]').textContent = data.order.reference;
            success.querySelector('[data-order-total]').textContent = window.FF.money(data.order.total);
            success.classList.add('is-visible');
            success.setAttribute('tabindex', '-1');
            success.focus();
          }
          form.hidden = true;
          var summary = document.querySelector('[data-summary-card]');
          if (summary) summary.hidden = true;
        })
        .catch(function (error) {
          var message = error && error.message ? error.message : 'We could not place the order.';
          if (error && (error.code === 'no-api' || error.status === 404 || error.status === 405 || error.status === 501)) {
            message =
              'Ordering needs the Node API. On the static GitHub Pages preview the menu works, but orders are only stored when the server is running (npm start).';
          }
          showAlert(message, 'error');
          button.disabled = false;
          button.textContent = 'Place order';
        });
    });

    render();
    window.FFCart.subscribe(render);
  });
})();
