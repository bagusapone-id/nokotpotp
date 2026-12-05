'use strict';

const { db } = require('../config/firebase');
const { normalizePhoneNumber, phoneNumberIndexKey } = require('../utils/phoneStockIndex');

async function adjustAvailableCount(countryKey, delta) {
  if (!delta) return;
  const countRef = db.ref(`phone_stock_counts/${countryKey}`);
  const result = await countRef.transaction(current => {
    if (current === null && delta < 0) return null; // sudah 0, tidak perlu dikurangi
    const count = (Number.isSafeInteger(current) && current >= 0) ? current : 0;
    const next = count + delta;
    if (next < 0) return null; // set null = hapus node kalau 0
    return next || null;
  });
  if (!result.committed) {
    // Kalau tidak committed tapi count sudah 0 atau null, itu ok
    const val = result.snapshot.val();
    if (val === null || val === 0) return;
    throw new Error(`Could not update available stock count for ${countryKey}`);
  }
}

async function addAvailableStocks(records) {
  const accepted = [];
  const duplicateNumbers = [];

  for (const record of records) {
    const number = normalizePhoneNumber(record.number);
    if (!number) continue;

    const numberKey = phoneNumberIndexKey(number);
    const numberRef = db.ref(`phone_stock_numbers/${numberKey}`);
    const claim = await numberRef.transaction(current => {
      if (current === null) return record.stockId;
      return;
    });
    if (!claim.committed) {
      duplicateNumbers.push(number);
      continue;
    }
    accepted.push({ ...record, number, numberKey });
  }

  if (!accepted.length) return { accepted: [], duplicateNumbers };

  const updates = {};
  const countsByCountry = {};
  accepted.forEach(({ stockId, countryKey, number, numberKey }) => {
    updates[`phone_stocks/${stockId}`] = {
      country_key: countryKey,
      number,
      status: 'AVAILABLE',
    };
    updates[`phone_stock_available/${countryKey}/${stockId}`] = true;
    countsByCountry[countryKey] = (countsByCountry[countryKey] || 0) + 1;
  });

  let stockRecordsWritten = false;
  const updatedCounts = [];
  try {
    await db.ref('/').update(updates);
    stockRecordsWritten = true;
    for (const [countryKey, count] of Object.entries(countsByCountry)) {
      await adjustAvailableCount(countryKey, count);
      updatedCounts.push([countryKey, count]);
    }
  } catch (error) {
    try {
      if (stockRecordsWritten) {
        const rollback = {};
        accepted.forEach(({ countryKey, stockId }) => {
          rollback[`phone_stocks/${stockId}`] = null;
          rollback[`phone_stock_available/${countryKey}/${stockId}`] = null;
        });
        await db.ref('/').update(rollback);
      }
      for (const [countryKey, count] of updatedCounts) {
        await adjustAvailableCount(countryKey, -count);
      }
      await Promise.all(accepted.map(({ numberKey, stockId }) =>
        db.ref(`phone_stock_numbers/${numberKey}`).transaction(current =>
          current === stockId ? null : undefined
        )
      ));
    } catch (rollbackError) {
      console.error('[stockService] Failed to roll back stock insertion:', rollbackError.message);
    }
    throw error;
  }

  return { accepted, duplicateNumbers };
}

