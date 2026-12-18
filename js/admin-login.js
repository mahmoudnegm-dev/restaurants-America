/* Fresh Foods - admin sign in. */
(function () {
  'use strict';

  document.addEventListener('DOMContentLoaded', function () {
    var form = document.querySelector('[data-login-form]');
    var alertBox = document.querySelector('[data-login-alert]');
    if (!form) return;

    function showError(message) {
      alertBox.textContent = message;
      alertBox.className = 'alert alert--error is-visible';
    }

    // If a valid session already exists, skip the form.
    window.FF.request('api/admin/me')
      .then(function () {
        window.location.replace('dashboard.html');
      })
      .catch(function () {
        /* not signed in */
      });

    form.addEventListener('submit', function (event) {
      event.preventDefault();
      alertBox.className = 'alert';
      var button = form.querySelector('button[type="submit"]');
      button.disabled = true;
      button.textContent = 'Signing in...';

      window.FF.request('api/admin/login', {
        method: 'POST',
        body: {
          username: form.elements.username.value.trim(),
          password: form.elements.password.value
        }
      })
        .then(function () {
          window.location.replace('dashboard.html');
        })
        .catch(function (error) {
          var message = error && error.message ? error.message : 'Sign in failed.';
          if (error && (error.code === 'no-api' || error.status === 404 || error.status === 405 || error.status === 501)) {
            message = 'The admin dashboard needs the Node API. Run "npm start" and open http://localhost:3000/admin/.';
          }
          showError(message);
          button.disabled = false;
          button.textContent = 'Sign in';
        });
    });
  });
})();
