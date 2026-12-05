'use strict';

const { db } = require('../config/firebase');
const { retryTransaction } = require('../utils/retryTransaction');
const { getBalanceBuckets, spendBalance } = require('./balanceService');

class PurchaseError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

function generateOrderId() {
  const now = new Date();
  const dateStr = now.toISOString().slice(0, 10).replace(/-/g, '');
  const rand = Math.random().toString(36).substring(2, 8).toUpperCase();
  return `ORD-${dateStr}-${rand}`;
}

async function ensureUserRecord(uid, username) {
  const snap = await db.ref(`users/${uid}`).once('value');
  if (!snap.exists()) {
    const cleanUsername = String(username || uid).trim();
    await db.ref(`users/${uid}`).set({
      username: cleanUsername,
      username_lower: cleanUsername.toLowerCase(),
      created_at: Date.now(),
      balance: 0,
      withdrawable_balance: 0,
    });
  }
}

async function purchase(uid, username, countryKey) {
  await ensureUserRecord(uid, username);

  // 1. Baca info negara
  const countrySnap = await db.ref(`countries/${countryKey}`).once('value');
  if (!countrySnap.exists()) {
    throw new PurchaseError('INVALID_COUNTRY', 'Negara tidak ditemukan.');
  }
  const country = countrySnap.val();
  const price = Number(country.price);
  if (!Number.isSafeInteger(price) || price <= 0) {
    throw new Error(`Country ${countryKey} has an invalid price.`);
  }

  // 2. Pre-check saldo menggunakan getBalanceBuckets (mencakup semua bucket)
  const userSnap = await db.ref(`users/${uid}`).once('value');
  const currentBalance = userSnap.exists() ? getBalanceBuckets(userSnap.val()).balance : 0;
  if (currentBalance < price) {
    throw new PurchaseError(
      'INSUFFICIENT_BALANCE',
      `Saldo tidak mencukupi. Saldo: Rp ${currentBalance.toLocaleString('id-ID')}, Harga: Rp ${price.toLocaleString('id-ID')}.`
    );
  }

  // 3. Cek offline
  if (country.offline === true) {
    throw new PurchaseError('COUNTRY_OFFLINE', country.offline_reason || 'Stok sedang tidak tersedia sementara.');
  }

  // 4. Cari satu stok AVAILABLE
  const stockSnap = await db.ref('phone_stocks')
    .orderByChild('country_key')
    .equalTo(countryKey)
    .once('value');

  let availableStockKey = null;
  let availableStockNumber = null;

  if (stockSnap.exists()) {
    stockSnap.forEach(child => {
      if (child.val().status === 'AVAILABLE' && availableStockKey === null) {
        availableStockKey = child.key;
        availableStockNumber = child.val().number;
      }
    });
  }

  if (!availableStockKey) {
    throw new PurchaseError('OUT_OF_STOCK', 'Stok habis untuk negara ini.');
  }

  const orderId = generateOrderId();
  const createdAt = Date.now();
  const expiresAt = createdAt + 900000; // 15 menit

  // 5. Atomic: deduct balance + lock stock + create order
  await retryTransaction(async () => {
    const userRef = db.ref(`users/${uid}`);
    let spendBreakdown = null;

    const txResult = await userRef.transaction(user => {
      if (user === null) return null; // Firebase first-pass — retry
      if (typeof user !== 'object' || Array.isArray(user)) return;
      if (getBalanceBuckets(user).balance < price) return;
      spendBreakdown = spendBalance(user, price);
      if (!spendBreakdown) return;
      return user;
    });

    if (!txResult.committed) {
      const freshSnap = await db.ref(`users/${uid}`).once('value');
      const freshBalance = freshSnap.exists() ? getBalanceBuckets(freshSnap.val()).balance : 0;
      throw new PurchaseError(
        'INSUFFICIENT_BALANCE',
        `Saldo tidak mencukupi. Saldo: Rp ${freshBalance.toLocaleString('id-ID')}, Harga: Rp ${price.toLocaleString('id-ID')}.`
      );
    }
    if (!spendBreakdown) {
      throw new Error(`Could not record balance split for order ${orderId}`);
    }

    // Lock stok
    await db.ref(`phone_stocks/${availableStockKey}/status`).set('LOCKED');

    // Update phone_stock_counts supaya realtime listener di client ter-trigger
    const countRef = db.ref(`phone_stock_counts/${countryKey}`);
    await countRef.transaction(current => {
      const c = Number.isSafeInteger(Number(current)) ? Number(current) : 0;
      const next = Math.max(0, c - 1);
      return next === 0 ? null : next;
    });

    // Buat order
    await db.ref(`orders/${orderId}`).set({
      user_id: uid,
      username: username || uid,
      country_key: countryKey,
      country_name: country.country_name,
      phone_number: availableStockNumber,
      stock_key: availableStockKey,
      status: 'WAITING_OTP',
      otp_code: '',
      resend_count: 0,
      created_at: createdAt,
      expires_at: expiresAt,
      is_refunded: false,
      price,
      withdrawable_spent: spendBreakdown.withdrawable_spent,
      bonus_spent: spendBreakdown.bonus_spent,
      referral_spent: spendBreakdown.referral_spent || 0,
    });
  });

  return { orderId, phoneNumber: availableStockNumber, expiresAt, countryName: country.country_name };
}

module.exports = { purchase, PurchaseError };
