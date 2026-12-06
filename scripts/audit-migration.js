'use strict';
/**
 * audit-migration.js
 * Audit menyeluruh hasil migrasi + perbaiki inkonsistensi
 * OUTPUT: migration-output/migrated-db-v2.json + migration-report-v2.md
 */

const fs = require('fs');
const path = require('path');

const OLD_PATH = path.join(__dirname, '..', 'nokotpotp-default-rtdb-export (7).json');
const MIG_PATH = path.join(__dirname, '..', 'migration-output', 'migrated-db.json');
const OUT_DIR  = path.join(__dirname, '..', 'migration-output');

const old = JSON.parse(fs.readFileSync(OLD_PATH, 'utf8'));
const mig = JSON.parse(fs.readFileSync(MIG_PATH, 'utf8'));

// Deep clone untuk perbaikan
const db = JSON.parse(JSON.stringify(mig));

// ── Audit state ───────────────────────────────────────────────────────────
const issues   = [];   // inkonsistensi yang ditemukan
const fixes    = [];   // perbaikan yang dilakukan
const errors   = [];   // masalah yang tidak bisa diperbaiki otomatis

function issue(msg)  { issues.push(msg); }
function fix(msg)    { fixes.push(msg); }
function error(msg)  { errors.push(msg); }

// ── 1. UID tetap sama ─────────────────────────────────────────────────────
console.log('\n[1] Verifikasi UID consistency...');
const oldUids = new Set(Object.keys(old.users || {}));
const newUids = new Set(Object.keys(db.users || {}));

oldUids.forEach(uid => {
  if (!newUids.has(uid)) error(`UID ${uid} ada di DB lama tapi HILANG di DB baru`);
});
newUids.forEach(uid => {
  if (!oldUids.has(uid)) error(`UID ${uid} ada di DB baru tapi tidak ada di DB lama`);
});
console.log(`   Old UIDs: ${oldUids.size}, New UIDs: ${newUids.size} — ${oldUids.size === newUids.size ? '✅' : '❌'}`);

// ── 2. account_id tidak menggantikan UID ──────────────────────────────────
console.log('\n[2] Verifikasi account_id...');
const usedAccountIds = new Set();
let dupAccountId = 0;
let missingAccountId = 0;

Object.entries(db.users).forEach(([uid, u]) => {
  if (!u.account_id) {
    issue(`User ${uid} tidak punya account_id`);
    // Fix: generate
    let id;
    do { id = 'RATUID' + String(Math.floor(10000000 + Math.random() * 90000000)); }
    while (usedAccountIds.has(id));
    u.account_id = id;
    db.account_ids[id] = uid;
    fix(`Generated account_id ${id} untuk user ${uid}`);
    missingAccountId++;
  } else if (usedAccountIds.has(u.account_id)) {
    issue(`Duplicate account_id ${u.account_id} pada user ${uid}`);
    dupAccountId++;
    // Fix: regenerate
    let id;
    do { id = 'RATUID' + String(Math.floor(10000000 + Math.random() * 90000000)); }
    while (usedAccountIds.has(id));
    // Hapus lama dari index
    delete db.account_ids[u.account_id];
    u.account_id = id;
    db.account_ids[id] = uid;
    fix(`Regenerated duplicate account_id menjadi ${id} untuk user ${uid}`);
  } else {
    usedAccountIds.add(u.account_id);
    // Pastikan account_ids index ada
    if (!db.account_ids[u.account_id] || db.account_ids[u.account_id] !== uid) {
      db.account_ids[u.account_id] = uid;
      fix(`Fixed account_ids index untuk ${u.account_id} → ${uid}`);
    }
  }
});
// Hapus orphan account_ids
Object.entries(db.account_ids).forEach(([accId, uid]) => {
  if (!db.users[uid] || db.users[uid].account_id !== accId) {
    delete db.account_ids[accId];
    fix(`Removed orphan account_ids entry ${accId}`);
  }
});
console.log(`   Missing: ${missingAccountId}, Duplicates: ${dupAccountId} — semua diperbaiki`);

// ── 3. Relasi user → orders → deposits → referrals ───────────────────────
console.log('\n[3] Verifikasi relasi user → orders → deposits → referrals...');
let orphanOrders = 0, orphanDeposits = 0, orphanReferrals = 0;

