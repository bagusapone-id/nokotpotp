'use strict';

const { getApps } = require('firebase-admin/app');
const { db } = require('../src/config/firebase');
const { normalizePhoneNumber, phoneNumberIndexKey } = require('../src/services/stockService');
const { getWithdrawalIndexKey, toWithdrawalIndexEntry } = require('../src/services/withdrawalIndexService');

const BATCH_SIZE = 400;
const APPLY = process.argv.includes('--apply');

async function readStockIndexes() {
  const [stocksSnap, availableSnap, numbersSnap, countsSnap] = await Promise.all([
    db.ref('phone_stocks').once('value'),
    db.ref('phone_stock_available').once('value'),
    db.ref('phone_stock_numbers').once('value'),
    db.ref('phone_stock_counts').once('value'),
  ]);
  const updates = {};
  const numberOwners = new Map();
  const duplicateNumbers = [];
  const counts = {};
  let stockCount = 0;
  let availableCount = 0;

  stocksSnap.forEach(stockSnap => {
    const stock = stockSnap.val();
    if (!stock || typeof stock.country_key !== 'string' || typeof stock.number !== 'string') return;
    stockCount++;
    const number = normalizePhoneNumber(stock.number);
    if (number) {
      const numberKey = phoneNumberIndexKey(number);
      const owner = numberOwners.get(numberKey);
      if (owner && owner.stockId !== stockSnap.key) {
        duplicateNumbers.push({ number, stock_ids: [owner.stockId, stockSnap.key] });
      } else {
        numberOwners.set(numberKey, { stockId: stockSnap.key });
        updates[`phone_stock_numbers/${numberKey}`] = stockSnap.key;
      }
    }

    if (stock.status === 'AVAILABLE') {
      updates[`phone_stock_available/${stock.country_key}/${stockSnap.key}`] = true;
      counts[stock.country_key] = (counts[stock.country_key] || 0) + 1;
      availableCount++;
    }
  });

  availableSnap.forEach(countrySnap => {
    countrySnap.forEach(stockSnap => {
      const expectedPath = `phone_stock_available/${countrySnap.key}/${stockSnap.key}`;
      if (updates[expectedPath] === undefined) updates[expectedPath] = null;
    });
  });
  numbersSnap.forEach(numberSnap => {
    const expectedStockId = numberOwners.get(numberSnap.key);
    if (!expectedStockId) updates[`phone_stock_numbers/${numberSnap.key}`] = null;
  });
  countsSnap.forEach(countrySnap => {
    if (counts[countrySnap.key] === undefined) updates[`phone_stock_counts/${countrySnap.key}`] = null;
  });
  for (const [countryKey, count] of Object.entries(counts)) {
    updates[`phone_stock_counts/${countryKey}`] = count;
  }

  return { updates, duplicateNumbers, stockCount, availableCount, counts };
}

async function readWithdrawalIndexes() {
  const [requestsSnap, indexesSnap] = await Promise.all([
    db.ref('withdrawal_requests').once('value'),
    db.ref('withdrawal_admin_index').once('value'),
  ]);
  const updates = {};
  const expectedKeys = new Set();
  let requestCount = 0;

  requestsSnap.forEach(userSnap => {
    const uid = userSnap.key;
    userSnap.forEach(requestSnap => {
      const request = requestSnap.val();
      if (!request || typeof request !== 'object') return;
      const indexKey = getWithdrawalIndexKey(uid, requestSnap.key);
      expectedKeys.add(indexKey);
      updates[`withdrawal_admin_index/${indexKey}`] =
        toWithdrawalIndexEntry(uid, requestSnap.key, request);
      requestCount++;
    });
  });

  indexesSnap.forEach(indexSnap => {
    if (!expectedKeys.has(indexSnap.key)) {
      updates[`withdrawal_admin_index/${indexSnap.key}`] = null;
    }
  });
  return { updates, requestCount };
}

async function readOrderExpiryIndexes() {
  const [ordersSnap, existingExpirationsSnap] = await Promise.all([
    db.ref('orders').once('value'),
    db.ref('order_expirations').once('value'),
  ]);
  const updates = {};
  const expectedOrderIds = new Set();
  let activeCount = 0;
  ordersSnap.forEach(orderSnap => {
    const order = orderSnap.val();
    if (!order || !['WAITING_OTP', 'OTP_REQUESTED'].includes(order.status) ||
        (order.otp_code && order.otp_code.length > 0) ||
        !Number.isFinite(Number(order.expires_at))) return;
    expectedOrderIds.add(orderSnap.key);
    updates[`order_expirations/${orderSnap.key}`] = { expires_at: Number(order.expires_at) };
    activeCount++;
  });
  existingExpirationsSnap.forEach(expirationSnap => {
    if (!expectedOrderIds.has(expirationSnap.key)) {
      updates[`order_expirations/${expirationSnap.key}`] = null;
    }
  });
  return { updates, activeCount };
}

async function writeBatches(updates) {
  const entries = Object.entries(updates);
  for (let offset = 0; offset < entries.length; offset += BATCH_SIZE) {
    const batch = Object.fromEntries(entries.slice(offset, offset + BATCH_SIZE));
    await db.ref('/').update(batch);
  }
}

async function migrateOperationalIndexes() {
  const [stockIndexes, withdrawalIndexes, expiryIndexes] = await Promise.all([
    readStockIndexes(),
    readWithdrawalIndexes(),
    readOrderExpiryIndexes(),
  ]);
  if (stockIndexes.duplicateNumbers.length) {
    console.error('[operational index migration] Duplicate stock numbers must be resolved first:');
    console.error(JSON.stringify(stockIndexes.duplicateNumbers.slice(0, 20), null, 2));
    process.exitCode = 1;
    return;
  }

  const updates = {
    ...stockIndexes.updates,
    ...withdrawalIndexes.updates,
    ...expiryIndexes.updates,
  };
  console.log(
    `[operational index migration] Stocks=${stockIndexes.stockCount}, available=${stockIndexes.availableCount}, ` +
    `countries=${Object.keys(stockIndexes.counts).length}, withdrawals=${withdrawalIndexes.requestCount}, ` +
    `expiring_orders=${expiryIndexes.activeCount}, ` +
    `updates=${Object.keys(updates).length}, mode=${APPLY ? 'apply' : 'dry-run'}.`
  );
  if (!APPLY) {
    console.log('[operational index migration] No data was changed. Pass --apply to write indexes.');
    return;
  }
  await writeBatches(updates);
  console.log('[operational index migration] Completed.');
}

migrateOperationalIndexes()
  .catch(err => {
    console.error('[operational index migration] Failed:', err.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await Promise.all(getApps().map(app => app.delete()));
  });
