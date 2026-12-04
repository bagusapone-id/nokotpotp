'use strict';

const crypto = require('crypto');
const { db } = require('../config/firebase');
const { getBalanceBuckets, refundOrderBalance, spendBalance } = require('./balanceService');
const { releaseStock, reserveAvailableStock } = require('./stockService');

class PurchaseError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

function generateOrderId() {
  const now = new Date();
  const dateStr = now.toISOString().slice(0, 10).replace(/-/g, '');
  const rand = crypto.randomBytes(8).toString('hex').toUpperCase();
  return `ORD-${dateStr}-${rand}`;
}

async function ensureUserRecord(uid, username) {
  const cleanUsername = String(username || uid).trim();
  await db.ref(`users/${uid}`).transaction(user => {
    if (user !== null) return;
    return {
      username: cleanUsername,
      username_lower: String(cleanUsername).trim().toLowerCase(),
      created_at: Date.now(),
      balance: 0,
      withdrawable_balance: 0,
    };
  });
}

async function findExistingPurchase(requestRef) {
  const requestSnap = await requestRef.once('value');
  const request = requestSnap.val();
  if (!request) return null;
  const orderSnap = await db.ref(`orders/${request.order_id}`).once('value');
  const order = orderSnap.val();
  if (request.status !== 'COMPLETED' &&
      (!order || order.user_id !== request.user_id)) {
    throw new PurchaseError('PURCHASE_IN_PROGRESS', 'Pembelian ini sedang diproses. Tunggu sebentar lalu periksa order aktif.');
  }
  if (!order || order.user_id !== request.user_id) {
    throw new Error(`Completed purchase request ${request.order_id} has no matching order.`);
  }
  const result = {
    orderId: request.order_id,
    phoneNumber: order.phone_number,
    expiresAt: order.expires_at,
    countryName: order.country_name,
  };
  if (request.status !== 'COMPLETED') {
    await requestRef.update({ status: 'COMPLETED', completed_at: Date.now(), result });
  }
  await db.ref(`users/${request.user_id}/purchase_debits/${request.order_id}`).remove();
  if (!['WAITING_OTP', 'OTP_REQUESTED'].includes(order.status)) {
    throw new PurchaseError('PURCHASE_ALREADY_PROCESSED', 'Pembelian ini sudah diproses. Periksa riwayat order.');
  }
  return result;
}

async function refundFailedPurchase(uid, orderId, order) {
  const userRef = db.ref(`users/${uid}`);
  const result = await userRef.transaction(user => {
    if (!user || typeof user !== 'object' || Array.isArray(user)) return;
    refundOrderBalance(user, orderId, order);
    if (user.purchase_debits) delete user.purchase_debits[orderId];
    return user;
  });
  if (!result.snapshot.child(`order_refunds/${orderId}`).exists()) {
    throw new Error(`Could not compensate failed purchase ${orderId}`);
  }
}

