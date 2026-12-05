'use strict';

const express = require('express');
const router = express.Router();
const { db } = require('../config/firebase');
const authUser = require('../middleware/authUser');
const { sendWithdrawalNotification } = require('../services/telegramService');
const { getBalanceBuckets } = require('../services/balanceService');
const { createWithdrawalRequest, setWithdrawalIndex } = require('../services/withdrawalIndexService');
const {
  SUCCESSFUL_DEPOSIT_REQUIRED_MESSAGE,
  hasSuccessfulDeposit,
} = require('../services/depositAccessService');
const isAdminUser = require('../utils/isAdminUser');

const MIN_WITHDRAWAL = 15000;
const BANKS = {
  dana: 'DANA',
  gopay: 'GoPay',
  seabank: 'SeaBank',
};

async function getWithdrawalAccessDenial(uid, user) {
  if (isAdminUser(user)) return null;
  if (!(await hasSuccessfulDeposit(uid))) {
    return {
      error: 'SUCCESSFUL_DEPOSIT_REQUIRED',
      message: SUCCESSFUL_DEPOSIT_REQUIRED_MESSAGE,
    };
  }
  return null;
}

router.get('/', authUser, async (req, res) => {
  const uid = req.user.uid;
  try {
    const userSnap = await db.ref(`users/${uid}`).once('value');
    const buckets = userSnap.exists()
      ? getBalanceBuckets(userSnap.val())
      : { balance: 0, withdrawableBalance: 0, bonusBalance: 0, referralBalance: 0 };

    // Withdrawable = main withdrawable + referral (both can be withdrawn)
    const balance = buckets.withdrawableBalance + buckets.referralBalance;

    const requestsSnap = await db.ref(`withdrawal_requests/${uid}`).once('value');
    const withdrawals = Object.entries(requestsSnap.val() || {})
      .map(([withdrawal_id, request]) => ({ withdrawal_id, ...request }))
      .filter(request => request.status !== 'FAILED')
      .sort((a, b) => Number(b.created_at || 0) - Number(a.created_at || 0));

    const accessDenial = await getWithdrawalAccessDenial(uid, req.user);
    if (accessDenial) return res.status(403).json(accessDenial);

    return res.status(200).json({
      success: true,
      balance,
      total_balance: buckets.balance,
      bonus_balance: buckets.bonusBalance,
      referral_balance: buckets.referralBalance,
      withdrawable_balance: buckets.withdrawableBalance,
      withdrawals,
    });
  } catch (err) {
    console.error('[withdrawalRoutes] history error:', err.message);
    return res.status(500).json({ error: 'SERVER_ERROR', message: 'Gagal memuat riwayat penarikan.' });
  }
});

