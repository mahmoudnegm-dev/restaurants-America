'use strict';

const crypto = require('node:crypto');
const express = require('express');
const { getDb } = require('./db');
const v = require('./validate');
const auth = require('./auth');
const { buildMenuPayload } = require('./seed');

const router = express.Router();

const VAT_RATE = 0.14; // Egyptian VAT, already included in the menu prices
const DELIVERY_FEE_CENTS = 2500;
const FREE_DELIVERY_FROM_CENTS = 50000;
const MAX_TABLES_PER_SLOT = 8;

const ORDER_STATUSES = ['pending', 'confirmed', 'preparing', 'ready', 'completed', 'cancelled'];
const RESERVATION_STATUSES = ['pending', 'confirmed', 'seated', 'completed', 'cancelled'];

const REFERENCE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function reference(prefix) {
  let out = '';
  for (let i = 0; i < 6; i += 1) {
    out += REFERENCE_ALPHABET[crypto.randomInt(REFERENCE_ALPHABET.length)];
  }
  return `${prefix}-${out}`;
}

function uniqueReference(db, table, prefix) {
  for (let attempt = 0; attempt < 12; attempt += 1) {
    const candidate = reference(prefix);
    const exists = db.prepare(`SELECT 1 FROM ${table} WHERE reference = ?`).get(candidate);
    if (!exists) return candidate;
  }
  throw new Error('Could not allocate a reference code.');
}

function toCents(value) {
  return Math.round(Number(value) * 100);
}

function fromCents(cents) {
  return Math.round(cents) / 100;
}