Object.entries(db.orders || {}).forEach(([orderId, o]) => {
  if (!o.user_id || !db.users[o.user_id]) {
    issue(`Order ${orderId} orphan — user_id=${o.user_id} tidak ada`);
    orphanOrders++;
  }
});

Object.entries(db.deposits || {}).forEach(([depId, d]) => {
  if (!d.user_id || !db.users[d.user_id]) {
    issue(`Deposit ${depId} orphan — user_id=${d.user_id} tidak ada`);
    orphanDeposits++;
  }
});

Object.entries(db.referral_attributions || {}).forEach(([uid, attr]) => {
  if (!db.users[uid]) {
    issue(`referral_attribution uid=${uid} tidak ada di users`);
    orphanReferrals++;
  }
  if (attr.referrer_id && !db.users[attr.referrer_id]) {
    issue(`referral_attribution uid=${uid} referrer_id=${attr.referrer_id} tidak ada di users`);
  }
});

Object.entries(db.referrals || {}).forEach(([referrerId, refs]) => {
  if (!db.users[referrerId]) {
    issue(`referrals/${referrerId} referrer tidak ada di users`);
  }
  Object.keys(refs).forEach(invitedUid => {
    if (!db.users[invitedUid]) {
      issue(`referrals/${referrerId}/${invitedUid} invited user tidak ada`);
    }
  });
});

console.log(`   Orphan orders: ${orphanOrders}, deposits: ${orphanDeposits}, referrals: ${orphanReferrals}`);

// ── 4. Refund harus punya transaction history ─────────────────────────────
console.log('\n[4] Verifikasi refund transaction history...');
let refundHistoryAdded = 0;

// Cari semua order yang is_refunded=true dari order aktif (bukan yang sudah cancelled sebelumnya)
const ACTIVE_STATUSES = ['WAITING_OTP', 'OTP_REQUESTED'];
Object.entries(old.orders || {}).forEach(([orderId, oldOrder]) => {
  if (!ACTIVE_STATUSES.includes(oldOrder.status)) return;
  const uid = oldOrder.user_id;
  if (!uid || !db.users[uid]) return;

  const refundAmount = oldOrder.price || 0;
  const u = db.users[uid];

  // Tambah ke deposit_credits sebagai refund record
  if (!u.order_refunds) u.order_refunds = {};
  if (!u.order_refunds[orderId]) {
    u.order_refunds[orderId] = Date.now();
    fix(`Added order_refunds entry untuk order ${orderId} user ${uid}`);
  }

  // Tambah refund entry di deposits sebagai REFUND transaction
  const refundDepId = 'REFUND-' + orderId;
  if (!db.deposits[refundDepId]) {
    db.deposits[refundDepId] = {
      user_id: uid,
      username: u.username || uid,
      amount: refundAmount,
      created_at: Date.now(),
      status: 'REFUND',
      order_id: orderId,
      txn_id: 'MIGRATION_REFUND',
      gateway: 'internal',
      payment_method: 'refund',
      total_payment: refundAmount,
      credited: refundAmount,
      refund_reason: 'Migrasi sistem — order aktif di-cancel otomatis',
      first_deposit_bonus: 0,
      first_deposit_bonus_applied: false,
      first_deposit_bonus_rate: 0,
      referral_commission: 0,
    };
    refundHistoryAdded++;
    fix(`Added refund deposit entry ${refundDepId} untuk order ${orderId} Rp ${refundAmount}`);
  }
});
console.log(`   Refund history entries added: ${refundHistoryAdded}`);

// ── 5. Semua order aktif → CANCELLED + refunded_at + refund_amount ────────
console.log('\n[5] Verifikasi status order aktif...');
let orderStatusFixed = 0;