router.post('/', authUser, async (req, res) => {
  const amount = Number(req.body.amount);
  const bankKey = typeof req.body.bank === 'string' ? req.body.bank.trim().toLowerCase() : '';
  const accountNumber = typeof req.body.account_number === 'string'
    ? req.body.account_number.trim()
    : '';
  const accountName = typeof req.body.account_name === 'string'
    ? req.body.account_name.trim()
    : '';

  if (!Number.isSafeInteger(amount) || amount < MIN_WITHDRAWAL) {
    return res.status(400).json({
      error: 'INVALID_AMOUNT',
      message: 'Minimal penarikan adalah Rp 15.000.',
    });
  }
  if (!BANKS[bankKey]) {
    return res.status(400).json({ error: 'INVALID_BANK', message: 'Pilih DANA, GoPay, atau SeaBank.' });
  }
  if (!/^[0-9]{8,20}$/.test(accountNumber)) {
    return res.status(400).json({
      error: 'INVALID_ACCOUNT_NUMBER',
      message: 'Nomor rekening harus terdiri dari 8 sampai 20 digit.',
    });
  }
  if (!accountName || accountName.length < 2 || accountName.length > 60) {
    return res.status(400).json({
      error: 'INVALID_ACCOUNT_NAME',
      message: 'Nama pemilik akun harus diisi (2–60 karakter).',
    });
  }

  const uid = req.user.uid;
  const userRef = db.ref(`users/${uid}`);
  const withdrawalId = db.ref('withdrawal_requests').push().key;
  const createdAt = Date.now();
  const request = {
    user_id: uid,
    username: req.user.name || req.user.email || uid,
    amount,
    fee: 0,
    net_amount: amount,
    bank: BANKS[bankKey],
    account_number: accountNumber,
    account_name: accountName,
    status: 'PROCESSING',
    created_at: createdAt,
  };

  try {
    const accountSnap = await userRef.once('value');
    if (!accountSnap.exists()) {
      return res.status(404).json({ error: 'USER_NOT_FOUND', message: 'Akun tidak ditemukan.' });
    }
    const accessDenial = await getWithdrawalAccessDenial(uid, req.user);
    if (accessDenial) return res.status(403).json(accessDenial);

    await createWithdrawalRequest(uid, withdrawalId, request);
    const result = await userRef.transaction(user => {
      if (user === null) return null;
      if (typeof user !== 'object') return;
      if (!user.withdrawal_reservations || typeof user.withdrawal_reservations !== 'object' ||
          Array.isArray(user.withdrawal_reservations)) {
        user.withdrawal_reservations = {};
      }
      if (user.withdrawal_reservations[withdrawalId]) return user;

      const balanceBuckets = getBalanceBuckets(user);
      // Total withdrawable = main withdrawable + referral balance
      const totalWithdrawable = balanceBuckets.withdrawableBalance + balanceBuckets.referralBalance;
      if (totalWithdrawable < amount) return;

      // Drain referral_balance first, then withdrawable_balance
      let remaining = amount;
      const referralDrain = Math.min(balanceBuckets.referralBalance, remaining);
      remaining -= referralDrain;
      const withdrawableDrain = remaining;

      user.balance = balanceBuckets.balance - amount;
      user.withdrawable_balance = balanceBuckets.withdrawableBalance - withdrawableDrain;
      if (referralDrain > 0) {
        user.referral_balance = Math.max(0, (balanceBuckets.referralBalance || 0) - referralDrain);
      }
      user.withdrawal_reservations[withdrawalId] = { amount, created_at: createdAt };
      return user;
    });

    const reservationExists = result.snapshot.child(`withdrawal_reservations/${withdrawalId}`).exists();
    if (!result.committed || !reservationExists) {
      const userSnap = await userRef.once('value');
      await db.ref(`withdrawal_requests/${uid}/${withdrawalId}`).update({ status: 'FAILED' });
      await setWithdrawalIndex(uid, withdrawalId, { ...request, status: 'FAILED' });
      if (!userSnap.exists()) {
        return res.status(404).json({ error: 'USER_NOT_FOUND', message: 'Akun tidak ditemukan.' });
      }
      const b = getBalanceBuckets(userSnap.val());
      const availableBalance = b.withdrawableBalance + b.referralBalance;
      if (availableBalance < amount) {
        return res.status(400).json({ error: 'INSUFFICIENT_BALANCE', message: 'Saldo tidak mencukupi.' });
      }
      return res.status(409).json({
        error: 'WITHDRAWAL_NOT_RESERVED',
        message: 'Saldo tersedia, tetapi sistem gagal mencadangkannya. Muat ulang halaman sebelum mencoba lagi.',
      });
    }

    await db.ref(`withdrawal_requests/${uid}/${withdrawalId}`).update({ status: 'PENDING' });
    await setWithdrawalIndex(uid, withdrawalId, { ...request, status: 'PENDING' });
    await sendWithdrawalNotification({ withdrawal_id: withdrawalId, ...request });
    return res.status(201).json({
      success: true,
      message: 'Permintaan penarikan berhasil dikirim.',
      withdrawal_id: withdrawalId,
    });
  } catch (err) {
    console.error('[withdrawalRoutes] request error:', err.message);
    return res.status(500).json({
      error: 'SERVER_ERROR',
      message: 'Permintaan penarikan belum dapat diproses. Periksa riwayat sebelum mencoba lagi.',
    });
  }
});

module.exports = router;