async function purchase(uid, username, countryKey, requestId) {
  if (typeof requestId !== 'string' || !/^[A-Za-z0-9_-]{8,100}$/.test(requestId)) {
    throw new PurchaseError('INVALID_REQUEST_ID', 'ID permintaan pembelian tidak valid.');
  }

  const requestRef = db.ref(`purchase_requests/${uid}_${requestId}`);
  const existing = await findExistingPurchase(requestRef);
  if (existing) return existing;

  const orderId = generateOrderId();
  const claimResult = await requestRef.transaction(current => {
    if (current !== null) return;
    return {
      user_id: uid,
      order_id: orderId,
      country_key: countryKey,
      status: 'PROCESSING',
      created_at: Date.now(),
    };
  });
  if (!claimResult.committed) {
    const priorPurchase = await findExistingPurchase(requestRef);
    if (priorPurchase) return priorPurchase;
    throw new PurchaseError('PURCHASE_IN_PROGRESS', 'Pembelian ini sedang diproses. Tunggu sebentar lalu periksa order aktif.');
  }

  let reservedStock = null;
  let debitBreakdown = null;
  let orderPersisted = false;
  let country = null;
  let price = 0;
  const createdAt = Date.now();
  const expiresAt = createdAt + 900000;

  try {
    await ensureUserRecord(uid, username);

    const countrySnap = await db.ref(`countries/${countryKey}`).once('value');
    if (!countrySnap.exists()) {
      throw new PurchaseError('INVALID_COUNTRY', 'Negara tidak ditemukan.');
    }
    country = countrySnap.val();
    price = Number(country.price);
    if (!Number.isSafeInteger(price) || price <= 0) {
      throw new Error(`Country ${countryKey} has an invalid price.`);
    }
    if (country.offline === true) {
      throw new PurchaseError(
        'COUNTRY_OFFLINE',
        country.offline_reason || 'Stok sedang tidak tersedia sementara.'
      );
    }

    await requestRef.update({ country_key: countryKey, price });
    reservedStock = await reserveAvailableStock(countryKey, orderId);
    if (!reservedStock) {
      // Log untuk debug: cek apakah phone_stock_counts off-sync
      try {
        const [countSnap, availSnap] = await Promise.all([
          db.ref(`phone_stock_counts/${countryKey}`).once('value'),
          db.ref(`phone_stock_available/${countryKey}`).limitToFirst(5).once('value'),
        ]);
        console.error(`[purchaseService] OUT_OF_STOCK country=${countryKey} uid=${uid} count_node=${countSnap.val()} available_entries=${availSnap.numChildren()}`);
        // Jika count_node > 0 tapi available_entries = 0, berarti off-sync — reset count
        if (Number(countSnap.val()) > 0 && availSnap.numChildren() === 0) {
          await db.ref(`phone_stock_counts/${countryKey}`).set(null);
          console.warn(`[purchaseService] Reset off-sync stock count for ${countryKey}`);
        }
      } catch (logErr) {
        console.error('[purchaseService] Failed to log OUT_OF_STOCK details:', logErr.message);
      }
      throw new PurchaseError('OUT_OF_STOCK', 'Stok habis untuk negara ini.');
    }

    const userRef = db.ref(`users/${uid}`);
    const debitResult = await userRef.transaction(user => {
      if (!user || typeof user !== 'object' || Array.isArray(user)) return;
      if (!user.purchase_debits || typeof user.purchase_debits !== 'object' ||
          Array.isArray(user.purchase_debits)) {
        user.purchase_debits = {};
      }
      if (user.purchase_debits[orderId]) {
        return user;
      }
      if (getBalanceBuckets(user).balance < price) return;
      const spendBreakdown = spendBalance(user, price);
      if (!spendBreakdown) return;
      user.purchase_debits[orderId] = spendBreakdown;
      return user;
    });

    debitBreakdown = debitResult.committed
      ? debitResult.snapshot.child(`purchase_debits/${orderId}`).val()
      : null;
    if (!debitResult.committed || !debitBreakdown) {
      const actualBalance = debitResult.snapshot.exists()
        ? getBalanceBuckets(debitResult.snapshot.val()).balance
        : 0;
      throw new PurchaseError(
        'INSUFFICIENT_BALANCE',
        `Saldo tidak mencukupi. Saldo: Rp ${actualBalance.toLocaleString('id-ID')}, Harga: Rp ${price.toLocaleString('id-ID')}.`
      );
    }

    const order = {
      user_id: uid,
      username: username || uid,
      country_key: countryKey,
      country_name: country.country_name,
      phone_number: reservedStock.stock.number,
      stock_key: reservedStock.stockId,
      status: 'WAITING_OTP',
      otp_code: '',
      resend_count: 0,
      created_at: createdAt,
      expires_at: expiresAt,
      is_refunded: false,
      price,
      withdrawable_spent: debitBreakdown.withdrawable_spent,
      bonus_spent: debitBreakdown.bonus_spent,
    };

    await db.ref('/').update({
      [`orders/${orderId}`]: order,
      [`order_expirations/${orderId}`]: { expires_at: expiresAt },
    });
    orderPersisted = true;
    const result = { orderId, phoneNumber: order.phone_number, expiresAt, countryName: order.country_name };
    await requestRef.update({ status: 'COMPLETED', completed_at: Date.now(), result });
    await userRef.child(`purchase_debits/${orderId}`).remove();
    return result;
  } catch (error) {
    if (!orderPersisted) {
      try {
        const orderSnap = await db.ref(`orders/${orderId}`).once('value');
        orderPersisted = orderSnap.exists();
      } catch (lookupError) {
        orderPersisted = true;
        console.error('[purchaseService] Could not verify persisted order after checkout error:', {
          order_id: orderId,
          error: lookupError.message,
        });
      }
    }
    if (!orderPersisted) {
      let compensationSucceeded = true;
      if (!debitBreakdown) {
        try {
          const debitSnap = await db.ref(`users/${uid}/purchase_debits/${orderId}`).once('value');
          debitBreakdown = debitSnap.val();
        } catch (lookupError) {
          compensationSucceeded = false;
          console.error('[purchaseService] Could not verify purchase debit after checkout error:', {
            order_id: orderId,
            error: lookupError.message,
          });
        }
      }
      if (debitBreakdown) {
        const orderForRefund = {
          price,
          withdrawable_spent: debitBreakdown.withdrawable_spent,
          bonus_spent: debitBreakdown.bonus_spent,
        };
        try {
          await refundFailedPurchase(uid, orderId, orderForRefund);
        } catch (compensationError) {
          compensationSucceeded = false;
          console.error('[purchaseService] Failed to compensate purchase:', {
            order_id: orderId,
            error: compensationError.message,
          });
        }
      }
      if (reservedStock && compensationSucceeded) {
        try {
          await releaseStock(reservedStock.stockId);
        } catch (releaseError) {
          compensationSucceeded = false;
          console.error('[purchaseService] Failed to release reserved stock:', {
            stock_id: reservedStock.stockId,
            error: releaseError.message,
          });
        }
      }
      if (compensationSucceeded) {
        try {
          await requestRef.remove();
        } catch (requestError) {
          console.error('[purchaseService] Failed to clear purchase request:', {
            request_id: requestId,
            error: requestError.message,
          });
        }
      }
    }
    throw error;
  }
}

