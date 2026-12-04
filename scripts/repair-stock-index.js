'use strict';
/**
 * repair-stock-index.js
 * Scan semua phone_stocks, rebuild phone_stock_available + phone_stock_counts
 * dari ground truth (phone_stocks).
 *
 * Jalankan: node scripts/repair-stock-index.js
 */

require('dotenv').config();
const admin = require('firebase-admin');
const path = require('path');

let credential;
const saPath = process.env.FIREBASE_SERVICE_ACCOUNT_PATH;
if (saPath) {
  credential = admin.credential.cert(require(saPath.replace(/'/g, '')));
} else {
  credential = admin.credential.cert({
    projectId: process.env.FIREBASE_PROJECT_ID,
    clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
    privateKey: process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n'),
  });
}

admin.initializeApp({
  credential,
  databaseURL: process.env.FIREBASE_DATABASE_URL,
});

const db = admin.database();

async function main() {
  console.log('🔍 Scanning phone_stocks...');

  const snap = await db.ref('phone_stocks').once('value');
  const stocks = snap.val() || {};

  // Count AVAILABLE per country
  const availableByCountry = {}; // countryKey -> { stockId: true }
  const countsByCountry = {};    // countryKey -> number

  let total = 0, available = 0, locked = 0, burned = 0;

  for (const [stockId, stock] of Object.entries(stocks)) {
    total++;
    if (!stock || typeof stock.country_key !== 'string') continue;

    const ck = stock.country_key;
    if (stock.status === 'AVAILABLE') {
      available++;
      if (!availableByCountry[ck]) availableByCountry[ck] = {};
      availableByCountry[ck][stockId] = true;
      countsByCountry[ck] = (countsByCountry[ck] || 0) + 1;
    } else if (stock.status === 'LOCKED') {
      locked++;
    } else if (stock.status === 'BURNED') {
      burned++;
    }
  }

  console.log(`📊 Total stocks: ${total} | AVAILABLE: ${available} | LOCKED: ${locked} | BURNED: ${burned}`);
  console.log('📦 Available by country:', countsByCountry);

  // Wipe existing phone_stock_available + phone_stock_counts lalu rebuild
  console.log('\n🔧 Rebuilding phone_stock_available...');
  await db.ref('phone_stock_available').set(
    Object.keys(availableByCountry).length > 0 ? availableByCountry : null
  );

  console.log('🔧 Rebuilding phone_stock_counts...');
  await db.ref('phone_stock_counts').set(
    Object.keys(countsByCountry).length > 0 ? countsByCountry : null
  );

  console.log('\n✅ Repair selesai!');
  console.log('phone_stock_counts:', countsByCountry);

  process.exit(0);
}

main().catch(err => {
  console.error('❌ Error:', err.message);
  process.exit(1);
});
