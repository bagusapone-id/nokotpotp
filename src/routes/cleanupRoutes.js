'use strict';

const express = require('express');
const router = express.Router();
const { db } = require('../config/firebase');
const { runGuardianTick } = require('../services/expiryGuardian');

function verifyCron(req) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  return (req.headers.authorization || '') === `Bearer ${secret}`;
}

/**
 * GET /api/cron/expire-orders
 * Run expiry guardian — called every few minutes by cron.
 */
router.get('/expire-orders', async (req, res) => {
  if (!verifyCron(req)) {
    return res.status(401).json({ error: 'UNAUTHORIZED' });
  }
  try {
    const processed = await runGuardianTick();
    return res.status(200).json({
      success: true,
      orders_expired: processed || 0,
    });
  } catch (err) {
    console.error('[expire-orders] fatal error:', err.message);
    return res.status(500).json({ error: 'SERVER_ERROR', message: 'Gagal memproses order kedaluwarsa.' });
  }
});

/**
 * GET /api/cron/cleanup
 * Daily cleanup — removes stale deposits, terminal orders, and stale order_expirations.
 */
router.get('/cleanup', async (req, res) => {
  if (!verifyCron(req)) {
    return res.status(401).json({ error: 'UNAUTHORIZED' });
  }

  const now = Date.now();
  const depositCutoff = now - 48 * 60 * 60 * 1000;
  const orderCutoff   = now - 60 * 60 * 1000;
  const result = { deposits_deleted: 0, orders_deleted: 0, expirations_cleaned: 0, errors: [] };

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
        if (!order || order.is_refunded !== true) return;
        if (!Number.isFinite(Number(order.created_at)) || Number(order.created_at) >= orderCutoff) return;
        updates[`orders/${child.key}`] = null;
        updates[`order_expirations/${child.key}`] = null;
        result.orders_deleted++;
      });
    });

    // Clean up stale order_expirations entries where order is gone/completed
    const expirationsSnap = await db.ref('order_expirations')
      .orderByChild('expires_at')
      .endAt(now - 2 * 60 * 60 * 1000) // older than 2 hours
      .limitToFirst(200)
      .once('value');
    if (expirationsSnap.exists()) {
      const checkTasks = [];
      expirationsSnap.forEach(child => { checkTasks.push(child.key); });
      const orderSnaps = await Promise.all(checkTasks.map(key => db.ref(`orders/${key}`).once('value')));
      checkTasks.forEach((key, i) => {
        const order = orderSnaps[i].val();
        if (!order || ['COMPLETED', 'CANCELLED', 'EXPIRED'].includes(order.status)) {
          if (!updates[`order_expirations/${key}`]) {
            updates[`order_expirations/${key}`] = null;
            result.expirations_cleaned++;
          }
        }
      });
    }

    if (Object.keys(updates).length) await db.ref('/').update(updates);

    console.log(`[cleanup] deposits=${result.deposits_deleted} orders=${result.orders_deleted} expirations=${result.expirations_cleaned}`);
    return res.status(200).json({ success: true, ...result });
  } catch (err) {
    console.error('[cleanup] fatal error:', err.message);
    result.errors.push({ error: err.message });
    return res.status(500).json({ error: 'SERVER_ERROR', message: err.message, ...result });
  }
});

module.exports = router;
