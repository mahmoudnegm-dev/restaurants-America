/* Fresh Foods - contact form. */
(function () {
  'use strict';

  document.addEventListener('DOMContentLoaded', function () {
    var form = document.querySelector('[data-contact-form]');
    if (!form) return;

    var alertBox = document.querySelector('[data-form-alert]');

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
        subject: form.elements.subject.value,
        message: form.elements.message.value
      };

      button.disabled = true;
      button.textContent = 'Sending...';

      window.FF.request('api/contact', { method: 'POST', body: payload })
        .then(function (data) {
          form.reset();
          showAlert(data.message || 'Thanks for writing to us.', 'success');
          button.disabled = false;
          button.textContent = 'Send message';
        })
        .catch(function (error) {
          var message = error && error.message ? error.message : 'We could not send your message.';
          if (error && (error.code === 'no-api' || error.status === 404 || error.status === 405 || error.status === 501)) {
            message =
              'Messages need the Node API. On the static GitHub Pages preview the form is shown, but messages are stored only when the server is running (npm start).';
          }
          showAlert(message, 'error');
          button.disabled = false;
          button.textContent = 'Send message';
        });
    });
  });
})();
