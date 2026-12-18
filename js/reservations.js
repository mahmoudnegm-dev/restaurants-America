/* Fresh Foods - table reservations and reservation lookup. */
(function () {
  'use strict';

  document.addEventListener('DOMContentLoaded', function () {
    var form = document.querySelector('[data-reservation-form]');
    if (!form) return;

    var dateInput = form.querySelector('#date');
    var timeSelect = form.querySelector('#time');
    var alertBox = document.querySelector('[data-form-alert]');
    var success = document.querySelector('[data-reservation-success]');
    var lookupForm = document.querySelector('[data-lookup-form]');
    var lookupResult = document.querySelector('[data-lookup-result]');

    var today = new Date();
    var iso = function (date) {
      return date.toISOString().slice(0, 10);
    };
    dateInput.min = iso(today);
    var horizon = new Date(today.getTime() + 120 * 24 * 60 * 60 * 1000);
    dateInput.max = iso(horizon);

    for (var minutes = 11 * 60; minutes <= 22 * 60 + 30; minutes += 30) {
      var h = String(Math.floor(minutes / 60)).padStart(2, '0');
      var m = String(minutes % 60).padStart(2, '0');
      var option = document.createElement('option');
      option.value = h + ':' + m;
      var hour12 = Number(h) % 12 || 12;
      option.textContent = hour12 + ':' + m + ' ' + (Number(h) < 12 ? 'AM' : 'PM');
      timeSelect.appendChild(option);
    }

    function showAlert(message, type) {
      if (!alertBox) return;
      alertBox.textContent = message;
      alertBox.className = 'form-alert is-visible ' + (type === 'error' ? 'form-alert--error' : 'form-alert--success');
    }

    form.addEventListener('submit', function (event) {
      event.preventDefault();
      if (alertBox) alertBox.className = 'form-alert';
      var button = form.querySelector('button[type="submit"]');
      var payload = {
        name: form.elements.name.value,
        email: form.elements.email.value,
        phone: form.elements.phone.value,
        date: form.elements.date.value,
        time: form.elements.time.value,
        guests: Number(form.elements.guests.value),
        notes: form.elements.notes.value
      };

      button.disabled = true;
      button.textContent = 'Requesting your table...';

      window.FF.request('api/reservations', { method: 'POST', body: payload })
        .then(function (data) {
          form.hidden = true;
          if (success) {
            success.querySelector('[data-reservation-reference]').textContent = data.reservation.reference;
            success.querySelector('[data-reservation-summary]').textContent =
              data.reservation.guests +
              (data.reservation.guests === 1 ? ' guest on ' : ' guests on ') +
              data.reservation.date +
              ' at ' +
              data.reservation.time;
            success.classList.add('is-visible');
          }
        })
        .catch(function (error) {
          var message = error && error.message ? error.message : 'We could not save the reservation.';
          if (error && (error.code === 'no-api' || error.status === 404 || error.status === 405 || error.status === 501)) {
            message =
              'Reservations need the Node API. On the static GitHub Pages preview the page works, but bookings are stored only when the server is running (npm start).';
          }
          showAlert(message, 'error');
          button.disabled = false;
          button.textContent = 'Request table';
        });
    });

    if (lookupForm) {
      lookupForm.addEventListener('submit', function (event) {
        event.preventDefault();
        var code = lookupForm.elements.reference.value.trim().toUpperCase();
        if (!code) return;
        lookupResult.textContent = 'Looking up...';
        window.FF.request('api/reservations/' + encodeURIComponent(code))
          .then(function (data) {
            var reservation = data.reservation;
            lookupResult.textContent =
              reservation.reference +
              ' - ' +
              reservation.name +
              ', ' +
              reservation.guests +
              ' guests on ' +
              reservation.date +
              ' at ' +
              reservation.time +
              '. Status: ' +
              reservation.status +
              '.';
          })
          .catch(function (error) {
            lookupResult.textContent = error.message || 'No reservation found with that code.';
          });
      });
    }
  });
})();