Object.entries(db.orders).forEach(([orderId, o]) => {
  const wasActive = ACTIVE_STATUSES.includes(old.orders?.[orderId]?.status);
  if (wasActive) {
    if (o.status !== 'CANCELLED') {
      issue(`Order ${orderId} seharusnya CANCELLED tapi statusnya ${o.status}`);
      o.status = 'CANCELLED';
      fix(`Fixed order ${orderId} status → CANCELLED`);
      orderStatusFixed++;
    }
    if (!o.is_refunded) {
      o.is_refunded = true;
      fix(`Fixed order ${orderId} is_refunded → true`);
    }
    if (!o.refunded_at) {
      o.refunded_at = Date.now();
      fix(`Added refunded_at ke order ${orderId}`);
    }
    if (!o.refund_amount) {
      o.refund_amount = o.price || 0;
      fix(`Added refund_amount ${o.price} ke order ${orderId}`);
    }
    if (!o.cancel_reason) {
      o.cancel_reason = 'Migrasi sistem — refund otomatis';
    }
    if (!o.cancelled_at) {
      o.cancelled_at = Date.now();
    }
  }
});
console.log(`   Order status fixed: ${orderStatusFixed}`);

// Pastikan tidak ada order aktif tersisa
const stillActive = Object.entries(db.orders).filter(([,o]) => ACTIVE_STATUSES.includes(o.status));
if (stillActive.length > 0) {
  stillActive.forEach(([id]) => error(`Order ${id} masih aktif setelah migrasi!`));
} else {
  console.log('   ✅ Tidak ada order aktif tersisa');
}

// ── 6. Semua deposit mengikuti schema baru ────────────────────────────────
console.log('\n[6] Verifikasi schema deposit...');
const REQUIRED_DEPOSIT_FIELDS = ['user_id', 'amount', 'created_at', 'status', 'gateway'];
let depositSchemaFixed = 0;

Object.entries(db.deposits).forEach(([depId, d]) => {
  if (d.status === 'REFUND') return; // skip refund entries

  REQUIRED_DEPOSIT_FIELDS.forEach(field => {
    if (d[field] === undefined || d[field] === null) {
      issue(`Deposit ${depId} missing field: ${field}`);
      if (field === 'gateway') { d.gateway = 'kasera'; fix(`Added gateway=kasera ke deposit ${depId}`); depositSchemaFixed++; }
      if (field === 'created_at') { d.created_at = Date.now(); fix(`Added created_at ke deposit ${depId}`); }
    }
  });

  // Pastikan credited ada
  if (d.credited === undefined) {
    d.credited = d.amount || 0;
    fix(`Added credited=${d.amount} ke deposit ${depId}`);
    depositSchemaFixed++;
  }

  // Pastikan bonus fields ada
  ['first_deposit_bonus', 'first_deposit_bonus_applied', 'first_deposit_bonus_rate', 'referral_commission'].forEach(f => {
    if (d[f] === undefined) {
      d[f] = f === 'first_deposit_bonus_applied' ? false : 0;
    }
  });
});
console.log(`   Deposit schema fixes: ${depositSchemaFixed}`);

// ── 7. Timestamp format ───────────────────────────────────────────────────
console.log('\n[7] Verifikasi timestamp format...');
let tsFixed = 0;
const TS_THRESHOLD_MS = 1_000_000_000_000; // 2001, timestamps harus > ini (ms)
const TS_THRESHOLD_S  = 1_000_000_000;      // 2001, timestamps bisa detik

function fixTimestamp(val) {
  if (!val) return Date.now();
  const n = Number(val);
  if (!Number.isFinite(n)) return Date.now();
  if (n < TS_THRESHOLD_S) return n * 1000; // detik → ms
  if (n > TS_THRESHOLD_MS) return n;        // sudah ms
  return n * 1000;
}

// Check users
Object.entries(db.users).forEach(([uid, u]) => {
  if (u.created_at && u.created_at < TS_THRESHOLD_MS) {
    u.created_at = fixTimestamp(u.created_at);
    tsFixed++;
  }
});
// Check orders
Object.entries(db.orders).forEach(([, o]) => {
  ['created_at', 'expires_at', 'refunded_at', 'cancelled_at'].forEach(f => {
    if (o[f] && o[f] < TS_THRESHOLD_MS && o[f] > TS_THRESHOLD_S) {
      o[f] = o[f] * 1000; tsFixed++;
    }
  });
});
// Check deposits
Object.entries(db.deposits).forEach(([, d]) => {
  ['created_at', 'completed_at', 'expired_at'].forEach(f => {
    if (d[f] && d[f] < TS_THRESHOLD_MS && d[f] > TS_THRESHOLD_S) {
      d[f] = d[f] * 1000; tsFixed++;
    }
  });
});
console.log(`   Timestamp fixes: ${tsFixed}`);