async function recoverPurchaseRequest(requestSnap) {
  const request = requestSnap.val();
  if (!request || request.status !== 'PROCESSING') return false;
  const orderId = request.order_id;
  const requestRef = requestSnap.ref;
  const orderSnap = await db.ref(`orders/${orderId}`).once('value');
  const order = orderSnap.val();
  if (order && order.user_id === request.user_id) {
    await requestRef.update({
      status: 'COMPLETED',
      completed_at: Date.now(),
      result: {
        orderId,
        phoneNumber: order.phone_number,
        expiresAt: order.expires_at,
        countryName: order.country_name,
      },
    });
    await db.ref(`users/${request.user_id}/purchase_debits/${orderId}`).remove();
    return true;
  }

  const lockedStocks = await db.ref('phone_stocks')
    .orderByChild('locked_purchase_id')
    .equalTo(orderId)
    .once('value');
  const stockIds = [];
  lockedStocks.forEach(child => stockIds.push(child.key));
  for (const stockId of stockIds) await releaseStock(stockId);

  const userRef = db.ref(`users/${request.user_id}`);
  const refundResult = await userRef.transaction(user => {
    const breakdown = user && user.purchase_debits && user.purchase_debits[orderId];
    if (!breakdown || !user || typeof user !== 'object' || Array.isArray(user)) return;
    const price = Number(breakdown.withdrawable_spent) + Number(breakdown.bonus_spent);
    refundOrderBalance(user, orderId, { price, ...breakdown });
    delete user.purchase_debits[orderId];
    return user;
  });
  const debitStillExists = refundResult.snapshot.child(`purchase_debits/${orderId}`).exists();
  if (refundResult.snapshot.child(`order_refunds/${orderId}`).exists() || !debitStillExists) {
    await requestRef.remove();
    return true;
  }
  throw new Error(`Could not recover purchase request ${orderId}`);
}

async function recoverStalePurchaseRequests(olderThanMs = 5 * 60 * 1000, limit = 100) {
  const cutoff = Date.now() - olderThanMs;
  const snapshot = await db.ref('purchase_requests')
    .orderByChild('status')
    .equalTo('PROCESSING')
    .limitToFirst(limit)
    .once('value');
  let recovered = 0;
  const candidates = [];
  snapshot.forEach(child => {
    const request = child.val();
    if (request && Number(request.created_at) <= cutoff) candidates.push(child);
  });
  for (let offset = 0; offset < candidates.length; offset += 10) {
    const results = await Promise.all(candidates.slice(offset, offset + 10).map(async requestSnap => {
      try {
        return await recoverPurchaseRequest(requestSnap);
      } catch (error) {
        console.error('[purchaseService] Failed to recover stale purchase:', {
          request_id: requestSnap.key,
          error: error.message,
        });
        return false;
      }
    }));
    recovered += results.filter(Boolean).length;
  }
  return recovered;
}

module.exports = { purchase, PurchaseError, recoverStalePurchaseRequests };
