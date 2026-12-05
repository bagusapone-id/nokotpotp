const express = require('express');
const router = express.Router();
const { auth, db } = require('../config/firebase');
const { CODE_PATTERN, createUniqueReferralCode } = require('../services/referralService');
const { registerLimiter } = require('../middleware/rateLimits');
const { isValidUsernameFormat } = require('../utils/usernameValidation');
const { isGmailAddress } = require('../utils/emailValidation');

// Generate unique account ID: RATUID + 8 digit angka
async function generateUniqueAccountId(maxAttempts = 10) {
  for (let i = 0; i < maxAttempts; i++) {
    // 8 digit: 10000000 - 99999999
    const digits = String(Math.floor(10000000 + Math.random() * 90000000));
    const id = 'RATUID' + digits;
    const ref = db.ref(`account_ids/${id}`);
    const result = await ref.transaction(current => {
      if (current === null) return '__reserved__';
      return; // abort — already taken
    });
    if (result.committed) return id;
  }
  throw new Error('Gagal generate account ID unik setelah beberapa percobaan.');
}

router.post('/validate-referral-code', async (req, res) => {
  const referralCode = typeof req.body.referralCode === 'string'
    ? req.body.referralCode.trim().toUpperCase()
    : '';
  if (!CODE_PATTERN.test(referralCode)) {
    return res.status(200).json({ valid: false, message: 'Format kode harus RATU + 5 karakter.' });
  }

  try {
    const codeSnap = await db.ref(`referral_codes/${referralCode}`).once('value');
    const referrerId = codeSnap.child('user_id').val();
    if (!referrerId) return res.status(200).json({ valid: false, message: 'Kode referral tidak ditemukan.' });

    const userSnap = await db.ref(`users/${referrerId}`).once('value');
    return res.status(200).json({
      valid: userSnap.exists(),
      message: userSnap.exists() ? 'Kode referral valid.' : 'Kode referral tidak ditemukan.',
    });
  } catch (err) {
    console.error('[registerRoute] Referral code validation error:', err.message);
    return res.status(500).json({ valid: false, message: 'Gagal memeriksa kode referral.' });
  }
});

/**
 * POST /api/register
 * Create user record in DB after Firebase Auth registration.
 * No auth middleware — called right after createUserWithEmailAndPassword.
 * Body: { idToken: string, username: string }
 * Rate limited: max 5 per 15 menit per IP.
 */
router.post('/', registerLimiter, async (req, res) => {
  const { idToken, username, referralCode } = req.body;

  if (!idToken || typeof username !== 'string' || !username.trim()) {
    return res.status(400).json({ error: 'INVALID_REQUEST', message: 'idToken dan username diperlukan.' });
  }

  if (referralCode !== undefined && referralCode !== null && typeof referralCode !== 'string') {
    return res.status(400).json({ error: 'INVALID_REFERRAL_CODE', message: 'Format kode referral tidak valid.' });
  }

  const normalizedReferralCode = typeof referralCode === 'string'
    ? referralCode.trim().toUpperCase()
    : '';
  if (normalizedReferralCode && !CODE_PATTERN.test(normalizedReferralCode)) {
    return res.status(400).json({ error: 'INVALID_REFERRAL_CODE', message: 'Format kode referral tidak valid.' });
  }

  const cleanUsername = username.trim().normalize('NFC');
  if (cleanUsername.length < 3) {
    return res.status(400).json({ error: 'INVALID_USERNAME', message: 'Username minimal 3 karakter.' });
  }
  if (!isValidUsernameFormat(cleanUsername)) {
    return res.status(400).json({
      error: 'INVALID_USERNAME',
      message: 'Username hanya boleh berisi huruf, angka, dan spasi.',
    });
  }

  try {
    const decoded = await auth.verifyIdToken(idToken);
    const uid = decoded.uid;

    // Check if user record already exists
    const snap = await db.ref(`users/${uid}`).once('value');
    if (snap.exists()) {
      return res.status(200).json({ success: true, message: 'User sudah ada.' });
    }
    if (!isGmailAddress(decoded.email)) {
      return res.status(400).json({
        error: 'GMAIL_REQUIRED',
        message: 'Gunakan alamat email dengan domain @gmail.com.',
      });
    }

    let referrerId = null;
    if (normalizedReferralCode) {
      const codeSnap = await db.ref(`referral_codes/${normalizedReferralCode}`).once('value');
      referrerId = codeSnap.child('user_id').val();
      if (!referrerId || referrerId === uid) {
        if (!referrerId) {
          return res.status(400).json({ error: 'INVALID_REFERRAL_CODE', message: 'Kode referral tidak ditemukan.' });
        }
        referrerId = null;
      } else {
        const referrerSnap = await db.ref(`users/${referrerId}`).once('value');
        if (!referrerSnap.exists()) {
          return res.status(400).json({ error: 'INVALID_REFERRAL_CODE', message: 'Kode referral tidak ditemukan.' });
        }
      }
    }

    const ownReferralCode = await createUniqueReferralCode(uid);

    // Generate unique 10-digit numeric account ID
    const accountId = await generateUniqueAccountId();

    const updates = {
      [`users/${uid}`]: {
        username: cleanUsername,
        username_lower: cleanUsername.toLowerCase(),
        created_at: Date.now(),
        balance: 0,
        withdrawable_balance: 0,
        referral_code: ownReferralCode,
        account_id: accountId,
      },
      [`account_ids/${accountId}`]: uid,
    };

    if (referrerId) {
      const joinedAt = Date.now();
      updates[`referral_attributions/${uid}`] = { referrer_id: referrerId, created_at: joinedAt };
      updates[`referrals/${referrerId}/${uid}`] = {
        username: cleanUsername,
        joined_at: joinedAt,
      };
    }

    await db.ref('/').update(updates);

    // Update account_id index dari reserved ke uid
    await db.ref(`account_ids/${accountId}`).set(uid);

    return res.status(201).json({ success: true });
  } catch (err) {
    if (err.code && err.code.startsWith('auth/')) {
      return res.status(401).json({ error: 'UNAUTHORIZED', message: 'Token tidak valid.' });
    }
    console.error('[registerRoute] Error:', err.message);
    return res.status(500).json({ error: 'SERVER_ERROR', message: 'Gagal membuat akun.' });
  }
});

module.exports = router;