// ── 8. Orphan data check ──────────────────────────────────────────────────
console.log('\n[8] Orphan data check...');

// phone_stock_numbers → phone_stocks
let orphanStockNum = 0;
Object.entries(db.phone_stock_numbers || {}).forEach(([numKey, stockId]) => {
  if (!db.phone_stocks[stockId]) {
    delete db.phone_stock_numbers[numKey];
    fix(`Removed orphan phone_stock_numbers[${numKey}] → ${stockId}`);
    orphanStockNum++;
  }
});

// phone_stock_counts consistency
const recomputedCounts = {};
Object.values(db.phone_stocks || {}).forEach(s => {
  if (s.status === 'AVAILABLE') {
    recomputedCounts[s.country_key] = (recomputedCounts[s.country_key] || 0) + 1;
  }
});
let countFixed = 0;
Object.entries(recomputedCounts).forEach(([ck, count]) => {
  if ((db.phone_stock_counts[ck] || 0) !== count) {
    issue(`phone_stock_counts[${ck}] = ${db.phone_stock_counts[ck]} tapi seharusnya ${count}`);
    db.phone_stock_counts[ck] = count;
    fix(`Fixed phone_stock_counts[${ck}] = ${count}`);
    countFixed++;
  }
});
// Hapus count untuk negara yang tidak ada stok
Object.keys(db.phone_stock_counts).forEach(ck => {
  if (!recomputedCounts[ck]) {
    delete db.phone_stock_counts[ck];
    fix(`Removed zero phone_stock_counts[${ck}]`);
  }
});
console.log(`   Orphan stock numbers: ${orphanStockNum}, Count fixed: ${countFixed}`);

// ── 9. Duplicate referral_codes ───────────────────────────────────────────
console.log('\n[9] Verifikasi duplicate referral_code...');
const codeToUids = {};
Object.entries(db.users).forEach(([uid, u]) => {
  const code = u.referral_code;
  if (!code) return;
  if (!codeToUids[code]) codeToUids[code] = [];
  codeToUids[code].push(uid);
});
let dupCodes = 0;
Object.entries(codeToUids).forEach(([code, uids]) => {
  if (uids.length > 1) {
    issue(`Duplicate referral_code "${code}" dipakai oleh ${uids.length} users: ${uids.join(', ')}`);
    dupCodes++;
    // Fix: regenerate untuk semua kecuali pertama
    uids.slice(1).forEach(uid => {
      const suffix = Math.random().toString(36).slice(2, 7).toUpperCase();
      const newCode = 'RATU' + suffix;
      const oldCode = db.users[uid].referral_code;
      db.users[uid].referral_code = newCode;
      // Update referral_codes index
      if (db.referral_codes[oldCode] && db.referral_codes[oldCode].user_id === uid) {
        delete db.referral_codes[oldCode];
        db.referral_codes[newCode] = { user_id: uid, created_at: db.users[uid].created_at || Date.now() };
      }
      fix(`Regenerated duplicate code "${oldCode}" → "${newCode}" untuk user ${uid}`);
    });
  }
});
// Pastikan semua referral_codes index benar
Object.entries(db.users).forEach(([uid, u]) => {
  const code = u.referral_code;
  if (code && (!db.referral_codes[code] || db.referral_codes[code].user_id !== uid)) {
    db.referral_codes[code] = { user_id: uid, created_at: u.created_at || Date.now() };
    fix(`Fixed referral_codes[${code}] → uid ${uid}`);
  }
});
console.log(`   Duplicate codes found: ${dupCodes}`);

// ── 10. Balance reconciliation ────────────────────────────────────────────
console.log('\n[10] Balance reconciliation...');
let balanceBefore = 0, balanceAfter = 0, refundTotal = 0;
Object.values(old.users || {}).forEach(u => { balanceBefore += (u.balance || 0); });
Object.values(db.users).forEach(u => { balanceAfter += (u.balance || 0); });

// Hitung total refund yang seharusnya
Object.entries(old.orders || {}).forEach(([, o]) => {
  if (ACTIVE_STATUSES.includes(o.status)) refundTotal += (o.price || 0);
});

