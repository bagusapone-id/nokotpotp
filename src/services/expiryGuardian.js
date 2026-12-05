'use strict';

const { db } = require('../config/firebase');
const { retryTransaction } = require('../utils/retryTransaction');
const { refundOrderBalance } = require('./balanceService');

const EXPIRY_BATCH_SIZE = 100;

async function processExpiredOrder(orderId, order) {
  const orderRef = db.ref(`orders/${orderId}`);
  const claim = await orderRef.transaction(current => {
    if (!current || !['WAITING_OTP', 'OTP_REQUESTED', 'EXPIRED'].includes(current.status)) return;
    if (Number(current.expires_at) > Date.now() ||
        (current.otp_code && current.otp_code.length > 0)) return;
    current.status = 'EXPIRED';
    return current;
  });
  if (!claim.committed) {
    const currentOrder = claim.snapshot.val();
    if (!currentOrder || !['WAITING_OTP', 'OTP_REQUESTED', 'EXPIRED'].includes(currentOrder.status) ||
        (currentOrder.otp_code && currentOrder.otp_code.length > 0)) {
      await db.ref(`order_expirations/${orderId}`).remove();
      return false;
    }
    if (Number(currentOrder.expires_at) > Date.now()) {
      await db.ref(`order_expirations/${orderId}`).set({ expires_at: currentOrder.expires_at });
      return false;
    }
    if (currentOrder.status !== 'EXPIRED') return false;
  }

  const currentOrder = claim.snapshot.val() || order;
  await retryTransaction(async () => {
    // Release stock back to AVAILABLE + update count
    if (currentOrder.stock_key) {
      await db.ref(`phone_stocks/${currentOrder.stock_key}/status`).set('AVAILABLE');
      if (currentOrder.country_key) {
        const countRef = db.ref(`phone_stock_counts/${currentOrder.country_key}`);
        await countRef.transaction(current => {
          const c = Number.isSafeInteger(Number(current)) ? Number(current) : 0;
          return c + 1;
        });
      }
    }

    if (currentOrder.price && currentOrder.user_id) {
      const userRef = db.ref(`users/${currentOrder.user_id}`);
      const refundResult = await userRef.transaction(user => {
        if (user === null) return null;
        if (!user || typeof user !== 'object' || Array.isArray(user)) return;
        refundOrderBalance(user, orderId, currentOrder);
        return user;
      });
      if (!refundResult.snapshot.child(`order_refunds/${orderId}`).exists()) {
        throw new Error(`Could not refund expired order ${orderId}`);
      }
    }
    await orderRef.update({ is_refunded: true });
  });
  await db.ref(`order_expirations/${orderId}`).remove();
  return true;
}

async function runGuardianTick() {
  const now = Date.now();
  try {
    const snap = await db.ref('order_expirations')
      .orderByChild('expires_at')
      .endAt(now)
      .limitToFirst(EXPIRY_BATCH_SIZE)
      .once('value');
    if (!snap.exists()) return 0;

    const tasks = [];
    snap.forEach((child) => {
      tasks.push((async () => {
        const orderSnap = await db.ref(`orders/${child.key}`).once('value');
        const orderData = orderSnap.val();
        if (!orderData) {
          await db.ref(`order_expirations/${child.key}`).remove();
          return false;
        }
        return processExpiredOrder(child.key, orderData);
      })().catch(err => {
        console.error('[ExpiryGuardian] Failed to process expired order:', {
          order_id: child.key,
          error: err.message,
        });
        return false;
      }));
    });

    if (tasks.length > 0) {
      console.log(`[ExpiryGuardian] Processing ${tasks.length} expired order(s)...`);
      const results = await Promise.all(tasks);
      return results.filter(Boolean).length;
    }
    return 0;
  } catch (err) {
    console.error('[ExpiryGuardian] Tick error:', err.message);
    throw err;
  }
}

module.exports = { processExpiredOrder, runGuardianTick };
