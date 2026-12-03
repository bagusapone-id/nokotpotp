'use strict';

const RESEND_COOLDOWN_MS = 5 * 60 * 1000;

function claimResend(order, uid, now) {
  if (!order) return { error: 'NOT_FOUND' };
  if (order.user_id !== uid) return { error: 'FORBIDDEN' };
  if (order.status !== 'OTP_REQUESTED') return { error: 'INVALID_STATUS' };

  const resendCount = Number(order.resend_count || 0);
  if (!Number.isSafeInteger(resendCount) || resendCount < 0) {
    throw new Error('Order resend count is invalid.');
  }
  if (resendCount >= 1) return { error: 'RESEND_LIMIT' };

  const lastResendAt = Number(order.resend_last_at || order.otp_requested_at || order.created_at || 0);
  if (!Number.isSafeInteger(lastResendAt) || lastResendAt < 0) {
    throw new Error('Order resend timestamp is invalid.');
  }
  if (lastResendAt && now - lastResendAt < RESEND_COOLDOWN_MS) {
    return { error: 'RESEND_COOLDOWN' };
  }

  return {
    order: {
      ...order,
      resend_count: resendCount + 1,
      resend_last_at: now,
    },
  };
}

module.exports = { claimResend, RESEND_COOLDOWN_MS };