function transaction(db, work) {
  db.exec('BEGIN');
  try {
    const result = work();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

function asyncRoute(handler) {
  return (req, res, next) => {
    try {
      handler(req, res, next);
    } catch (error) {
      next(error);
    }
  };
}

/* ------------------------------------------------------------------ public */

router.get('/health', (req, res) => {
  res.json({ status: 'ok', service: 'fresh-foods-api', time: new Date().toISOString() });
});

router.get('/menu', (req, res) => {
  res.json(buildMenuPayload(getDb()));
});

router.post(
  '/orders',
  asyncRoute((req, res) => {
    const db = getDb();
    const body = req.body || {};

    const customerName = v.text(body.name, { field: 'Name', min: 2, max: 80 });
    const phone = v.phone(body.phone);
    const email = v.email(body.email, { required: false });
    const fulfilment = v.oneOf(body.fulfilment || 'delivery', ['delivery', 'pickup'], {
      field: 'Fulfilment'
    });
    const notes = v.multiline(body.notes, { field: 'Order notes', max: 500 });

    let address = '';
    if (fulfilment === 'delivery') {
      address = v.text(body.address, { field: 'Delivery address', min: 8, max: 200 });
    }

    if (!Array.isArray(body.items) || body.items.length === 0) {
      throw new v.ValidationError('Your cart is empty.');
    }
    if (body.items.length > 40) {
      throw new v.ValidationError('That is too many different items in one order.');
    }

    const findItem = db.prepare('SELECT id, name, price, is_available FROM menu_items WHERE id = ?');
    const lines = [];
    let subtotalCents = 0;

    for (const raw of body.items) {
      const id = v.integer(raw && raw.id, { field: 'Menu item', min: 1, max: 1_000_000 });
      const quantity = v.integer(raw && raw.quantity, { field: 'Quantity', min: 1, max: 20 });
      const item = findItem.get(id);
      if (!item) throw new v.ValidationError('One of the dishes is no longer on the menu.');
      if (!item.is_available) throw new v.ValidationError(`"${item.name}" is sold out right now.`);
      const unitCents = toCents(item.price);
      const lineCents = unitCents * quantity;
      subtotalCents += lineCents;
      lines.push({ item, quantity, unitCents, lineCents });
    }

    const deliveryCents =
      fulfilment === 'delivery' && subtotalCents < FREE_DELIVERY_FROM_CENTS ? DELIVERY_FEE_CENTS : 0;
    // Prices include VAT, so the tax is reported for the books and not added again.
    const taxCents = Math.round((subtotalCents * VAT_RATE) / (1 + VAT_RATE));
    const totalCents = subtotalCents + deliveryCents;

    const ref = uniqueReference(db, 'orders', 'FF');

    const orderId = transaction(db, () => {
      const info = db
        .prepare(
          `INSERT INTO orders
             (reference, customer_name, phone, email, fulfilment, address, notes, subtotal, delivery_fee, tax, total, status)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')`
        )
        .run(
          ref,
          customerName,
          phone,
          email || null,
          fulfilment,
          address || null,
          notes || null,
          fromCents(subtotalCents),
          fromCents(deliveryCents),
          fromCents(taxCents),
          fromCents(totalCents)
        );
      const id = Number(info.lastInsertRowid);
      const insertLine = db.prepare(
        `INSERT INTO order_items (order_id, menu_item_id, name, unit_price, quantity, line_total)
         VALUES (?, ?, ?, ?, ?, ?)`
      );
      for (const line of lines) {
        insertLine.run(
          id,
          line.item.id,
          line.item.name,
          fromCents(line.unitCents),
          line.quantity,
          fromCents(line.lineCents)
        );
      }
      return id;
    });

    res.status(201).json({
      order: {
        id: orderId,
        reference: ref,
        status: 'pending',
        fulfilment,
        subtotal: fromCents(subtotalCents),
        delivery_fee: fromCents(deliveryCents),
        tax: fromCents(taxCents),
        total: fromCents(totalCents),
        items: lines.map((line) => ({
          name: line.item.name,
          quantity: line.quantity,
          unit_price: fromCents(line.unitCents),
          line_total: fromCents(line.lineCents)
        }))
      },
      message: 'Order received. Our kitchen will confirm it shortly.'
    });
  })
);

router.get(
  '/orders/:reference',
  asyncRoute((req, res) => {
    const db = getDb();
    const order = db
      .prepare(
        `SELECT reference, customer_name, fulfilment, status, total, created_at
         FROM orders WHERE reference = ?`
      )
      .get(String(req.params.reference || '').toUpperCase());
    if (!order) return res.status(404).json({ error: 'We could not find an order with that code.' });
    res.json({ order });
  })
);

router.post(
  '/reservations',
  asyncRoute((req, res) => {
    const db = getDb();
    const body = req.body || {};

    const name = v.text(body.name, { field: 'Name', min: 2, max: 80 });
    const phone = v.phone(body.phone);
    const email = v.email(body.email, { required: false });
    const date = v.isoDate(body.date);
    const time = v.timeSlot(body.time);
    const guests = v.integer(body.guests, { field: 'Guests', min: 1, max: 12 });
    const notes = v.multiline(body.notes, { field: 'Notes', max: 500 });

    const booked = db
      .prepare(
        `SELECT COALESCE(SUM(guests), 0) AS guests
         FROM reservations
         WHERE date = ? AND time = ? AND status IN ('pending', 'confirmed', 'seated')`
      )
      .get(date, time);
    if (Number(booked.guests) + guests > MAX_TABLES_PER_SLOT * 4) {
      return res.status(409).json({
        error: 'That time is fully booked. Please pick another slot.'
      });
    }

    const ref = uniqueReference(db, 'reservations', 'RSV');
    db.prepare(
      `INSERT INTO reservations (reference, name, email, phone, date, time, guests, notes, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending')`
    ).run(ref, name, email || null, phone, date, time, guests, notes || null);

    res.status(201).json({
      reservation: { reference: ref, name, date, time, guests, status: 'pending' },
      message: 'Table request received. We will confirm it by email or phone.'
    });
  })
);

router.get(
  '/reservations/:reference',
  asyncRoute((req, res) => {
    const db = getDb();
    const reservation = db
      .prepare(
        `SELECT reference, name, date, time, guests, status, created_at
         FROM reservations WHERE reference = ?`
      )
      .get(String(req.params.reference || '').toUpperCase());
    if (!reservation) {
      return res.status(404).json({ error: 'We could not find a reservation with that code.' });
    }
    res.json({ reservation });
  })
);

router.post(
  '/contact',
  asyncRoute((req, res) => {
    const db = getDb();
    const body = req.body || {};
    const name = v.text(body.name, { field: 'Name', min: 2, max: 80 });
    const email = v.email(body.email);
    const subject = v.text(body.subject, { field: 'Subject', min: 2, max: 120, required: false });
    const message = v.multiline(body.message, { field: 'Message', max: 2000, required: true });

    db.prepare('INSERT INTO messages (name, email, subject, body) VALUES (?, ?, ?, ?)').run(
      name,
      email,
      subject || null,
      message
    );

    res.status(201).json({ message: 'Thanks for writing to us. We reply within one business day.' });
  })
);

/* ------------------------------------------------------------------- admin */

router.post(
  '/admin/login',
  asyncRoute((req, res) => {
    const db = getDb();
    const username = v.text((req.body || {}).username, { field: 'Username', min: 2, max: 60 });
    const password = String((req.body || {}).password || '');
    if (!password) throw new v.ValidationError('Password is required.');

    const user = db.prepare('SELECT id, username, password_hash FROM admin_users WHERE username = ?').get(username);
    const valid = user ? auth.verifyPassword(password, user.password_hash) : false;
    if (!valid) {
      return res.status(401).json({ error: 'Wrong username or password.' });
    }
    const token = auth.createSessionToken(user.id, user.username);
    auth.setSessionCookie(res, token, req);
    res.json({ admin: { username: user.username } });
  })
);

router.post('/admin/logout', (req, res) => {
  auth.clearSessionCookie(res);
  res.json({ ok: true });
});

router.get('/admin/me', auth.requireAdmin, (req, res) => {
  res.json({ admin: req.admin });
});

router.get(
  '/admin/overview',
  auth.requireAdmin,
  asyncRoute((req, res) => {
    const db = getDb();
    const today = new Date().toISOString().slice(0, 10);

    const ordersToday = db
      .prepare("SELECT COUNT(*) AS n, COALESCE(SUM(total), 0) AS revenue FROM orders WHERE date(created_at) = date('now') AND status != 'cancelled'")
      .get();
    const openOrders = db
      .prepare("SELECT COUNT(*) AS n FROM orders WHERE status IN ('pending', 'confirmed', 'preparing', 'ready')")
      .get();
    const reservationsToday = db
      .prepare("SELECT COUNT(*) AS n, COALESCE(SUM(guests), 0) AS guests FROM reservations WHERE date = ? AND status != 'cancelled'")
      .get(today);
    const upcomingReservations = db
      .prepare("SELECT COUNT(*) AS n FROM reservations WHERE date >= ? AND status IN ('pending', 'confirmed')")
      .get(today);
    const unreadMessages = db.prepare('SELECT COUNT(*) AS n FROM messages WHERE is_read = 0').get();
    const menu = db
      .prepare('SELECT COUNT(*) AS total, SUM(CASE WHEN is_available = 0 THEN 1 ELSE 0 END) AS sold_out FROM menu_items')
      .get();

    const recentOrders = db
      .prepare(
        `SELECT id, reference, customer_name, fulfilment, status, total, created_at
         FROM orders ORDER BY id DESC LIMIT 6`
      )
      .all();
    const recentReservations = db
      .prepare(
        `SELECT id, reference, name, date, time, guests, status
         FROM reservations ORDER BY id DESC LIMIT 6`
      )
      .all();

    res.json({
      stats: {
        ordersToday: Number(ordersToday.n),
        revenueToday: Number(ordersToday.revenue),
        openOrders: Number(openOrders.n),
        reservationsToday: Number(reservationsToday.n),
        guestsToday: Number(reservationsToday.guests),
        upcomingReservations: Number(upcomingReservations.n),
        unreadMessages: Number(unreadMessages.n),
        menuItems: Number(menu.total || 0),
        soldOutItems: Number(menu.sold_out || 0)
      },
      recentOrders,
      recentReservations
    });
  })
);

router.get(
  '/admin/categories',
  auth.requireAdmin,
  asyncRoute((req, res) => {
    const rows = getDb()
      .prepare('SELECT id, slug, name, sort_order FROM categories ORDER BY sort_order, id')
      .all();
    res.json({ categories: rows });
  })
);

router.get(
  '/admin/menu',
  auth.requireAdmin,
  asyncRoute((req, res) => {
    res.json(buildMenuPayload(getDb()));
  })
);

function readImagePath(value) {
  const image = v.text(value, { field: 'Image path', min: 3, max: 300 });
  const ok = /^(https?:\/\/|images\/[^\s]+$|\.\.\/images\/[^\s]+$)/i.test(image);
  if (!ok) {
    throw new v.ValidationError('Image path must be a file in the images folder (images/pizza.jpg) or a full https URL.');
  }
  return image;
}

function readItemPayload(body) {
  return {
    category_id: v.integer(body.category_id, { field: 'Category', min: 1, max: 9999 }),
    name: v.text(body.name, { field: 'Dish name', min: 2, max: 80 }),
    description: v.multiline(body.description, { field: 'Description', max: 400 }),
    price: v.money(body.price, { field: 'Price', min: 0.5, max: 500 }),
    image: readImagePath(body.image),
    badge: v.text(body.badge, { field: 'Badge', max: 30, required: false }) || null,
    is_available: body.is_available === false || body.is_available === 0 ? 0 : 1,
    is_featured: body.is_featured ? 1 : 0
  };
}

router.post(
  '/admin/menu-items',
  auth.requireAdmin,
  asyncRoute((req, res) => {
    const db = getDb();
    const payload = readItemPayload(req.body || {});
    const category = db.prepare('SELECT id FROM categories WHERE id = ?').get(payload.category_id);
    if (!category) throw new v.ValidationError('That category does not exist.');

    const info = db
      .prepare(
        `INSERT INTO menu_items (category_id, name, description, price, image, badge, is_available, is_featured)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        payload.category_id,
        payload.name,
        payload.description,
        payload.price,
        payload.image,
        payload.badge,
        payload.is_available,
        payload.is_featured
      );
    const item = db.prepare('SELECT * FROM menu_items WHERE id = ?').get(Number(info.lastInsertRowid));
    res.status(201).json({ item });
  })
);

router.put(
  '/admin/menu-items/:id',
  auth.requireAdmin,
  asyncRoute((req, res) => {
    const db = getDb();
    const id = v.integer(req.params.id, { field: 'Item id', min: 1, max: 1_000_000 });
    const existing = db.prepare('SELECT id FROM menu_items WHERE id = ?').get(id);
    if (!existing) return res.status(404).json({ error: 'That dish no longer exists.' });

    const payload = readItemPayload(req.body || {});
    db.prepare(
      `UPDATE menu_items
         SET category_id = ?, name = ?, description = ?, price = ?, image = ?, badge = ?,
             is_available = ?, is_featured = ?, updated_at = datetime('now')
       WHERE id = ?`
    ).run(
      payload.category_id,
      payload.name,
      payload.description,
      payload.price,
      payload.image,
      payload.badge,
      payload.is_available,
      payload.is_featured,
      id
    );
    const item = db.prepare('SELECT * FROM menu_items WHERE id = ?').get(id);
    res.json({ item });
  })
);

router.delete(
  '/admin/menu-items/:id',
  auth.requireAdmin,
  asyncRoute((req, res) => {
    const db = getDb();
    const id = v.integer(req.params.id, { field: 'Item id', min: 1, max: 1_000_000 });
    const info = db.prepare('DELETE FROM menu_items WHERE id = ?').run(id);
    if (!info.changes) return res.status(404).json({ error: 'That dish no longer exists.' });
    res.json({ deleted: id });
  })
);

router.get(
  '/admin/orders',
  auth.requireAdmin,
  asyncRoute((req, res) => {
    const db = getDb();
    const status = String(req.query.status || 'all');
    const rows =
      status === 'all'
        ? db.prepare('SELECT * FROM orders ORDER BY id DESC LIMIT 200').all()
        : db
            .prepare('SELECT * FROM orders WHERE status = ? ORDER BY id DESC LIMIT 200')
            .all(status);
    const linesStmt = db.prepare('SELECT * FROM order_items WHERE order_id = ?');
    res.json({
      orders: rows.map((order) => ({ ...order, items: linesStmt.all(order.id) }))
    });
  })
);

router.patch(
  '/admin/orders/:id',
  auth.requireAdmin,
  asyncRoute((req, res) => {
    const db = getDb();
    const id = v.integer(req.params.id, { field: 'Order id', min: 1, max: 1_000_000 });
    const status = v.oneOf((req.body || {}).status, ORDER_STATUSES, { field: 'Status' });
    const info = db.prepare("UPDATE orders SET status = ? WHERE id = ?").run(status, id);
    if (!info.changes) return res.status(404).json({ error: 'Order not found.' });
    res.json({ order: db.prepare('SELECT * FROM orders WHERE id = ?').get(id) });
  })
);

router.get(
  '/admin/reservations',
  auth.requireAdmin,
  asyncRoute((req, res) => {
    const db = getDb();
    const status = String(req.query.status || 'all');
    const rows =
      status === 'all'
        ? db.prepare('SELECT * FROM reservations ORDER BY date DESC, time DESC LIMIT 200').all()
        : db
            .prepare('SELECT * FROM reservations WHERE status = ? ORDER BY date DESC, time DESC LIMIT 200')
            .all(status);
    res.json({ reservations: rows });
  })
);

router.patch(
  '/admin/reservations/:id',
  auth.requireAdmin,
  asyncRoute((req, res) => {
    const db = getDb();
    const id = v.integer(req.params.id, { field: 'Reservation id', min: 1, max: 1_000_000 });
    const status = v.oneOf((req.body || {}).status, RESERVATION_STATUSES, { field: 'Status' });
    const info = db.prepare('UPDATE reservations SET status = ? WHERE id = ?').run(status, id);
    if (!info.changes) return res.status(404).json({ error: 'Reservation not found.' });
    res.json({ reservation: db.prepare('SELECT * FROM reservations WHERE id = ?').get(id) });
  })
);

router.get(
  '/admin/messages',
  auth.requireAdmin,
  asyncRoute((req, res) => {
    res.json({
      messages: getDb().prepare('SELECT * FROM messages ORDER BY id DESC LIMIT 200').all()
    });
  })
);

router.patch(
  '/admin/messages/:id',
  auth.requireAdmin,
  asyncRoute((req, res) => {
    const db = getDb();
    const id = v.integer(req.params.id, { field: 'Message id', min: 1, max: 1_000_000 });
    const isRead = (req.body || {}).is_read ? 1 : 0;
    const info = db.prepare('UPDATE messages SET is_read = ? WHERE id = ?').run(isRead, id);
    if (!info.changes) return res.status(404).json({ error: 'Message not found.' });
    res.json({ message: db.prepare('SELECT * FROM messages WHERE id = ?').get(id) });
  })
);

module.exports = router;
