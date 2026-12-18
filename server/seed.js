'use strict';

/**
 * Fills the database: categories, menu items and the admin user.
 * Safe to run repeatedly - it only fills what is missing.
 *
 *   npm run seed              # fill an empty database
 *   npm run seed -- --force   # replace the menu with the shipped defaults
 */

const fs = require('node:fs');
const path = require('node:path');
const { ROOT } = require('./db');
const { hashPassword } = require('./auth');
const { CATEGORIES, ITEMS } = require('./seed-data');

const ADMIN_USERNAME = process.env.ADMIN_USERNAME || 'admin';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'FreshFoods!2026';

function seedMenu(db, force) {
  if (force) {
    db.exec('DELETE FROM menu_items');
    db.exec('DELETE FROM categories');
  }
  const existing = db.prepare('SELECT COUNT(*) AS n FROM menu_items').get().n;
  if (existing > 0) return { inserted: 0, skipped: true };

  const insertCategory = db.prepare('INSERT INTO categories (slug, name, sort_order) VALUES (?, ?, ?)');
  const insertItem = db.prepare(
    `INSERT INTO menu_items (category_id, name, description, price, image, badge, is_available, is_featured)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  );

  const ids = new Map();
  for (const category of CATEGORIES) {
    const result = insertCategory.run(category.slug, category.name, category.sort_order);
    ids.set(category.slug, Number(result.lastInsertRowid));
  }
  for (const item of ITEMS) {
    insertItem.run(
      ids.get(item.category),
      item.name,
      item.description,
      item.price,
      item.image,
      item.badge || null,
      1,
      item.is_featured ? 1 : 0
    );
  }
  return { inserted: ITEMS.length, skipped: false };
}

function seedAdmin(db) {
  const existing = db.prepare('SELECT COUNT(*) AS n FROM admin_users').get().n;
  if (existing > 0) return { created: false, username: null };
  db.prepare('INSERT INTO admin_users (username, password_hash) VALUES (?, ?)').run(
    ADMIN_USERNAME,
    hashPassword(ADMIN_PASSWORD)
  );
  return { created: true, username: ADMIN_USERNAME };
}

function buildMenuPayload(db) {
  const categories = db
    .prepare('SELECT id, slug, name, sort_order FROM categories ORDER BY sort_order, id')
    .all();
  const items = db
    .prepare(
      `SELECT id, category_id, name, description, price, image, badge, is_available, is_featured
       FROM menu_items ORDER BY category_id, id`
    )
    .all();

  return {
    updatedAt: new Date().toISOString(),
    categories: categories.map((category) => ({
      id: category.id,
      slug: category.slug,
      name: category.name,
      sort_order: category.sort_order,
      items: items
        .filter((item) => item.category_id === category.id)
        .map((item) => ({
          id: item.id,
          category_id: item.category_id,
          name: item.name,
          description: item.description,
          price: item.price,
          image: item.image,
          badge: item.badge,
          is_available: item.is_available,
          is_featured: item.is_featured
        }))
    }))
  };
}

/** Writes data/menu.json - the snapshot the front end falls back to on static hosting. */
function exportMenuJson(db) {
  const target = path.join(ROOT, 'data', 'menu.json');
  const payload = buildMenuPayload(db);

  // Keep the committed snapshot stable: only rewrite it when the menu itself
  // changed, so a plain server start never leaves the working tree dirty.
  try {
    const current = JSON.parse(fs.readFileSync(target, 'utf8'));
    if (JSON.stringify(current.categories) === JSON.stringify(payload.categories)) {
      return target;
    }
  } catch {
    /* first export */
  }

  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, JSON.stringify(payload, null, 2) + '\n');
  return target;
}

function seedDatabase(db, options = {}) {
  const menu = seedMenu(db, Boolean(options.force));
  const admin = seedAdmin(db);
  exportMenuJson(db);
  return { menu, admin };
}

if (require.main === module) {
  const { getDb } = require('./db');
  const db = getDb();
  const result = seedDatabase(db, { force: process.argv.includes('--force') });
  console.log(
    result.menu.skipped
      ? 'Menu already populated - nothing to do (use --force to reset it).'
      : `Seeded ${result.menu.inserted} menu items.`
  );
  if (result.admin.created) {
    console.log(`Created admin user "${result.admin.username}".`);
    if (!process.env.ADMIN_PASSWORD) {
      console.log('Demo password in use: FreshFoods!2026 (set ADMIN_PASSWORD to change it).');
    }
  }
  console.log('Exported data/menu.json');
}

module.exports = { seedDatabase, buildMenuPayload, exportMenuJson };
