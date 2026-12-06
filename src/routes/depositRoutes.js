'use strict';
const express = require('express');
const router = express.Router();
const authUser = require('../middleware/authUser');
const { db } = require('../config/firebase');
const { addDepositCredit, addWithdrawableCredit, addReferralCredit } = require('../services/balanceService');
const {
  hasSuccessfulDeposit,
  hasSuccessfulDepositAtOrAbove,
} = require('../services/depositAccessService');
const {
  calculateFirstDepositBonus,
  hasUsedFirstDepositBonus,
  FIRST_DEPOSIT_BONUS_MINIMUM,
  DOUBLE_BONUS_MINIMUM,
} = require('../utils/firstDepositBonus');
const isAdminUser = require('../utils/isAdminUser');
const { depositCreateLimiter, depositMethodsLimiter } = require('../middleware/rateLimits');
const kaseraPay = require('../services/kaseraPay');

const MIN_DEPOSIT_AMOUNT = 5000;
const MAX_DEPOSIT_AMOUNT = 500000;
const DELIVERY_DETAILS_THRESHOLD = 1000000;

function normalizeCustomerName(username, userId) {
  const normalized = String(username || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 30);
  return normalized || `User ${String(userId).slice(0, 20)}`;
}

function getJakartaDate() {
  const parts = new Intl.DateTimeFormat('en', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const date = Object.fromEntries(parts.map(part => [part.type, part.value]));
  return `${date.year}-${date.month}-${date.day}`;
}

router.get('/methods', authUser, depositMethodsLimiter, async (req, res) => {
  const amount = Number(req.query.amount);
  if (!Number.isSafeInteger(amount) || amount < MIN_DEPOSIT_AMOUNT || amount > MAX_DEPOSIT_AMOUNT) {
    return res.status(400).json({
      error: 'INVALID_AMOUNT',
      message: `Nominal deposit harus antara Rp ${MIN_DEPOSIT_AMOUNT.toLocaleString('id-ID')} dan Rp ${MAX_DEPOSIT_AMOUNT.toLocaleString('id-ID')}.`,
    });
  }

  try {
    const methods = await kaseraPay.getEligiblePaymentMethods(amount);
    return res.status(200).json({ success: true, methods });
  } catch (err) {
    console.error('[depositRoutes] payment methods error:', err.message);
    const status = err.status >= 400 && err.status < 600 ? err.status : 500;
    return res.status(status).json({
      error: 'SERVER_ERROR',
      message: err.publicMessage || 'Gagal memuat metode pembayaran.',
    });
  }
});

router.post('/create', authUser, depositCreateLimiter, async (req, res) => {
  const { amount, payment_method, quoted_total } = req.body;
  const userId = req.user.uid;

  if (!Number.isSafeInteger(amount) || amount < MIN_DEPOSIT_AMOUNT || amount > MAX_DEPOSIT_AMOUNT) {
    return res.status(400).json({
      error: 'INVALID_AMOUNT',
      message: `Nominal deposit harus antara Rp ${MIN_DEPOSIT_AMOUNT.toLocaleString('id-ID')} dan Rp ${MAX_DEPOSIT_AMOUNT.toLocaleString('id-ID')}.`,
    });
  }
  try {
    if (payment_method !== 'qris' || !Number.isSafeInteger(quoted_total)) {
      return res.status(400).json({
        error: 'INVALID_METHOD',
        message: 'Saat ini hanya pembayaran QRIS yang tersedia.',
      });
    }
    const availableMethods = await kaseraPay.getEligiblePaymentMethods(amount);
    const selectedMethod = availableMethods.find(method => method.code === payment_method);
    if (!selectedMethod) {
      return res.status(400).json({
        error: 'INVALID_METHOD',
        message: 'Metode pembayaran sudah tidak tersedia. Muat ulang pilihan metode.',
      });
    }
    if (quoted_total !== selectedMethod.total_amount) {
      return res.status(409).json({
        error: 'PAYMENT_QUOTE_CHANGED',
        message: 'Biaya pembayaran berubah. Muat ulang pilihan metode sebelum melanjutkan.',
      });
    }
    if (selectedMethod.total_amount > DELIVERY_DETAILS_THRESHOLD &&
        (req.body.delivery_date !== getJakartaDate() || req.body.delivery_terms_shown !== true)) {
      return res.status(400).json({
        error: 'DELIVERY_TERMS_REQUIRED',
        message: 'Tampilkan tanggal pemenuhan sebelum membuat pembayaran di atas Rp 1.000.000.',
      });
    }
    if (selectedMethod.total_amount > DELIVERY_DETAILS_THRESHOLD && !req.user.email && !req.user.phone_number) {
      return res.status(400).json({
        error: 'CONTACT_REQUIRED',
        message: 'Akun perlu memiliki email atau nomor telepon untuk pembayaran di atas Rp 1.000.000.',
      });
    }

    const depositRef = db.ref('deposits').push();
    const depositId  = depositRef.key;
    const orderId    = `DEP-${depositId}`;
    const [attributionSnap, userSnap] = await Promise.all([
      db.ref(`referral_attributions/${userId}`).once('value'),
      db.ref(`users/${userId}`).once('value'),
    ]);
    const attribution = attributionSnap.val();
    const username = userSnap.child('username').val() || '';
    const customerName = normalizeCustomerName(username, userId);
    const transactionInput = {
      amount: selectedMethod.total_amount,
      description: `Deposit saldo ${customerName}`.slice(0, 255),
      external_id: orderId,
      payment_methods: [selectedMethod.code],
      customer: { name: customerName },
      order_items: [
        {
          name: 'Top-Up Saldo Nokos OTP',
          price: selectedMethod.total_amount,
          quantity: 1,
          sku: `deposit-${depositId}`,
        },
      ],
    };
    if (req.user.email) transactionInput.customer.email = req.user.email;
    if (req.user.phone_number) transactionInput.customer.phone = req.user.phone_number;
    if (selectedMethod.total_amount > DELIVERY_DETAILS_THRESHOLD) {
      transactionInput.delivery_date = req.body.delivery_date;
      transactionInput.delivery_terms_shown = true;
    }
    transactionInput.checkout = { steps: ['customer', 'payment'] };

    const transaction = await kaseraPay.createTransaction(transactionInput, orderId);

    // Validasi response — payment object harus ada untuk Direct API
    if (!transaction.id ||
        !Number.isSafeInteger(transaction.amount) ||
        !Number.isSafeInteger(transaction.fee) ||
        !Number.isSafeInteger(transaction.net) ||
        transaction.net !== amount ||
        transaction.amount !== transaction.net + transaction.fee ||
        transaction.amount !== selectedMethod.total_amount ||
        transaction.fee !== selectedMethod.fee_amount) {
      const error = new Error('Kasera Pay returned an unexpected amount or fee.');
      error.status = 503;
      error.publicMessage = 'Tarif pembayaran berubah saat permintaan dibuat. Muat ulang metode pembayaran dan coba lagi.';
      throw error;
    }

    // Untuk metode redirect (e-wallet), payment.redirect_url harus ada
    // Untuk qr dan payment_code, payment object harus ada
    const paymentType = transaction.payment?.type;
    if (!paymentType || !['qr', 'payment_code', 'redirect'].includes(paymentType)) {
      const error = new Error(`Kasera Pay returned unknown payment type: ${paymentType}`);
      error.status = 503;
      error.publicMessage = 'Metode pembayaran tidak didukung. Coba metode lain.';
      throw error;
    }

    const depositData = {
      deposit_id:     depositId,
      order_id:       orderId,
      user_id:        userId,
      username,
      referrer_id:    attribution ? attribution.referrer_id : null,
      amount,
      status:         'PENDING',
      gateway:        'kasera',
      txn_id:         transaction.id,
      payment_request_id: transaction.id,
      payment_mode:   'direct',
      payment_method: selectedMethod.code,
      requested_payment_method: selectedMethod.code,
      gateway_payment_method_name: selectedMethod.display_name,
      gateway_payment_method: transaction.payment_method,
      payment:        transaction.payment || null,
      instructions:   transaction.instructions || null,
      fee:            transaction.fee || 0,
      net:            transaction.net,
      fee_handling:   'grossed_up',
      total_payment:  transaction.amount,
      expired_at:     transaction.expires_at || new Date(Date.now() + 60 * 60 * 1000).toISOString(),
      created_at:     Date.now(),
      completed_at:   null,
    };

    await depositRef.set(depositData);
    if (transaction.status === 'succeeded') {
      const credit = await processSuccessfulDeposit(depositId, depositData, transaction);
      depositData.status = 'SUCCESS';
      depositData.completed_at = transaction.paid_at || Date.now();
      depositData.credited = credit.credited;
      depositData.first_deposit_bonus = credit.first_deposit_bonus;
      depositData.first_deposit_bonus_applied = credit.first_deposit_bonus_applied;
      depositData.first_deposit_bonus_rate = credit.first_deposit_bonus_rate;
    }
    return res.status(201).json({ success: true, deposit: depositData });

  } catch (err) {
    console.error('[depositRoutes] create error:', err.message);
    const status = err.status >= 400 && err.status < 600 ? err.status : 500;
    return res.status(status).json({
      error: 'SERVER_ERROR',
      message: err.publicMessage || (status === 500 ? 'Gagal membuat pembayaran. Coba lagi.' : err.message),
    });
  }
});

router.get('/access', authUser, async (req, res) => {
  try {
    const hasSuccessful = isAdminUser(req.user) || await hasSuccessfulDeposit(req.user.uid);
    return res.status(200).json({ success: true, has_successful_deposit: hasSuccessful });
  } catch (err) {
    console.error('[depositRoutes] access check error:', err.message);
    return res.status(500).json({ error: 'SERVER_ERROR', message: 'Gagal memeriksa akses fitur.' });
  }
});

router.get('/bonus-eligibility', authUser, async (req, res) => {
  try {
    const [userSnap, hasPriorBonusEligibleDeposit] = await Promise.all([
      db.ref(`users/${req.user.uid}`).once('value'),
      hasSuccessfulDepositAtOrAbove(req.user.uid, FIRST_DEPOSIT_BONUS_MINIMUM),
    ]);
    return res.status(200).json({
      success: true,
      eligible: !hasUsedFirstDepositBonus(userSnap.val(), hasPriorBonusEligibleDeposit),
    });
  } catch (err) {
    console.error('[depositRoutes] bonus eligibility error:', err.message);
    return res.status(500).json({ error: 'SERVER_ERROR', message: 'Gagal memeriksa bonus deposit.' });
  }
});

// ── GET /api/deposit/status/:depositId ───────────────────────────────────────
router.get('/status/:depositId', authUser, async (req, res) => {
  const { depositId } = req.params;
  const userId = req.user.uid;

  try {
    const snap = await db.ref(`deposits/${depositId}`).once('value');
    if (!snap.exists()) return res.status(404).json({ error: 'NOT_FOUND', message: 'Deposit tidak ditemukan' });

    const deposit = snap.val();
    if (deposit.user_id !== userId) return res.status(403).json({ error: 'FORBIDDEN' });

    if (deposit.status === 'PENDING' && deposit.txn_id && deposit.gateway === 'kasera') {
      try {
        const detail = await kaseraPay.getTransaction(deposit.txn_id);
        if (detail.id !== deposit.txn_id ||
            detail.external_id !== deposit.order_id ||
            detail.amount !== (deposit.total_payment || deposit.amount) ||
            ((deposit.fee_handling === 'grossed_up' || deposit.fee_bearer === 'customer') &&
              detail.net !== deposit.amount)) {
          throw new Error('Kasera Pay transaction details do not match the deposit.');
        }
        if (detail.status === 'succeeded') {
          try {
            const credit = await processSuccessfulDeposit(depositId, deposit, detail);
            deposit.status       = 'SUCCESS';
            deposit.completed_at = detail.paid_at;
            deposit.credited = credit.credited;
            deposit.first_deposit_bonus = credit.first_deposit_bonus;
            deposit.first_deposit_bonus_applied = credit.first_deposit_bonus_applied;
            deposit.first_deposit_bonus_rate = credit.first_deposit_bonus_rate;
          } catch (procErr) {
            // Race condition: webhook mungkin sudah proses duluan
            const freshSnap = await db.ref(`deposits/${depositId}`).once('value');
            if (freshSnap.exists() && freshSnap.val().status === 'SUCCESS') {
              // Sudah diproses webhook — anggap sukses
              const fresh = freshSnap.val();
              deposit.status       = 'SUCCESS';
              deposit.completed_at = fresh.completed_at;
              deposit.credited     = fresh.credited;
            } else {
              throw procErr;
            }
          }
        } else if (['expired', 'canceled', 'failed'].includes(detail.status)) {
          deposit.status = detail.status.toUpperCase();
          await db.ref(`deposits/${depositId}/status`).set(deposit.status);
        }
      } catch (apiErr) {
        console.error('[depositRoutes] Kasera status check error:', apiErr.message);
      }
    }

    return res.status(200).json({ success: true, deposit });
  } catch (err) {
    console.error('[depositRoutes] status error:', err.message);
    return res.status(500).json({ error: 'SERVER_ERROR', message: err.message });
  }
});

// ── GET /api/deposit/history ─────────────────────────────────────────────────
router.get('/history', authUser, async (req, res) => {
  const userId = req.user.uid;
  try {
    const snap = await db.ref('deposits')
      .orderByChild('user_id').equalTo(userId).limitToLast(50)
      .once('value');

    const deposits = [];
    if (snap.exists()) snap.forEach(c => { deposits.push({ ...c.val(), deposit_id: c.key }); });
    deposits.sort((a, b) => b.created_at - a.created_at);

    return res.status(200).json({ success: true, deposits });
  } catch (err) {
    return res.status(500).json({ error: 'SERVER_ERROR', message: err.message });
  }
});

router.post('/webhook', async (req, res) => {
  // Startup warning — log sekali saat request pertama masuk
  if (!process.env.KASERA_WEBHOOK_SECRET && !process.env.KASERA_PAY_WEBHOOK_SECRET) {
    console.error('[depositRoutes] KASERA_WEBHOOK_SECRET is not set — all webhooks will be rejected');
  }
  if (!Buffer.isBuffer(req.body)) {
    return res.status(400).json({ error: 'RAW_BODY_REQUIRED' });
  }

  const signature = req.get('Kasera-Signature-V1');
  const webhookSecret = process.env.KASERA_WEBHOOK_SECRET || process.env.KASERA_PAY_WEBHOOK_SECRET;
  if (!kaseraPay.verifyWebhookSignature(req.body, signature, webhookSecret)) {
    console.error('[depositRoutes] Kasera webhook verification failed');
    return res.status(401).json({ error: 'UNAUTHORIZED' });
  }

  let event;
  try {
    event = JSON.parse(req.body.toString('utf8'));
  } catch {
    return res.status(400).json({ error: 'INVALID_PAYLOAD' });
  }

  if (event.type !== 'payment.paid') {
    return res.status(200).json({ success: true, message: 'ignored' });
  }

  try {
    const data = event.data;
    if (!event.id || !data || !data.payment_request_id || !data.external_id ||
        !Number.isSafeInteger(data.amount) || data.status !== 'succeeded') {
      return res.status(400).json({ error: 'INVALID_PAYLOAD' });
    }

    const snap = await db.ref('deposits')
      .orderByChild('order_id').equalTo(data.external_id).limitToFirst(1)
      .once('value');
    if (!snap.exists()) {
      console.error('[depositRoutes] Kasera webhook: deposit not found', data.external_id);
      return res.status(404).json({ error: 'NOT_FOUND' });
    }

    let depositId, deposit;
    snap.forEach(child => { depositId = child.key; deposit = child.val(); });
    if (deposit.gateway !== 'kasera' ||
        deposit.txn_id !== data.payment_request_id ||
        (deposit.total_payment || deposit.amount) !== data.amount) {
      console.error('[depositRoutes] Kasera webhook details do not match deposit', data.external_id);
      return res.status(400).json({ error: 'VERIFICATION_FAILED' });
    }
    // Validasi net amount jika fee ditanggung customer
    if (deposit.fee_handling === 'grossed_up' || deposit.fee_bearer === 'customer') {
      if (data.net === undefined || data.net === null) {
        console.error('[depositRoutes] Kasera webhook missing net field for grossed_up deposit', data.external_id);
        return res.status(400).json({ error: 'VERIFICATION_FAILED', message: 'net field required' });
      }
      if (data.net !== deposit.amount) {
        console.error('[depositRoutes] Kasera webhook net mismatch', data.external_id, 'expected', deposit.amount, 'got', data.net);
        return res.status(400).json({ error: 'VERIFICATION_FAILED' });
      }
    }
    if (deposit.status === 'SUCCESS') {
      return res.status(200).json({ success: true, message: 'already processed' });
    }

    await processSuccessfulDeposit(depositId, deposit, { paid_at: data.paid_at });
    return res.status(200).json({ success: true });

  } catch (err) {
    console.error('[depositRoutes] Kasera webhook error:', err.message);
    return res.status(500).json({ error: 'SERVER_ERROR' });
  }
});

// ── Helper ───────────────────────────────────────────────────────────────────
async function processSuccessfulDeposit(depositId, deposit, detail) {
  const amount = deposit.amount;
  const hasPriorBonusEligibleDeposit = await hasSuccessfulDepositAtOrAbove(
    deposit.user_id,
    FIRST_DEPOSIT_BONUS_MINIMUM,
    depositId
  );
  const completedAt = detail.paid_at || detail.completed_at || Date.now();
  const completedAtTimestamp = typeof completedAt === 'number' || /^\d+$/.test(String(completedAt))
    ? Number(completedAt)
    : Date.parse(completedAt);
  const referralCreatedAt = Number.isFinite(completedAtTimestamp) ? completedAtTimestamp : Date.now();

  const userRef = db.ref(`users/${deposit.user_id}`);
  const userResult = await userRef.transaction(user => {
    if (user === null) return null;
    if (!user || typeof user !== 'object' || Array.isArray(user)) return;
    if (user.deposit_credits && user.deposit_credits[depositId]) return;

    const bonusEligible = !hasUsedFirstDepositBonus(user, hasPriorBonusEligibleDeposit);
    const firstDepositBonus = bonusEligible ? calculateFirstDepositBonus(amount) : 0;
    const creditAmount = amount + firstDepositBonus;
    addDepositCredit(user, amount, firstDepositBonus);
    if (firstDepositBonus > 0) user.deposit_bonus_used = true;
    if (!user.deposit_credits || typeof user.deposit_credits !== 'object' ||
        Array.isArray(user.deposit_credits)) {
      user.deposit_credits = {};
    }
    user.deposit_credits[depositId] = {
      credited: creditAmount,
      withdrawable_credit: amount,
      first_deposit_bonus: firstDepositBonus,
      first_deposit_bonus_applied: firstDepositBonus > 0,
      first_deposit_bonus_rate: firstDepositBonus > 0
        ? (amount < DOUBLE_BONUS_MINIMUM ? 50 : 100)
        : 0,
    };
    return user;
  });
  const credit = userResult.snapshot.child(`deposit_credits/${depositId}`).val();
  if (!credit) throw new Error(`Could not credit deposit ${depositId} to user ${deposit.user_id}`);

  // Update deposit ke SUCCESS segera setelah saldo user berhasil di-credit
  // Ini harus dilakukan SEBELUM proses referral agar deposit tidak stuck PENDING
  const referralCommission = Math.floor(amount / 2);
  await db.ref(`deposits/${depositId}`).update({
    status:        'SUCCESS',
    completed_at:  detail.paid_at || detail.completed_at || Date.now(),
    credited:      credit.credited,
    first_deposit_bonus: credit.first_deposit_bonus || 0,
    first_deposit_bonus_applied: credit.first_deposit_bonus_applied === true,
    first_deposit_bonus_rate: credit.first_deposit_bonus_rate,
    referral_commission: referralCommission,
  });

  // Proses referral commission — best-effort, error tidak menggagalkan deposit
  if (deposit.referrer_id && referralCommission > 0) {
    try {
      const referrerRef = db.ref(`users/${deposit.referrer_id}`);
      const referralResult = await referrerRef.transaction(user => {
        if (user === null) return null;
        if (!user || typeof user !== 'object' || Array.isArray(user)) return;
        if (user.referral_earnings && user.referral_earnings[depositId]) return;
        addReferralCredit(user, referralCommission);
        user.referral_earnings = user.referral_earnings || {};
        user.referral_earnings[depositId] = {
          referred_user_id: deposit.user_id,
          referred_username: deposit.username || deposit.user_id,
          deposit_amount: amount,
          commission: referralCommission,
          created_at: referralCreatedAt,
        };
        return user;
      });
      const earning = referralResult.snapshot.child(`referral_earnings/${depositId}`).val();
      if (!earning) {
        console.error(`[depositRoutes] Referral commission failed for deposit ${depositId} — will not retry automatically`);
      }
    } catch (refErr) {
      console.error(`[depositRoutes] Referral commission error for deposit ${depositId}:`, refErr.message);
      // Deposit sudah SUCCESS — referral failure tidak menggagalkan deposit
    }
  }
  console.log(
    `[depositRoutes] +Rp${credit.credited} (bonus Rp${credit.first_deposit_bonus || 0}) → user ${deposit.user_id}; ` +
    `referral +Rp${referralCommission} → ${deposit.referrer_id || 'none'}`
  );
  return credit;
}

module.exports = router;
