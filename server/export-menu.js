'use strict';

const { getDb } = require('./db');
const { exportMenuJson, seedDatabase } = require('./seed');

const db = getDb();
seedDatabase(db);
console.log('Wrote', exportMenuJson(db));
