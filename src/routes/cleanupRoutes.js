'use strict';

const express = require('express');
const router = express.Router();
const { db } = require('../config/firebase');

// Vercel Cron sends Authorization: Bearer <CRON_SECRET> when CRON_SECRET is configured.
// Fail closed: never expose a destructive maintenance endpoint without a secret.
function verifyCron(req) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  return (req.headers.authorization || '') === `Bearer ${secret}`;
}

/**
 * Daily cleanup:
 * - Remove expired non-success deposits older than 48 hours.
 * - Remove terminal/refunded orders older than 1 hour.
 * - Never delete users, Firebase Auth accounts, successful deposits, or withdrawal records.
 *
 * created_at is indexed in firebase-rules.json so these reads only scan old records.
 */
router.get('/cleanup', async (req, res) => {
  if (!verifyCron(req)) {
    return res.status(401).json({ error: 'UNAUTHORIZED' });
  }

  const now = Date.now();
  const depositCutoff = now - 48 * 60 * 60 * 1000;
  const orderCutoff = now - 60 * 60 * 1000;
  const result = { deposits_deleted: 0, orders_deleted: 0, users_deleted: 0, errors: [] };

  try {
    const depositSnap = await db.ref('deposits')
      .orderByChild('created_at')
      .endAt(depositCutoff)
      .once('value');

    const updates = {};
    depositSnap.forEach(child => {
      const deposit = child.val();
      if (!deposit || deposit.status === 'SUCCESS') return;
      if (!['PENDING', 'EXPIRED', 'CANCELED', 'CANCELLED', 'FAILED'].includes(deposit.status)) return;
      if (Number(deposit.created_at) >= depositCutoff) return;
      updates[`deposits/${child.key}`] = null;
      result.deposits_deleted++;
    });

    const orderSnap = await db.ref('orders')
      .orderByChild('created_at')
      .endAt(orderCutoff)
      .once('value');

    orderSnap.forEach(child => {
      const order = child.val();
      if (!order) return;
      if (['WAITING_OTP', 'OTP_REQUESTED', 'COMPLETED'].includes(order.status)) return;
      const terminal = ['CANCELLED', 'EXPIRED', 'FAILED'].includes(order.status);
      if (!terminal && order.is_refunded !== true) return;
      if (Number(order.created_at) >= orderCutoff) return;
      updates[`orders/${child.key}`] = null;
      result.orders_deleted++;
    });

    if (Object.keys(updates).length) await db.ref('/').update(updates);

    console.log(`[cleanup] deposits=${result.deposits_deleted} orders=${result.orders_deleted}; user deletion disabled`);
    return res.status(200).json({ success: true, ...result });
  } catch (err) {
    console.error('[cleanup] fatal error:', err.message);
    result.errors.push({ error: err.message });
    return res.status(500).json({ error: 'SERVER_ERROR', message: err.message, ...result });
  }
});

module.exports = router;