async function reserveAvailableStock(countryKey, purchaseId, attempts = 20) {
  if (typeof purchaseId !== 'string' || !purchaseId) {
    throw new Error('A purchase ID is required to reserve stock.');
  }
  for (let attempt = 0; attempt < attempts; attempt++) {
    const candidates = await db.ref(`phone_stock_available/${countryKey}`)
      .orderByKey()
      .limitToFirst(1)
      .once('value');
    let stockId = null;
    candidates.forEach(child => { stockId = child.key; });
    if (!stockId) {
      if (attempt > 0) console.warn(`[stockService] reserveAvailableStock: no more candidates after ${attempt} attempts for ${countryKey}`);
      return null;
    }

    const stockRef = db.ref(`phone_stocks/${stockId}`);
    const stockSnap = await stockRef.once('value');
    const stock = stockSnap.val();
    if (!stock || stock.country_key !== countryKey || stock.status !== 'AVAILABLE') {
      console.warn(`[stockService] Skipping stale index entry stockId=${stockId} status=${stock?.status} for ${countryKey}`);
      await db.ref(`phone_stock_available/${countryKey}/${stockId}`).remove();
      continue;
    }

    const statusResult = await stockRef.transaction(current => {
      if (current === null) return; // Firebase first-pass null — retry otomatis
      if (current.country_key !== countryKey || current.status !== 'AVAILABLE') return; // abort — stale
      return { ...current, status: 'LOCKED', locked_purchase_id: purchaseId };
    });
    if (!statusResult.committed) {
      // Hanya hapus dari index kalau memang stale (bukan karena null first-pass)
      const snap = statusResult.snapshot.val();
      if (snap && snap.status !== 'AVAILABLE') {
        await db.ref(`phone_stock_available/${countryKey}/${stockId}`).remove();
      }
      continue;
    }

    try {
      await db.ref(`phone_stock_available/${countryKey}/${stockId}`).remove();
      await adjustAvailableCount(countryKey, -1);
    } catch (error) {
      try {
        await releaseStock(stockId);
      } catch (releaseError) {
        console.error('[stockService] Failed to release stock after reservation error:', {
          stock_id: stockId,
          error: releaseError.message,
        });
      }
      throw error;
    }
    return { stockId, stock: { ...stock, status: 'LOCKED' } };
  }

  return null;
}

async function releaseStock(stockId) {
  const stockRef = db.ref(`phone_stocks/${stockId}`);
  const stockSnap = await stockRef.once('value');
  const stock = stockSnap.val();
  if (!stock || typeof stock.country_key !== 'string') return false;

  const indexRef = db.ref(`phone_stock_available/${stock.country_key}/${stockId}`);
  const statusResult = await stockRef.transaction(current => {
    if (current === null) return; // Firebase first-pass — retry
    if (current.status !== 'LOCKED') return; // abort
    return { ...current, status: 'AVAILABLE' };
  });
  const currentStock = statusResult.snapshot.val();
  if (!statusResult.committed && (!currentStock || currentStock.status !== 'AVAILABLE')) return false;

  let indexCreated = false;
  const indexResult = await indexRef.transaction(current => {
    if (current === null) {
      indexCreated = true;
      return true;
    }
    return;
  });
  if (indexResult.committed && indexCreated) {
    await adjustAvailableCount(stock.country_key, 1);
  }
  if (stock.locked_purchase_id) {
    await stockRef.child('locked_purchase_id').transaction(current =>
      current === stock.locked_purchase_id ? null : undefined
    );
  }
  return statusResult.committed || (indexResult.committed && indexCreated);
}

async function burnStock(stockId) {
  const stockRef = db.ref(`phone_stocks/${stockId}`);
  const stockSnap = await stockRef.once('value');
  const stock = stockSnap.val();
  if (!stock) return false;

  const result = await stockRef.transaction(current => {
    if (current === null) return; // Firebase first-pass — retry
    if (current.status !== 'LOCKED') return; // abort
    const burnedStock = { ...current, status: 'BURNED' };
    delete burnedStock.locked_purchase_id;
    return burnedStock;
  });
  const currentStock = result.snapshot.val();
  if (result.committed || (currentStock && currentStock.status === 'BURNED')) {
    await db.ref(`phone_stock_available/${stock.country_key}/${stockId}`).remove();
  }
  return result.committed;
}

async function removeStock(stockId) {
  const stockRef = db.ref(`phone_stocks/${stockId}`);

  // Cek status dulu sebelum hapus
  const snap = await stockRef.once('value');
  if (!snap.exists()) return null;
  const stock = snap.val();
  if (stock.status === 'LOCKED') return null;

  // Hapus langsung — tidak pakai transaction karena Firebase RTDB
  // transaction(return null) tidak commit kalau node sudah ada
  await stockRef.remove();

  const numberKey = phoneNumberIndexKey(stock.number);
  await db.ref(`phone_stock_numbers/${numberKey}`).transaction(current =>
    current === stockId ? null : undefined
  );
  if (stock.status === 'AVAILABLE') {
    await adjustAvailableCount(stock.country_key, -1);
  }
  return stock;
}

async function getAvailableStockCounts() {
  const snapshot = await db.ref('phone_stock_counts').once('value');
  return snapshot.val() || {};
}

module.exports = {
  addAvailableStocks,
  burnStock,
  getAvailableStockCounts,
  normalizePhoneNumber,
  phoneNumberIndexKey,
  releaseStock,
  removeStock,
  reserveAvailableStock,
};
