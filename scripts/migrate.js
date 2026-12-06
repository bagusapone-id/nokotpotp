'use strict';
/**
 * migrate.js
 * Migrasi penuh dari database lama (nokotpotp) ke struktur baru (ratunokos)
 * OUTPUT: migrated-db.json, auth-import.json, migration-report.md
 * TIDAK melakukan push/deploy ke Firebase.
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

// ── Load data lama ─────────────────────────────────────────────────────────
const OLD_DB_PATH = path.join(__dirname, '..', 'nokotpotp-default-rtdb-export (7).json');
const old = JSON.parse(fs.readFileSync(OLD_DB_PATH, 'utf8'));

// ── Helpers ────────────────────────────────────────────────────────────────
function generateAccountId() {
  return 'RATUID' + String(Math.floor(10000000 + Math.random() * 90000000));
}

function generateOrderId() {
  const now = new Date();
  const dateStr = now.toISOString().slice(0, 10).replace(/-/g, '');
  const rand = Math.random().toString(36).substring(2, 8).toUpperCase();
  return `ORD-${dateStr}-${rand}`;
}

function generateDepositId() {
  // Format baru pakai Firebase push key style
  const chars = '-0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ_abcdefghijklmnopqrstuvwxyz';
  let id = '-';
  for (let i = 0; i < 19; i++) id += chars[Math.floor(Math.random() * chars.length)];
  return id;
}

// ── Tracking ───────────────────────────────────────────────────────────────
const report = {
  totalUsers: 0,
  totalOrders: 0,
  totalDeposits: 0,
  activeOrdersRefunded: 0,
  totalRefundAmount: 0,
  stockReleased: 0,
  stockAvailable: 0,
  referralCodesRenamed: 0,
  warnings: [],
  balanceBefore: 0,
  balanceAfter: 0,
  mapping: {
    referralCodes: 'NOKOTP* → RATU* (5 char suffix dipertahankan)',
    depositFields: 'deposit_id → depositId sebagai Firebase key, tambah gateway=kasera',
    orderFields: 'sama, aktif → CANCELLED + is_refunded=true',
    userFields: 'tambah account_id, referral_balance=0, referral_code NOKOTP→RATU',
    stockFields: 'LOCKED → AVAILABLE, tambah phone_stock_counts index',
  }
};

// ── New DB structure ───────────────────────────────────────────────────────
const newDb = {
  users: {},
  deposits: {},
  orders: {},
  phone_stocks: {},
  phone_stock_counts: {},
  phone_stock_numbers: {},
  referral_codes: {},
  referral_attributions: {},
  referrals: {},
  countries: {},
  tabs: {},
  notifications: {},
  events: {},
  account_ids: {},
  withdrawal_requests: {},
  admin_audit_logs: {},
};

// ── 1. Referral code mapping (NOKOTP* → RATU*) ────────────────────────────
const codeMapping = {}; // oldCode → newCode
Object.entries(old.referral_codes || {}).forEach(([code, val]) => {
  let newCode = code;
  if (code.startsWith('NOKOTP')) {
    // NOKOTP + 5char → RATU + 5char
    newCode = 'RATU' + code.slice(6); // ambil suffix setelah NOKOTP
    report.referralCodesRenamed++;
  }
  codeMapping[code] = newCode;
  newDb.referral_codes[newCode] = val;
});

// ── 2. Migrasi Users ───────────────────────────────────────────────────────
const usedAccountIds = new Set();
function uniqueAccountId() {
  let id;
  do { id = generateAccountId(); } while (usedAccountIds.has(id));
  usedAccountIds.add(id);
  return id;
}

Object.entries(old.users || {}).forEach(([uid, u]) => {
  report.totalUsers++;
  report.balanceBefore += (u.balance || 0);

  const oldCode = u.referral_code || '';
  const newCode = codeMapping[oldCode] || oldCode.replace('NOKOTP', 'RATU');
  const accountId = uniqueAccountId();

  newDb.users[uid] = {
    username: u.username || '',
    username_lower: u.username_lower || (u.username || '').toLowerCase(),
    created_at: u.created_at || Date.now(),
    balance: u.balance || 0,
    withdrawable_balance: u.withdrawable_balance !== undefined ? u.withdrawable_balance : (u.balance || 0),
    referral_balance: 0,
    referral_code: newCode,
    account_id: accountId,
  };

  // Copy extra fields kalau ada
  ['order_refunds', 'deposit_credits', 'referral_earnings', 'admin_balance_adjustments',
   'deposit_bonus_reset_at', 'withdrawal_refunds', 'banned', 'ban_reason',
   'appeal_pending', 'appeal_at'].forEach(field => {
    if (u[field] !== undefined) newDb.users[uid][field] = u[field];
  });

  newDb.account_ids[accountId] = uid;

  // Update referral_codes index dengan uid yang benar
  if (newCode && newDb.referral_codes[newCode]) {
    newDb.referral_codes[newCode] = { user_id: uid, created_at: u.created_at || Date.now() };
  }
});

// ── 3. Migrasi Deposits ────────────────────────────────────────────────────
// Deposit lama: { amount, completed_at, created_at, deposit_id (=order_id Kasera),
//                expired_at, fee, order_id (=Kasera txn external_id), payment_link,
//                payment_method, qr_string, status, total_payment, txn_id, user_id, va_number }
// Deposit baru: Firebase key = depositId, field: amount, created_at, status,
//               user_id, username, order_id (=DEP-{key}), txn_id, gateway=kasera,
//               payment_method, total_payment, fee_handling, credited, etc.

const oldDepositKeyByOrderId = {}; // order_id lama → firebase key baru

Object.entries(old.deposits || {}).forEach(([oldKey, d]) => {
  report.totalDeposits++;

  // Generate new Firebase key untuk deposit
  const newKey = generateDepositId();
  const orderId = `DEP-${newKey}`;
  oldDepositKeyByOrderId[d.order_id || d.deposit_id || oldKey] = newKey;

  const uid = d.user_id;
  const user = newDb.users[uid];
  const username = user ? user.username : (d.username || uid);

  const newDeposit = {
    user_id: uid,
    username,
    amount: d.amount || 0,
    created_at: d.created_at || Date.now(),
    status: d.status || 'PENDING',
    order_id: orderId,
    txn_id: d.txn_id || d.deposit_id || '',
    gateway: 'kasera',
    payment_method: d.payment_method || '',
    total_payment: d.total_payment || d.amount || 0,
    credited: d.amount || 0,
    first_deposit_bonus: 0,
    first_deposit_bonus_applied: false,
    first_deposit_bonus_rate: 0,
    referral_commission: 0,
  };

  if (d.completed_at) newDeposit.completed_at = d.completed_at;
  if (d.expired_at) newDeposit.expired_at = d.expired_at;
  if (d.fee !== undefined) newDeposit.fee = d.fee;

  newDb.deposits[newKey] = newDeposit;
});

// ── 4. Migrasi Orders ──────────────────────────────────────────────────────
// Active orders → refund ke saldo user, ubah status CANCELLED + is_refunded=true
const ACTIVE_STATUSES = ['WAITING_OTP', 'OTP_REQUESTED'];

Object.entries(old.orders || {}).forEach(([orderId, o]) => {
  report.totalOrders++;
  const isActive = ACTIVE_STATUSES.includes(o.status);
  const uid = o.user_id;

  if (isActive) {
    // Refund ke saldo user
    report.activeOrdersRefunded++;
    const refundAmount = o.price || 0;
    report.totalRefundAmount += refundAmount;

    if (uid && newDb.users[uid]) {
      const u = newDb.users[uid];
      u.balance = (u.balance || 0) + refundAmount;
      u.withdrawable_balance = (u.withdrawable_balance || 0) + refundAmount;
      // Track refund
      if (!u.order_refunds) u.order_refunds = {};
      u.order_refunds[orderId] = Date.now();
    } else {
      report.warnings.push(`Order ${orderId} uid=${uid} tidak ditemukan di users — refund tidak bisa dilakukan`);
    }

    newDb.orders[orderId] = {
      ...o,
      status: 'CANCELLED',
      is_refunded: true,
      cancelled_at: Date.now(),
      cancel_reason: 'Migrasi sistem — refund otomatis',
    };
  } else {
    newDb.orders[orderId] = { ...o };
  }
});

// ── 5. Migrasi Phone Stocks ────────────────────────────────────────────────
// LOCKED → AVAILABLE, hapus locked_purchase_id
// Rebuild phone_stock_counts dan phone_stock_numbers

function phoneNumberIndexKey(number) {
  return String(number || '').replace(/\D/g, '').slice(-12) || String(number);
}

const stockCountsByCountry = {};

Object.entries(old.phone_stocks || {}).forEach(([stockId, s]) => {
  let newStatus = s.status;

  if (s.status === 'LOCKED') {
    newStatus = 'AVAILABLE';
    report.stockReleased++;
  }
  if (s.status === 'AVAILABLE') {
    report.stockAvailable++;
  }

  const newStock = {
    country_key: s.country_key,
    number: s.number,
    status: newStatus,
  };

  newDb.phone_stocks[stockId] = newStock;

  if (newStatus === 'AVAILABLE') {
    // Update count
    stockCountsByCountry[s.country_key] = (stockCountsByCountry[s.country_key] || 0) + 1;
    // Index nomor
    const numKey = phoneNumberIndexKey(s.number);
    newDb.phone_stock_numbers[numKey] = stockId;
  }
});

newDb.phone_stock_counts = stockCountsByCountry;
report.stockAvailable += report.stockReleased; // total setelah release

// ── 6. Migrasi Referral Attributions ──────────────────────────────────────
Object.entries(old.referral_attributions || {}).forEach(([uid, attr]) => {
  newDb.referral_attributions[uid] = attr;
});

// ── 7. Migrasi Referrals ───────────────────────────────────────────────────
Object.entries(old.referrals || {}).forEach(([referrerId, refs]) => {
  newDb.referrals[referrerId] = refs;
});

// ── 8. Copy Countries, Tabs, Notifications, Events ───────────────────────
['countries', 'tabs', 'notifications', 'events'].forEach(node => {
  if (old[node]) newDb[node] = JSON.parse(JSON.stringify(old[node]));
});

// ── 9. Migrasi Withdrawal Requests ───────────────────────────────────────
Object.entries(old.withdrawal_requests || {}).forEach(([uid, reqs]) => {
  newDb.withdrawal_requests[uid] = reqs;
});

// ── 10. Migrasi Admin Audit Logs ─────────────────────────────────────────
if (old.admin_audit_logs) {
  newDb.admin_audit_logs = JSON.parse(JSON.stringify(old.admin_audit_logs));
}

// ── 11. Validasi ──────────────────────────────────────────────────────────
// Hitung total balance setelah migrasi
Object.values(newDb.users).forEach(u => { report.balanceAfter += (u.balance || 0); });

// Cek orphan orders
Object.entries(newDb.orders).forEach(([orderId, o]) => {
  if (o.user_id && !newDb.users[o.user_id]) {
    report.warnings.push(`Order ${orderId} punya user_id=${o.user_id} yang tidak ada di users`);
  }
});

// Cek orphan deposits
Object.entries(newDb.deposits).forEach(([depId, d]) => {
  if (d.user_id && !newDb.users[d.user_id]) {
    report.warnings.push(`Deposit ${depId} punya user_id=${d.user_id} yang tidak ada di users`);
  }
});

// Balance check
const balanceDiff = report.balanceAfter - report.balanceBefore - report.totalRefundAmount;
if (Math.abs(balanceDiff) > 0) {
  report.warnings.push(`Balance mismatch: before=${report.balanceBefore} refund=${report.totalRefundAmount} after=${report.balanceAfter} diff=${balanceDiff}`);
}

// ── 12. Auth Import Format ────────────────────────────────────────────────
// Firebase Auth import format untuk firebase CLI
const authImport = {
  users: Object.entries(old.users || {}).map(([uid, u]) => ({
    localId: uid,
    displayName: u.username || '',
    createdAt: String(u.created_at || Date.now()),
    // Password hash tidak ada di RTDB — user perlu reset password
    // atau import dari Firebase Auth export terpisah
    providerUserInfo: [],
    validSince: String(Math.floor((u.created_at || Date.now()) / 1000)),
  })),
};

// ── 13. Output ────────────────────────────────────────────────────────────
const outputDir = path.join(__dirname, '..', 'migration-output');
if (!fs.existsSync(outputDir)) fs.mkdirSync(outputDir);

// migrated-db.json
fs.writeFileSync(
  path.join(outputDir, 'migrated-db.json'),
  JSON.stringify(newDb, null, 2),
  'utf8'
);
console.log('✅ migrated-db.json written');

// auth-import.json
fs.writeFileSync(
  path.join(outputDir, 'auth-import.json'),
  JSON.stringify(authImport, null, 2),
  'utf8'
);
console.log('✅ auth-import.json written');

// migration-report.md
const reportMd = `# Migration Report
Generated: ${new Date().toISOString()}

## Summary

| Metric | Value |
|--------|-------|
| Total Users | ${report.totalUsers} |
| Total Orders | ${report.totalOrders} |
| Total Deposits | ${report.totalDeposits} |
| Active Orders Refunded | ${report.activeOrdersRefunded} |
| Total Refund Amount | Rp ${report.totalRefundAmount.toLocaleString('id-ID')} |
| Stock Released (LOCKED→AVAILABLE) | ${report.stockReleased} |
| Total Available Stock After | ${report.stockAvailable} |
| Referral Codes Renamed (NOKOTP→RATU) | ${report.referralCodesRenamed} |

## Balance Validation

| | Amount |
|--|--|
| Total Balance Before | Rp ${report.balanceBefore.toLocaleString('id-ID')} |
| Total Refund Added | Rp ${report.totalRefundAmount.toLocaleString('id-ID')} |
| Total Balance After | Rp ${report.balanceAfter.toLocaleString('id-ID')} |
| Difference | Rp ${(report.balanceAfter - report.balanceBefore - report.totalRefundAmount).toLocaleString('id-ID')} |

${report.balanceAfter === report.balanceBefore + report.totalRefundAmount ? '✅ Balance validation PASSED' : '❌ Balance validation FAILED'}

## Structural Mapping

| Node | Old → New |
|------|-----------|
| users | Tambah: account_id, referral_balance=0. Rename referral_code NOKOTP→RATU |
| deposits | Firebase key baru, tambah gateway=kasera, credited, bonus fields |
| orders | Aktif (WAITING_OTP/OTP_REQUESTED) → CANCELLED + is_refunded=true |
| phone_stocks | LOCKED → AVAILABLE, rebuild phone_stock_counts + phone_stock_numbers |
| referral_codes | NOKOTP* → RATU* |
| withdrawal_requests | Copy as-is |
| countries/tabs/notifications | Copy as-is |

## Field Mapping Detail

### users
| Old Field | New Field | Notes |
|-----------|-----------|-------|
| balance | balance | sama |
| withdrawable_balance | withdrawable_balance | sama |
| (tidak ada) | referral_balance | default 0 |
| referral_code | referral_code | NOKOTP→RATU prefix |
| (tidak ada) | account_id | RATUID + 8 digit baru |
| username | username | sama |
| created_at | created_at | sama |

### deposits
| Old Field | New Field | Notes |
|-----------|-----------|-------|
| (Firebase key) | (Firebase key baru) | regenerate |
| deposit_id | txn_id | Kasera transaction ID |
| order_id | order_id | format DEP-{newKey} |
| amount | amount | sama |
| status | status | sama |
| payment_method | payment_method | sama |
| total_payment | total_payment | sama |
| (tidak ada) | gateway | kasera |
| (tidak ada) | credited | = amount |
| (tidak ada) | first_deposit_bonus | 0 |

### phone_stocks
| Old Status | New Status | Alasan |
|------------|------------|--------|
| AVAILABLE | AVAILABLE | sama |
| LOCKED | AVAILABLE | order aktif di-cancel + refund |
| BURNED | BURNED | sama |

## Active Orders Refunded
${report.activeOrdersRefunded} order aktif di-cancel dan di-refund ke saldo user.
Total nominal refund: Rp ${report.totalRefundAmount.toLocaleString('id-ID')}

## Warnings (${report.warnings.length})
${report.warnings.length === 0 ? '_Tidak ada warning_' : report.warnings.map(w => `- ⚠️ ${w}`).join('\n')}

## Auth Import Notes
File \`auth-import.json\` berisi daftar user UID dan display name.
**PENTING:** File ini tidak berisi password hash dari RTDB.
Untuk import password, gunakan Firebase Auth export terpisah dari project lama
dengan perintah:
\`\`\`
firebase auth:export auth-export.json --format=json
firebase auth:import auth-export.json --hash-algo=SCRYPT \\
  --hash-key=vFk6l84OVLFhBut8NbZRXmsYJDhH2IAUgFPPa3c7FViwy5d//f7vMHVKzDAF4OrrQrF0P8dUuaL+lzIwVshuKw== \\
  --salt-separator=Bw== \\
  --rounds=8 \\
  --mem-cost=14
\`\`\`

## How to Deploy
1. Review \`migrated-db.json\` dan \`auth-import.json\`
2. Import auth: \`firebase auth:import migration-output/auth-export.json --hash-algo=SCRYPT ...\`
3. Import DB: \`firebase database:set / migration-output/migrated-db.json\`
4. Upload Firebase rules: \`firebase deploy --only database:rules\`
`;

fs.writeFileSync(
  path.join(outputDir, 'migration-report.md'),
  reportMd,
  'utf8'
);
console.log('✅ migration-report.md written');
console.log('\n📊 Summary:');
console.log(`   Users: ${report.totalUsers}`);
console.log(`   Orders: ${report.totalOrders} (${report.activeOrdersRefunded} refunded)`);
console.log(`   Deposits: ${report.totalDeposits}`);
console.log(`   Refund total: Rp ${report.totalRefundAmount.toLocaleString('id-ID')}`);
console.log(`   Stock released: ${report.stockReleased}`);
console.log(`   Warnings: ${report.warnings.length}`);
console.log(`   Balance: ${report.balanceBefore} + ${report.totalRefundAmount} refund = ${report.balanceAfter} (${report.balanceAfter === report.balanceBefore + report.totalRefundAmount ? '✅' : '❌'})`);
console.log('\nOutput files in migration-output/');
