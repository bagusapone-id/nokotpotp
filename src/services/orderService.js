'use strict';

const { db } = require('../config/firebase');
const { sendNotification } = require('./telegramService');

class OrderError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

function validateOtp(otp) {
  return /^\d{4,8}$/.test(otp);
}

/**
 * Request OTP for an order.
 * Updates status to OTP_REQUESTED and sends Telegram notification.
 */
async function requestOtp(orderId, uid) {
  const orderRef = db.ref(`orders/${orderId}`);
  const snap = await orderRef.once('value');

  if (!snap.exists()) throw new OrderError('NOT_FOUND', 'Order tidak ditemukan.');

  const order = snap.val();
  if (order.user_id !== uid) throw new OrderError('FORBIDDEN', 'Akses ditolak.');
  if (order.status !== 'WAITING_OTP') throw new OrderError('INVALID_STATUS', 'Status order tidak valid untuk aksi ini.');

  await orderRef.update({ status: 'OTP_REQUESTED', otp_requested_at: Date.now() });

  await sendNotification('OTP_REQUESTED', {
    order_id: orderId,
    username: order.username,
    phone_number: order.phone_number,
    country_name: order.country_name,
  });
}

/**
 * Resend OTP for an order.
 * Validates cooldown/limit then sends Telegram notification.
 */
async function resendOtp(orderId, uid) {
  const COOLDOWN_MS = 5 * 60 * 1000;
  const orderRef = db.ref(`orders/${orderId}`);
  const snap = await orderRef.once('value');

  if (!snap.exists()) throw new OrderError('NOT_FOUND', 'Order tidak ditemukan.');

  const order = snap.val();
  if (order.user_id !== uid) throw new OrderError('FORBIDDEN', 'Akses ditolak.');
  if (order.status !== 'OTP_REQUESTED') throw new OrderError('INVALID_STATUS', 'Status order tidak valid untuk kirim ulang OTP.');

  const resendCount = Number(order.resend_count || 0);
  if (resendCount >= 1) throw new OrderError('RESEND_LIMIT', 'Batas kirim ulang OTP sudah tercapai.');

  const lastAt = Number(order.resend_last_at || order.otp_requested_at || 0);
  if (lastAt && Date.now() - lastAt < COOLDOWN_MS) {
    throw new OrderError('RESEND_COOLDOWN', 'Tunggu sebelum mengirim ulang OTP.');
  }

  const newCount = resendCount + 1;
  await orderRef.update({ resend_count: newCount, resend_last_at: Date.now() });

  await sendNotification('RESEND_OTP', {
    order_id: orderId,
    username: order.username,
    phone_number: order.phone_number,
    country_name: order.country_name,
    resend_count: newCount,
  });
}

/**
 * Submit OTP code for an order (admin action).
 */
async function submitOtp(orderId, otpCode) {
  if (!validateOtp(otpCode)) throw new OrderError('INVALID_OTP', 'Kode OTP harus berupa 4-8 digit angka.');

  const snap = await db.ref(`orders/${orderId}`).once('value');
  if (!snap.exists()) throw new OrderError('NOT_FOUND', 'Order tidak ditemukan.');

  await db.ref(`orders/${orderId}`).update({ otp_code: otpCode });
}

/**
 * Complete an order (admin action).
 * Sets status to COMPLETED and burns the phone stock.
 */
async function completeOrder(orderId) {
  const snap = await db.ref(`orders/${orderId}`).once('value');
  if (!snap.exists()) throw new OrderError('NOT_FOUND', 'Order tidak ditemukan.');

  const order = snap.val();
  if (order.status === 'COMPLETED') throw new OrderError('ALREADY_COMPLETED', 'Order sudah selesai sebelumnya.');

  await db.ref(`orders/${orderId}`).update({ status: 'COMPLETED' });

  if (order.stock_key) {
    try {
      await db.ref(`phone_stocks/${order.stock_key}/status`).set('BURNED');
    } catch (err) {
      console.error('[completeOrder] Failed to burn stock:', {
        order_id: orderId,
        stock_key: order.stock_key,
        error: err.message,
      });
    }
  }
}

module.exports = { requestOtp, resendOtp, submitOtp, completeOrder, validateOtp, OrderError };
