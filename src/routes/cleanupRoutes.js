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
 * - Remove terminal orders older than 1 hour only when is_refunded === true.
 * - Never delete users, Firebase Auth accounts, successful deposits, or withdrawal records.
 *
 * Status indexes keep cleanup reads focused on stale/non-success records.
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
    const updates = {};
    const depositStatuses = ['PENDING', 'EXPIRED', 'CANCELED', 'CANCELLED', 'FAILED'];
    const depositSnapshots = await Promise.all(depositStatuses.map(status =>
      db.ref('deposits').orderByChild('status').equalTo(status).once('value')
    ));
    depositSnapshots.forEach(snapshot => {
      snapshot.forEach(child => {
        const deposit = child.val();
        if (!deposit || !Number.isFinite(Number(deposit.created_at)) || Number(deposit.created_at) >= depositCutoff) return;
        updates[`deposits/${child.key}`] = null;
        result.deposits_deleted++;
      });
    });

    const terminalOrderStatuses = ['CANCELLED', 'EXPIRED', 'FAILED'];
    const orderSnapshots = await Promise.all(terminalOrderStatuses.map(status =>
      db.ref('orders').orderByChild('status').equalTo(status).once('value')
    ));
    orderSnapshots.forEach(snapshot => {
      snapshot.forEach(child => {
        const order = child.val();
        // Never remove a terminal order unless the refund is explicitly recorded.
        if (!order || order.is_refunded !== true) return;
        if (!Number.isFinite(Number(order.created_at)) || Number(order.created_at) >= orderCutoff) return;
        updates[`orders/${child.key}`] = null;
        result.orders_deleted++;
      });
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
