/* Fresh Foods - shared dish card renderer used by the home and menu pages. */
(function () {
  'use strict';

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function dishCard(item) {
    var card = el('article', 'dish-card');
    card.setAttribute('data-dish-id', String(item.id));
    if (!item.is_available) card.classList.add('is-sold-out');

    var media = el('div', 'dish-media');
    var img = document.createElement('img');
    img.src = item.image;
    img.alt = item.name;
    img.loading = 'lazy';
    img.width = 400;
    img.height = 300;
    img.addEventListener('error', function () {
      img.src = 'images/Food-Plate.png';
    });
    media.appendChild(img);
    if (item.badge) {
      media.appendChild(el('span', 'dish-badge' + (item.badge === 'Vegetarian' ? ' dish-badge--accent' : ''), item.badge));
    }

    var body = el('div', 'dish-body');
    var top = el('div', 'dish-top');
    top.appendChild(el('h3', 'dish-name', item.name));
    top.appendChild(el('span', 'dish-price', window.FF.money(item.price)));

    var desc = el('p', 'dish-desc', item.description);

    var foot = el('div', 'dish-foot');
    if (item.is_available) {
      var button = el('button', 'btn btn-primary btn-sm', 'Add to order');
      button.type = 'button';
      button.setAttribute('data-add-to-cart', '');
      button.setAttribute('data-id', String(item.id));
      button.setAttribute('data-name', item.name);
      button.setAttribute('data-price', String(item.price));
      button.setAttribute('data-image', item.image);
      foot.appendChild(button);
    } else {
      foot.appendChild(el('span', 'sold-out-tag', 'Sold out today'));
    }

    body.appendChild(top);
    body.appendChild(desc);
    body.appendChild(foot);
    card.appendChild(media);
    card.appendChild(body);
    return card;
  }

  window.FFDishCard = dishCard;
})();
