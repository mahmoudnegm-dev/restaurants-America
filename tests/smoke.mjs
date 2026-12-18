/**
 * End-to-end smoke test for the Fresh Foods API.
 *
 *   npm test
 *
 * Boots the real server against a throwaway SQLite file, exercises every
 * public and admin endpoint, then removes the database. No test data ever
 * touches data/restaurant.db.
 */

import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const DB_PATH = path.join(os.tmpdir(), `fresh-foods-test-${randomUUID()}.db`);
const PORT = 3000 + Math.floor(Math.random() * 900) + 100;
const BASE = `http://127.0.0.1:${PORT}`;

let passed = 0;
const failures = [];

function check(name, condition, detail) {
  if (condition) {
    passed += 1;
    console.log(`  PASS  ${name}`);
  } else {
    failures.push(name + (detail ? ` (${detail})` : ''));
    console.log(`  FAIL  ${name}${detail ? ` - ${detail}` : ''}`);
  }
}

async function request(pathname, { method = 'GET', body, cookie } = {}) {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (cookie) headers.Cookie = cookie;
  const response = await fetch(BASE + pathname, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  const text = await response.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  return { status: response.status, data, headers: response.headers };
}

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function startServer() {
  const child = spawn(process.execPath, [path.join(ROOT, 'server', 'index.js')], {
    cwd: ROOT,
    env: {
      ...process.env,
      PORT: String(PORT),
      DB_PATH,
      ADMIN_USERNAME: 'admin',
      ADMIN_PASSWORD: 'TestPass!123'
    },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  let output = '';
  child.stdout.on('data', (chunk) => {
    output += chunk.toString();
  });
  child.stderr.on('data', (chunk) => {
    output += chunk.toString();
  });

  for (let attempt = 0; attempt < 60; attempt += 1) {
    try {
      const response = await fetch(`${BASE}/api/health`);
      if (response.ok) return child;
    } catch {
      /* not ready yet */
    }
    await wait(150);
  }
  child.kill();
  throw new Error('Server did not start:\n' + output);
}

const server = await startServer();
console.log(`\nFresh Foods API smoke test - ${BASE}\n`);

try {
  /* ---------------------------------------------------------------- menu */
  const menu = await request('/api/menu');
  const categories = menu.data.categories || [];
  const items = categories.flatMap((category) => category.items);
  check('GET /api/menu returns 200', menu.status === 200);
  check('menu has 5 categories', categories.length === 5, `got ${categories.length}`);
  check('menu has 19 dishes', items.length === 19, `got ${items.length}`);
  check('every dish has a price and image', items.every((item) => item.price > 0 && item.image));
  const burger = items.find((item) => item.name === 'Classic Cheeseburger');
  const drink = items.find((item) => item.name === 'Iced Chocolate Shake');

  /* -------------------------------------------------------------- orders */
  const emptyOrder = await request('/api/orders', {
    method: 'POST',
    body: { name: 'Test', phone: '0100000000', fulfilment: 'pickup', items: [] }
  });
  check('order with an empty cart is rejected', emptyOrder.status === 400);

  const noAddress = await request('/api/orders', {
    method: 'POST',
    body: { name: 'Test Guest', phone: '0100000000', fulfilment: 'delivery', items: [{ id: burger.id, quantity: 1 }] }
  });
  check('delivery order without an address is rejected', noAddress.status === 400);

  const order = await request('/api/orders', {
    method: 'POST',
    body: {
      name: 'Smoke Test Guest',
      phone: '010 2345 6789',
      email: 'smoke@example.com',
      fulfilment: 'delivery',
      address: '12 Baghdad Street, Heliopolis, Cairo',
      notes: 'Leave at the door',
      items: [
        { id: burger.id, quantity: 2 },
        { id: drink.id, quantity: 1 }
      ]
    }
  });
  const orderBody = order.data.order || {};
  const expectedSubtotal = Math.round((burger.price * 2 + drink.price) * 100) / 100;
  check('order is created', order.status === 201 && Boolean(orderBody.reference), `status ${order.status}`);
  check('order reference looks right', /^FF-[A-Z0-9]{6}$/.test(orderBody.reference || ''), orderBody.reference);
  check('server recomputes the subtotal', orderBody.subtotal === expectedSubtotal, `${orderBody.subtotal} vs ${expectedSubtotal}`);
  check('delivery fee of EGP 25 under EGP 500', orderBody.delivery_fee === 25, String(orderBody.delivery_fee));
  check(
    'VAT of 14% is included in the prices',
    orderBody.tax === Math.round((expectedSubtotal * 0.14) / 1.14 * 100) / 100,
    String(orderBody.tax)
  );
  check(
    'total = subtotal + delivery (VAT already inside the prices)',
    Math.abs(orderBody.total - (orderBody.subtotal + orderBody.delivery_fee)) < 0.011,
    String(orderBody.total)
  );

  const bigOrder = await request('/api/orders', {
    method: 'POST',
    body: {
      name: 'Big Order Guest',
      phone: '010 2345 6789',
      fulfilment: 'delivery',
      address: '12 Baghdad Street, Heliopolis, Cairo',
      items: [{ id: burger.id, quantity: 3 }]
    }
  });
  check(
    'delivery is free from EGP 500',
    bigOrder.status === 201 && bigOrder.data.order.delivery_fee === 0,
    String(bigOrder.data.order.delivery_fee)
  );

  const lookup = await request(`/api/orders/${orderBody.reference}`);
  check('order can be looked up by reference', lookup.status === 200 && lookup.data.order.reference === orderBody.reference);
  const unknownOrder = await request('/api/orders/FF-NOPE00');
  check('unknown order reference returns 404', unknownOrder.status === 404);

  const bogusItem = await request('/api/orders', {
    method: 'POST',
    body: { name: 'Test Guest', phone: '0100000000', fulfilment: 'pickup', items: [{ id: 99999, quantity: 1 }] }
  });
  check('unknown dish is rejected', bogusItem.status === 400);

  /* -------------------------------------------------------- reservations */
  const date = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const reservation = await request('/api/reservations', {
    method: 'POST',
    body: {
      name: 'Smoke Test Guest',
      email: 'smoke@example.com',
      phone: '010 9510 2728',
      date,
      time: '19:00',
      guests: 4,
      notes: 'Window table'
    }
  });
  const reservationBody = reservation.data.reservation || {};
  check('reservation is created', reservation.status === 201 && /^RSV-[A-Z0-9]{6}$/.test(reservationBody.reference || ''));

  const pastDate = await request('/api/reservations', {
    method: 'POST',
    body: { name: 'Past Guest', phone: '0100000000', date: '2020-01-01', time: '19:00', guests: 2 }
  });
  check('past dates are rejected', pastDate.status === 400);

  const badTime = await request('/api/reservations', {
    method: 'POST',
    body: { name: 'Late Guest', phone: '0100000000', date, time: '03:00', guests: 2 }
  });
  check('times outside opening hours are rejected', badTime.status === 400);

  let slotFull = null;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    slotFull = await request('/api/reservations', {
      method: 'POST',
      body: { name: 'Big Party', phone: '0100000000', date, time: '19:00', guests: 12 }
    });
  }
  check('a fully booked slot is refused', slotFull.status === 409, `status ${slotFull.status}`);

  const reservationLookup = await request(`/api/reservations/${reservationBody.reference}`);
  check(
    'reservation can be looked up by code',
    reservationLookup.status === 200 && reservationLookup.data.reservation.guests === 4
  );

  /* ------------------------------------------------------------- contact */
  const contact = await request('/api/contact', {
    method: 'POST',
    body: { name: 'Smoke Test Guest', email: 'smoke@example.com', subject: 'Hello', message: 'Testing the contact form.' }
  });
  check('contact message is accepted', contact.status === 201);

  const badEmail = await request('/api/contact', {
    method: 'POST',
    body: { name: 'Smoke Test Guest', email: 'not-an-email', message: 'Testing the contact form.' }
  });
  check('invalid email is rejected', badEmail.status === 400);

  /* --------------------------------------------------------------- admin */
  const blocked = await request('/api/admin/orders');
  check('admin routes require a session', blocked.status === 401);

  const wrongPassword = await request('/api/admin/login', {
    method: 'POST',
    body: { username: 'admin', password: 'wrong-password' }
  });
  check('wrong password is rejected', wrongPassword.status === 401);

  const login = await request('/api/admin/login', {
    method: 'POST',
    body: { username: 'admin', password: 'TestPass!123' }
  });
  const setCookie = login.headers.get('set-cookie') || '';
  const cookie = setCookie.split(';')[0];
  check('admin login succeeds', login.status === 200 && cookie.startsWith('ff_admin='));

  const me = await request('/api/admin/me', { cookie });
  check('session identifies the admin', me.status === 200 && me.data.admin.username === 'admin');

  const overview = await request('/api/admin/overview', { cookie });
  check('overview reports the new order', overview.status === 200 && overview.data.stats.ordersToday >= 1);
  check('overview reports the new reservation', overview.data.stats.upcomingReservations >= 1);
  check('overview reports the unread message', overview.data.stats.unreadMessages >= 1);

  const created = await request('/api/admin/menu-items', {
    method: 'POST',
    cookie,
    body: {
      category_id: categories[0].id,
      name: 'Smoke Test Dish',
      description: 'Created by the automated smoke test.',
      price: 9.5,
      image: 'images/pizza.jpg',
      badge: 'New',
      is_available: true,
      is_featured: false
    }
  });
  check('admin can add a dish', created.status === 201 && created.data.item.name === 'Smoke Test Dish');
  const newItemId = created.data.item.id;

  const updated = await request(`/api/admin/menu-items/${newItemId}`, {
    method: 'PUT',
    cookie,
    body: {
      category_id: categories[0].id,
      name: 'Smoke Test Dish',
      description: 'Updated by the automated smoke test.',
      price: 11,
      image: 'images/pizza.jpg',
      badge: 'New',
      is_available: false,
      is_featured: true
    }
  });
  check('admin can edit a dish', updated.status === 200 && updated.data.item.price === 11 && updated.data.item.is_available === 0);

  const badImage = await request(`/api/admin/menu-items/${newItemId}`, {
    method: 'PUT',
    cookie,
    body: { category_id: categories[0].id, name: 'Smoke Test Dish', price: 11, image: 'javascript:alert(1)' }
  });
  check('admin cannot save a bogus image path', badImage.status === 400);

  const soldOutOrder = await request('/api/orders', {
    method: 'POST',
    body: { name: 'Test Guest', phone: '0100000000', fulfilment: 'pickup', items: [{ id: newItemId, quantity: 1 }] }
  });
  check('sold-out dishes cannot be ordered', soldOutOrder.status === 400);

  const removed = await request(`/api/admin/menu-items/${newItemId}`, { method: 'DELETE', cookie });
  check('admin can delete a dish', removed.status === 200);

  const orders = await request('/api/admin/orders', { cookie });
  const listed = (orders.data.orders || []).find((entry) => entry.reference === orderBody.reference);
  check('admin sees the order with its lines', orders.status === 200 && Boolean(listed) && listed.items.length === 2);
  const orderId = listed.id;
  const patched = await request(`/api/admin/orders/${orderId}`, {
    method: 'PATCH',
    cookie,
    body: { status: 'preparing' }
  });
  check('admin can move an order forward', patched.status === 200 && patched.data.order.status === 'preparing');
  const badStatus = await request(`/api/admin/orders/${orderId}`, { method: 'PATCH', cookie, body: { status: 'flying' } });
  check('invalid order status is rejected', badStatus.status === 400);

  const reservations = await request('/api/admin/reservations', { cookie });
  const reservationId = reservations.data.reservations[0].id;
  const confirmed = await request(`/api/admin/reservations/${reservationId}`, {
    method: 'PATCH',
    cookie,
    body: { status: 'confirmed' }
  });
  check('admin can confirm a reservation', confirmed.status === 200 && confirmed.data.reservation.status === 'confirmed');

  const messages = await request('/api/admin/messages', { cookie });
  check('admin sees contact messages', messages.status === 200 && messages.data.messages.length >= 1);
  const messageId = messages.data.messages[0].id;
  const read = await request(`/api/admin/messages/${messageId}`, { method: 'PATCH', cookie, body: { is_read: true } });
  check('admin can mark a message read', read.status === 200 && read.data.message.is_read === 1);

  const logout = await request('/api/admin/logout', { method: 'POST', cookie });
  check('logout clears the session', logout.status === 200);

  /* ------------------------------------------------------------- headers */
  const home = await fetch(`${BASE}/`);
  check('site serves the home page', home.status === 200);
  const serverFile = await fetch(`${BASE}/server/index.js`);
  check('server source is not exposed', serverFile.status === 404);
  const dbFile = await fetch(`${BASE}/data/restaurant.db`);
  check('the database file is not exposed', dbFile.status === 404);
  check('security headers are present', Boolean(home.headers.get('content-security-policy')));
  check('x-powered-by is removed', home.headers.get('x-powered-by') === null);
} catch (error) {
  failures.push('unexpected error: ' + error.message);
  console.error(error);
} finally {
  server.kill();
  await wait(200);
  for (const suffix of ['', '-wal', '-shm']) {
    try {
      fs.unlinkSync(DB_PATH + suffix);
    } catch {
      /* ignore */
    }
  }
}

console.log(`\n${passed} checks passed, ${failures.length} failed.`);
if (failures.length) {
  failures.forEach((failure) => console.log('  - ' + failure));
  process.exit(1);
}
console.log('All API checks passed.');
