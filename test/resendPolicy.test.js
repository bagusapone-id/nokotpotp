'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { claimResend } = require('../src/utils/resendPolicy');

const baseOrder = {
  user_id: 'user-1',
  status: 'OTP_REQUESTED',
  resend_count: 0,
};

test('allows exactly one resend and records its timestamp', () => {
  const now = 1700000000000;
  const result = claimResend(baseOrder, 'user-1', now);
  assert.deepEqual(result.order, {
    ...baseOrder,
    resend_count: 1,
    resend_last_at: now,
  });
  assert.equal(claimResend(result.order, 'user-1', now + 300000).error, 'RESEND_LIMIT');
});

test('enforces the server cooldown for an unclaimed resend', () => {
  const lastResendAt = 1700000000000;
  const resendOrder = { ...baseOrder, resend_last_at: lastResendAt };
  const requestedOrder = { ...baseOrder, otp_requested_at: lastResendAt };
  for (const order of [resendOrder, requestedOrder]) {
    assert.equal(claimResend(order, 'user-1', lastResendAt + 299999).error, 'RESEND_COOLDOWN');
    assert.equal(claimResend(order, 'user-1', lastResendAt + 300000).order.resend_count, 1);
  }
});

test('rejects resend attempts from another user or wrong order status', () => {
  assert.equal(claimResend(baseOrder, 'user-2', 1700000000000).error, 'FORBIDDEN');
  assert.equal(
    claimResend({ ...baseOrder, status: 'WAITING_OTP' }, 'user-1', 1700000000000).error,
    'INVALID_STATUS'
  );
});