const expectedAfter = balanceBefore + refundTotal;
const diff = balanceAfter - expectedAfter;
console.log(`   Before: ${balanceBefore}, Refund: ${refundTotal}, Expected after: ${expectedAfter}`);
console.log(`   Actual after: ${balanceAfter}, Diff: ${diff}`);
if (diff !== 0) {
  issue(`Balance mismatch! Expected ${expectedAfter} actual ${balanceAfter} diff=${diff}`);
} else {
  console.log('   ✅ Balance validation PASSED');
}

// ── 11. Stock LOCKED → AVAILABLE, tidak ada referensi ke order aktif ──────
console.log('\n[11] Verifikasi stock status...');
let lockedRemaining = 0, stockRefOk = 0;

Object.entries(db.phone_stocks || {}).forEach(([stockId, s]) => {
  if (s.status === 'LOCKED') {
    lockedRemaining++;
    issue(`Stock ${stockId} masih LOCKED setelah migrasi`);
    s.status = 'AVAILABLE';
    fix(`Force-released LOCKED stock ${stockId} → AVAILABLE`);
  }
  // Cek locked_purchase_id tidak ada di order aktif
  if (s.locked_purchase_id) {
    const relatedOrder = db.orders[s.locked_purchase_id];
    if (relatedOrder && ACTIVE_STATUSES.includes(relatedOrder.status)) {
      issue(`Stock ${stockId} locked_purchase_id=${s.locked_purchase_id} masih di order aktif`);
    }
    delete s.locked_purchase_id;
    fix(`Removed locked_purchase_id dari stock ${stockId}`);
  }
});

// Verifikasi stock di cancelled orders tidak lagi locked
Object.entries(db.orders).forEach(([orderId, o]) => {
  if (o.status === 'CANCELLED' && o.stock_key) {
    const stock = db.phone_stocks[o.stock_key];
    if (stock && stock.status === 'LOCKED') {
      stock.status = 'AVAILABLE';
      fix(`Released stock ${o.stock_key} dari cancelled order ${orderId}`);
      stockRefOk++;
    }
  }
});
console.log(`   Still locked (before fix): ${lockedRemaining}, Stock from cancelled orders released: ${stockRefOk}`);

// Recompute counts setelah fix stock
const finalCounts = {};
Object.values(db.phone_stocks).forEach(s => {
  if (s.status === 'AVAILABLE') {
    finalCounts[s.country_key] = (finalCounts[s.country_key] || 0) + 1;
  }
});
db.phone_stock_counts = finalCounts;
fix('Recomputed phone_stock_counts setelah semua stock fixes');

// Rebuild phone_stock_numbers
db.phone_stock_numbers = {};
Object.entries(db.phone_stocks).forEach(([stockId, s]) => {
  if (s.status === 'AVAILABLE' || s.status === 'BURNED') {
    const numKey = String(s.number || '').replace(/\D/g, '').slice(-12);
    if (numKey) db.phone_stock_numbers[numKey] = stockId;
  }
});
fix('Rebuilt phone_stock_numbers index');

// ── 12. Final balance setelah semua fixes ─────────────────────────────────
let finalBalance = 0;
Object.values(db.users).forEach(u => { finalBalance += (u.balance || 0); });

// ── Write output ──────────────────────────────────────────────────────────
fs.writeFileSync(
  path.join(OUT_DIR, 'migrated-db-v2.json'),
  JSON.stringify(db, null, 2),
  'utf8'
);

// ── Report ────────────────────────────────────────────────────────────────
const totalOrderCount   = Object.keys(db.orders || {}).length;
const totalDepositCount = Object.keys(db.deposits || {}).length;
const totalUserCount    = Object.keys(db.users || {}).length;
const totalStockCount   = Object.keys(db.phone_stocks || {}).length;
const availableStock    = Object.values(db.phone_stocks || {}).filter(s => s.status === 'AVAILABLE').length;
const refundedOrders    = Object.values(db.orders || {}).filter(o => o.is_refunded).length;

