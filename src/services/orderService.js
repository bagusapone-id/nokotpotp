const { db } = require('../config/firebase');
const { retryTransaction } = require('../utils/retryTransaction');
const { sendNotification } = require('./telegramService');
const { burnStock } = require('./stockService');
const { claimResend } = require('../utils/resendPolicy');

class OrderError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

/**
 * Validate OTP code: must be 4-8 digits only.
 */
function validateOtp(otp) {
  return /^\d{4,8}$/.test(otp);
}

/**
 * Request OTP for an order.
 * Updates status to OTP_REQUESTED and sends Telegram notification.
 */
async function requestOtp(orderId, uid) {
  const orderRef = db.ref(`orders/${orderId}`);
  const now = Date.now();
  const result = await orderRef.transaction(order => {
    if (!order || order.user_id !== uid || order.status !== 'WAITING_OTP') return;
    order.status = 'OTP_REQUESTED';
    order.otp_requested_at = now;
    return order;
  });
  if (!result.committed) {
    const order = result.snapshot.val();
    if (!order) throw new OrderError('NOT_FOUND', 'Order tidak ditemukan.');
    if (order.user_id !== uid) throw new OrderError('FORBIDDEN', 'Akses ditolak.');
    throw new OrderError('INVALID_STATUS', 'Status order tidak valid untuk aksi ini.');
  }
  const order = result.snapshot.val();

  // Send Telegram notification (non-blocking on failure)
  await sendNotification('OTP_REQUESTED', {
    order_id: orderId,
    username: order.username,
    phone_number: order.phone_number,
    country_name: order.country_name,
  });
}

/**
 * Resend OTP for an order.
 * Increments resend_count then sends Telegram notification.
 */
async function resendOtp(orderId, uid) {
  const orderRef = db.ref(`orders/${orderId}`);
  const now = Date.now();
  const result = await orderRef.transaction(order => {
    const decision = claimResend(order, uid, now);
    return decision.error ? undefined : decision.order;
  });
  if (!result.committed) {
    const currentOrder = result.snapshot.val();
    const decision = claimResend(currentOrder, uid, now);
    const messages = {
      NOT_FOUND: 'Order tidak ditemukan.',
      FORBIDDEN: 'Akses ditolak.',
      INVALID_STATUS: 'Status order tidak valid untuk kirim ulang OTP.',
      RESEND_LIMIT: 'Batas kirim ulang OTP sudah tercapai.',
      RESEND_COOLDOWN: 'Tunggu sebelum mengirim ulang OTP.',
    };
    throw new OrderError(decision.error || 'INVALID_STATUS', messages[decision.error] || 'Status order tidak valid.');
  }

  const order = result.snapshot.val();

  // Send Telegram notification
  await sendNotification('RESEND_OTP', {
    order_id: orderId,
    username: order.username,
    phone_number: order.phone_number,
    country_name: order.country_name,
    resend_count: order.resend_count,
  });
}

/**
 * Submit OTP code for an order (admin action).
 * Validates and writes otp_code to Firebase.
 */
async function submitOtp(orderId, otpCode) {
  if (!validateOtp(otpCode)) {
    throw new OrderError('INVALID_OTP', 'Kode OTP harus berupa 4-8 digit angka.');
  }

  const orderRef = db.ref(`orders/${orderId}`);
  const snap = await orderRef.once('value');

  if (!snap.exists()) {
    throw new OrderError('NOT_FOUND', 'Order tidak ditemukan.');
  }

  await db.ref('/').update({
    [`orders/${orderId}/otp_code`]: otpCode,
    [`order_expirations/${orderId}`]: null,
  });
}

/**
 * Complete an order (admin action).
 * Sets status to COMPLETED and burns the phone stock.
 */
async function completeOrder(orderId) {
  const orderRef = db.ref(`orders/${orderId}`);
  const snap = await orderRef.once('value');

  if (!snap.exists()) {
    throw new OrderError('NOT_FOUND', 'Order tidak ditemukan.');
  }

  const order = snap.val();

  if (order.status === 'COMPLETED') {
    throw new OrderError('ALREADY_COMPLETED', 'Order sudah selesai sebelumnya.');
  }

  await db.ref('/').update({
    [`orders/${orderId}/status`]: 'COMPLETED',
    [`order_expirations/${orderId}`]: null,
  });

  // Burn the stock
  if (order.stock_key) {
    try {
      await burnStock(order.stock_key);
    } catch (err) {
      console.error('[completeOrder] Failed to burn stock:', {
        order_id: orderId,
        stock_key: order.stock_key,
        error: err.message,
      });
      // Order stays COMPLETED even if stock burn fails
    }
  }
}

module.exports = { requestOtp, resendOtp, submitOtp, completeOrder, validateOtp, OrderError };