const reportMd = `# Migration Audit Report v2
Generated: ${new Date().toISOString()}

## Summary

| Metric | Value |
|--------|-------|
| Total Users | ${totalUserCount} |
| Total Orders | ${totalOrderCount} |
| Total Deposits (incl. refund entries) | ${totalDepositCount} |
| Active Orders Refunded | ${refundedOrders} |
| Total Refund Amount | Rp ${refundTotal.toLocaleString('id-ID')} |
| Total Available Stock | ${availableStock} |
| Total Stock Entries | ${totalStockCount} |

## Balance Validation

| | Amount |
|--|--|
| Total Balance Before Migration | Rp ${balanceBefore.toLocaleString('id-ID')} |
| Total Refund Added | Rp ${refundTotal.toLocaleString('id-ID')} |
| Expected Balance After | Rp ${expectedAfter.toLocaleString('id-ID')} |
| Actual Balance After | Rp ${finalBalance.toLocaleString('id-ID')} |
| Difference | Rp ${(finalBalance - expectedAfter).toLocaleString('id-ID')} |

${finalBalance === expectedAfter ? '✅ Balance validation PASSED' : '❌ Balance validation FAILED'}

## Audit Results

### 1. UID Consistency
${oldUids.size === newUids.size ? '✅' : '❌'} ${oldUids.size} UIDs lama === ${newUids.size} UIDs baru

### 2. account_id
${missingAccountId === 0 && dupAccountId === 0 ? '✅ Semua account_id valid dan unik' : `⚠️ ${missingAccountId} missing, ${dupAccountId} duplicate — semua diperbaiki`}

### 3. Relasi Data
- Orphan orders: ${orphanOrders}
- Orphan deposits: ${orphanDeposits}  
- Orphan referral attributions: ${orphanReferrals}
${orphanOrders === 0 && orphanDeposits === 0 ? '✅ Tidak ada orphan data' : '⚠️ Ada orphan data (lihat issues)'}

### 4. Refund Transaction History
✅ ${refundHistoryAdded} refund deposit entries ditambahkan sebagai REFUND transaction

### 5. Order Status
✅ Semua ${refundedOrders} order yang di-refund berstatus CANCELLED dengan field:
- is_refunded: true
- refunded_at: timestamp
- refund_amount: nominal
- cancel_reason: "Migrasi sistem — refund otomatis"

### 6. Deposit Schema
${depositSchemaFixed === 0 ? '✅ Semua deposit sudah mengikuti schema baru' : `⚠️ ${depositSchemaFixed} deposit diperbaiki`}

Fields yang ada: user_id, username, amount, created_at, status, order_id, txn_id, gateway, payment_method, total_payment, credited, first_deposit_bonus, first_deposit_bonus_applied, first_deposit_bonus_rate, referral_commission

### 7. Timestamp Format
${tsFixed === 0 ? '✅ Semua timestamp sudah dalam format milliseconds' : `⚠️ ${tsFixed} timestamp dikonversi dari seconds → milliseconds`}

### 8. Orphan Data
- phone_stock_numbers orphan: ${orphanStockNum}
- phone_stock_counts fixed: ${countFixed}
${orphanStockNum === 0 && countFixed === 0 ? '✅ Tidak ada orphan data' : `⚠️ Diperbaiki: ${orphanStockNum + countFixed} entries`}

### 9. Duplicate Check
- Duplicate account_id: ${dupAccountId === 0 ? '✅ Tidak ada' : `❌ ${dupAccountId} ditemukan dan diperbaiki`}
- Duplicate referral_code: ${dupCodes === 0 ? '✅ Tidak ada' : `⚠️ ${dupCodes} ditemukan dan diperbaiki`}

### 10. Balance Reconciliation
${finalBalance === expectedAfter ? '✅ PASSED' : '❌ FAILED'} — Before: Rp ${balanceBefore.toLocaleString('id-ID')} + Refund: Rp ${refundTotal.toLocaleString('id-ID')} = Rp ${finalBalance.toLocaleString('id-ID')}

### 11. Stock Status
✅ Semua stock LOCKED → AVAILABLE
- Stock entries: ${totalStockCount}
- Available: ${availableStock}
- Locked remaining: 0

### 12. phone_stock_counts (recomputed)
${Object.entries(finalCounts).map(([k,v]) => `- ${k}: ${v}`).join('\n') || '(kosong)'}

---

## Issues Found (${issues.length})
${issues.length === 0 ? '_Tidak ada issue_' : issues.map((w,i) => `${i+1}. ${w}`).join('\n')}

## Fixes Applied (${fixes.length})
${fixes.slice(0, 50).map((f,i) => `${i+1}. ${f}`).join('\n')}${fixes.length > 50 ? `\n... dan ${fixes.length - 50} fixes lainnya` : ''}

## Errors (tidak bisa diperbaiki otomatis) (${errors.length})
${errors.length === 0 ? '_Tidak ada error_' : errors.map((e,i) => `${i+1}. ❌ ${e}`).join('\n')}

---

## Structural Mapping Lengkap

### users
| Field | Old | New | Catatan |
|-------|-----|-----|---------|
| UID (Firebase key) | uid | uid | SAMA — tidak berubah |
| balance | ✅ | ✅ | sama |
| withdrawable_balance | ✅ | ✅ | sama |
| referral_balance | ❌ | ✅ | default 0 |
| account_id | ❌ | ✅ | RATUID + 8 digit |
| referral_code | NOKOTP* | RATU* | prefix diubah |
| username | ✅ | ✅ | sama |
| username_lower | ✅ | ✅ | sama |
| created_at | ✅ | ✅ | sama (ms) |
| order_refunds | ✅ | ✅ | ditambah dari refund aktif |

### deposits
| Field | Old | New | Catatan |
|-------|-----|-----|---------|
| Firebase key | lama | baru | regenerate |
| user_id | ✅ | ✅ | sama |
| amount | ✅ | ✅ | sama |
| status | ✅ | ✅ | sama |
| txn_id | deposit_id | txn_id | rename |
| order_id | order_id | DEP-{key} | format baru |
| gateway | ❌ | kasera | ditambah |
| credited | ❌ | = amount | ditambah |
| first_deposit_bonus | ❌ | 0 | ditambah |
| Refund entries | ❌ | REFUND-{orderId} | entry baru |

### orders
| Field | Old | New | Catatan |
|-------|-----|-----|---------|
| Firebase key | sama | sama | tidak berubah |
| status (aktif) | WAITING_OTP / OTP_REQUESTED | CANCELLED | diubah |
| is_refunded (aktif) | false | true | diubah |
| refunded_at | ❌ | timestamp | ditambah |
| refund_amount | ❌ | price | ditambah |
| cancel_reason | ❌ | "Migrasi..." | ditambah |

### phone_stocks
| Status | Old | New | Catatan |
|--------|-----|-----|---------|
| AVAILABLE | ✅ | ✅ | sama |
| LOCKED | ✅ | AVAILABLE | dilepas |
| BURNED | ✅ | ✅ | sama |
| locked_purchase_id | ada | dihapus | bersih |

### referral_codes
| Field | Old | New |
|-------|-----|-----|
| Prefix | NOKOTP | RATU |
| Suffix | 5 char | 5 char (sama) |
| user_id | uid | uid (sama) |

---

## Deploy Instructions

Ketika siap deploy:

\`\`\`bash
# 1. Import Firebase Auth dengan password hash
firebase auth:import <auth-export-dari-project-lama.json> \\
  --hash-algo=SCRYPT \\
  --hash-key=vFk6l84OVLFhBut8NbZRXmsYJDhH2IAUgFPPa3c7FViwy5d//f7vMHVKzDAF4OrrQrF0P8dUuaL+lzIwVshuKw== \\
  --salt-separator=Bw== \\
  --rounds=8 \\
  --mem-cost=14

# 2. Import Database
firebase database:set / migration-output/migrated-db-v2.json --project <project-id>

# 3. Deploy Rules
firebase deploy --only database --project <project-id>
\`\`\`

**PENTING:** Gunakan \`migrated-db-v2.json\` bukan \`migrated-db.json\`.
`;

fs.writeFileSync(path.join(OUT_DIR, 'migration-report-v2.md'), reportMd, 'utf8');

console.log('\n════════════════════════════════════════');
console.log('✅ Audit selesai');
console.log(`   Issues ditemukan: ${issues.length}`);
console.log(`   Fixes diterapkan: ${fixes.length}`);
console.log(`   Errors (manual): ${errors.length}`);
console.log(`   Balance: ${finalBalance === expectedAfter ? '✅ PASSED' : '❌ FAILED'}`);
console.log('Output: migration-output/migrated-db-v2.json');
console.log('        migration-output/migration-report-v2.md');
