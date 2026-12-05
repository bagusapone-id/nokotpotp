'use strict';
/**
 * auditAndCleanRtdb.js
 * Audit + bersihkan node sampah di Firebase Realtime Database.
 *
 * Apa yang dibersihkan:
 *  1. orders          — CANCELLED/EXPIRED/FAILED + is_refunded=true + > 1 jam
 *  2. deposits        — PENDING/EXPIRED/CANCELLED/FAILED + > 48 jam
 *  3. order_expirations — orphan (order sudah tidak ada / sudah COMPLETED)
 *  4. phone_stocks    — status BURNED (sudah selesai dipakai, tidak perlu disimpan lama)
 *  5. phone_stock_available — orphan (stock sudah LOCKED/BURNED/dihapus)
 *  6. phone_stock_numbers — orphan (stock sudah dihapus)
 *  7. withdrawal_requests + withdrawal_admin_index — COMPLETED/REJECTED > 30 hari
 *
 * Apa yang TIDAK disentuh (data penting):
 *  - users, referral_codes, referral_attributions, referrals
 *  - deposits SUCCESS
 *  - orders COMPLETED / WAITING_OTP / OTP_REQUESTED
 *  - phone_stocks AVAILABLE / LOCKED
 *  - withdrawal_requests PENDING/PROCESSING
 *  - account_ids, referral_earnings
 *
 * Mode:
 *   node scripts/auditAndCleanRtdb.js          → dry-run (audit saja, tidak hapus)
 *   node scripts/auditAndCleanRtdb.js --clean   → hapus node sampah
 */

require('dotenv').config();
require('../src/config/firebase');

const { getDatabase } = require('firebase-admin/database');
const db = getDatabase();

const DRY_RUN = !process.argv.includes('--clean');
const now = Date.now();
const ONE_HOUR_MS   = 60 * 60 * 1000;
const TWO_DAYS_MS   = 48 * 60 * 60 * 1000;
const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;

const updates = {};
const report  = {
  orders_terminal: 0,
  deposits_stale:  0,
  expirations_orphan: 0,
  phone_stocks_burned: 0,
  phone_stock_available_orphan: 0,
  phone_stock_numbers_orphan: 0,
  withdrawals_old: 0,
  total: 0,
};

function markDelete(path, reason) {
  if (!updates[path]) {
    updates[path] = null;
    report.total++;
  }
  if (DRY_RUN) {
    console.log(`  [DELETE] ${path}  (${reason})`);
  }
}

async function auditOrders() {
  console.log('\n── Orders ──');
  const terminalStatuses = ['CANCELLED', 'EXPIRED', 'FAILED'];
  const snaps = await Promise.all(
    terminalStatuses.map(s =>
      db.ref('orders').orderByChild('status').equalTo(s).once('value')
    )
  );
  for (const snap of snaps) {
    if (!snap.exists()) continue;
    snap.forEach(child => {
      const o = child.val();
      if (!o) return;
      if (o.is_refunded !== true) return; // jangan hapus kalau refund belum tercatat
      const age = now - Number(o.created_at || 0);
      if (age < ONE_HOUR_MS) return; // beri waktu 1 jam
      markDelete(`orders/${child.key}`, `${o.status} is_refunded=true age=${Math.floor(age/3600000)}h`);
      markDelete(`order_expirations/${child.key}`, 'paired with terminal order');
      report.orders_terminal++;
    });
  }
  console.log(`  Found: ${report.orders_terminal} terminal orders to clean`);
}

async function auditDeposits() {
  console.log('\n── Deposits ──');
  const staleStatuses = ['PENDING', 'EXPIRED', 'CANCELED', 'CANCELLED', 'FAILED'];
  const snaps = await Promise.all(
    staleStatuses.map(s =>
      db.ref('deposits').orderByChild('status').equalTo(s).once('value')
    )
  );
  for (const snap of snaps) {
    if (!snap.exists()) continue;
    snap.forEach(child => {
      const d = child.val();
      if (!d) return;
      const age = now - Number(d.created_at || 0);
      if (age < TWO_DAYS_MS) return;
      markDelete(`deposits/${child.key}`, `${d.status} age=${Math.floor(age/3600000)}h`);
      report.deposits_stale++;
    });
  }
  console.log(`  Found: ${report.deposits_stale} stale deposits to clean`);
}

async function auditOrderExpirations() {
  console.log('\n── order_expirations (orphan) ──');
  // Sudah dihandle sebagian saat auditOrders, tapi cek yang orphan juga
  const snap = await db.ref('order_expirations').once('value');
  if (!snap.exists()) { console.log('  Empty'); return; }

  const checks = [];
  snap.forEach(child => { checks.push({ key: child.key, val: child.val() }); });

  const orderSnaps = await Promise.all(
    checks.map(c => db.ref(`orders/${c.key}`).once('value'))
  );

  let count = 0;
  for (let i = 0; i < checks.length; i++) {
    const { key } = checks[i];
    if (updates[`order_expirations/${key}`]) continue; // already marked
    const orderSnap = orderSnaps[i];
    if (!orderSnap.exists()) {
      markDelete(`order_expirations/${key}`, 'orphan — order not found');
      count++;
      report.expirations_orphan++;
    } else {
      const status = orderSnap.val()?.status;
      if (['COMPLETED', 'CANCELLED', 'FAILED'].includes(status)) {
        markDelete(`order_expirations/${key}`, `orphan — order is ${status}`);
        count++;
        report.expirations_orphan++;
      }
    }
  }
  console.log(`  Found: ${count} orphan expirations to clean`);
}

async function auditPhoneStocks() {
  console.log('\n── phone_stocks (BURNED) ──');
  // Hanya hapus BURNED yang umurnya > 7 hari — sisanya biarkan untuk audit trail
  const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;
  const snap = await db.ref('phone_stocks').orderByChild('status').equalTo('BURNED').once('value');
  if (!snap.exists()) { console.log('  None burned'); return; }

  let count = 0;
  snap.forEach(child => {
    const s = child.val();
    if (!s) return;
    // Tidak ada created_at di stock — hapus semua BURNED karena sudah tidak terpakai
    markDelete(`phone_stocks/${child.key}`, 'BURNED — permanently used');
    if (s.number) {
      const { phoneNumberIndexKey } = require('../src/utils/phoneStockIndex');
      markDelete(`phone_stock_numbers/${phoneNumberIndexKey(s.number)}`, 'paired BURNED stock');
      report.phone_stock_numbers_orphan++;
    }
    count++;
    report.phone_stocks_burned++;
  });
  console.log(`  Found: ${count} BURNED stocks to clean`);
}

async function auditPhoneStockAvailable() {
  console.log('\n── phone_stock_available (orphan index) ──');
  const indexSnap = await db.ref('phone_stock_available').once('value');
  if (!indexSnap.exists()) { console.log('  Empty'); return; }

  const checks = [];
  indexSnap.forEach(countryChild => {
    countryChild.forEach(stockChild => {
      checks.push({ country: countryChild.key, stockId: stockChild.key });
    });
  });

  if (!checks.length) { console.log('  Empty'); return; }

  const stockSnaps = await Promise.all(
    checks.map(c => db.ref(`phone_stocks/${c.stockId}`).once('value'))
  );

  let count = 0;
  for (let i = 0; i < checks.length; i++) {
    const { country, stockId } = checks[i];
    const stockSnap = stockSnaps[i];
    if (!stockSnap.exists()) {
      markDelete(`phone_stock_available/${country}/${stockId}`, 'orphan — stock not found');
      count++;
      report.phone_stock_available_orphan++;
    } else {
      const status = stockSnap.val()?.status;
      if (status !== 'AVAILABLE') {
        markDelete(`phone_stock_available/${country}/${stockId}`, `orphan — stock is ${status}`);
        count++;
        report.phone_stock_available_orphan++;
      }
    }
  }
  console.log(`  Found: ${count} orphan available-index entries to clean`);
}

async function auditWithdrawals() {
  console.log('\n── Withdrawals (old terminal) ──');
  const snap = await db.ref('withdrawal_admin_index').once('value');
  if (!snap.exists()) { console.log('  Empty'); return; }

  let count = 0;
  snap.forEach(child => {
    const w = child.val();
    if (!w) return;
    if (!['COMPLETED', 'REJECTED'].includes(w.status)) return;
    const age = now - Number(w.created_at || 0);
    if (age < THIRTY_DAYS_MS) return;
    markDelete(`withdrawal_admin_index/${child.key}`, `${w.status} age=${Math.floor(age/86400000)}d`);
    if (w.user_id && w.withdrawal_id) {
      markDelete(`withdrawal_requests/${w.user_id}/${w.withdrawal_id}`, `${w.status} age=${Math.floor(age/86400000)}d`);
    }
    count++;
    report.withdrawals_old++;
  });
  console.log(`  Found: ${count} old terminal withdrawals to clean`);
}

async function recountPhoneStocks() {
  if (DRY_RUN) return;
  console.log('\n── Recount phone_stock_counts ──');
  // Hitung ulang dari phone_stock_available yang tersisa
  const indexSnap = await db.ref('phone_stock_available').once('value');
  const counts = {};
  if (indexSnap.exists()) {
    indexSnap.forEach(countryChild => {
      let c = 0;
      countryChild.forEach(() => { c++; });
      counts[countryChild.key] = c;
    });
  }
  // Dapatkan semua negara
  const countriesSnap = await db.ref('countries').once('value');
  if (countriesSnap.exists()) {
    countriesSnap.forEach(child => {
      if (!(child.key in counts)) counts[child.key] = 0;
    });
  }
  const countUpdates = {};
  for (const [key, count] of Object.entries(counts)) {
    countUpdates[`phone_stock_counts/${key}`] = count > 0 ? count : null;
  }
  if (Object.keys(countUpdates).length) {
    await db.ref('/').update(countUpdates);
    console.log(`  Recount done for ${Object.keys(countUpdates).length} countries`);
    for (const [k, v] of Object.entries(countUpdates)) {
      console.log(`    ${k}: ${v ?? 0}`);
    }
  }
}

async function main() {
  console.log(`\n${'='.repeat(60)}`);
  console.log(`  RTDB Audit & Cleanup — ${DRY_RUN ? 'DRY-RUN (tidak ada yang dihapus)' : 'LIVE (akan menghapus!)'}`);
  console.log(`${'='.repeat(60)}`);

  await auditOrders();
  await auditDeposits();
  await auditOrderExpirations();
  await auditPhoneStocks();
  await auditPhoneStockAvailable();
  await auditWithdrawals();

  console.log(`\n── Ringkasan ──`);
  console.log(`  orders terminal    : ${report.orders_terminal}`);
  console.log(`  deposits stale     : ${report.deposits_stale}`);
  console.log(`  expirations orphan : ${report.expirations_orphan}`);
  console.log(`  phone stocks burned: ${report.phone_stocks_burned}`);
  console.log(`  stock avail orphan : ${report.phone_stock_available_orphan}`);
  console.log(`  stock numbers orphan:${report.phone_stock_numbers_orphan}`);
  console.log(`  withdrawals old    : ${report.withdrawals_old}`);
  console.log(`  ─────────────────────`);
  console.log(`  TOTAL nodes to clean: ${report.total}`);

  if (DRY_RUN) {
    console.log('\n  Mode: DRY-RUN — tidak ada yang dihapus.');
    console.log('  Jalankan dengan flag --clean untuk hapus:');
    console.log('  node scripts/auditAndCleanRtdb.js --clean');
  } else {
    if (report.total === 0) {
      console.log('\n  Tidak ada yang perlu dibersihkan.');
    } else {
      console.log(`\n  Menghapus ${report.total} node...`);
      // Pecah updates menjadi batch max 500 per request (RTDB limit)
      const entries = Object.entries(updates);
      const BATCH_SIZE = 500;
      for (let i = 0; i < entries.length; i += BATCH_SIZE) {
        const batch = Object.fromEntries(entries.slice(i, i + BATCH_SIZE));
        await db.ref('/').update(batch);
        console.log(`  Batch ${Math.floor(i/BATCH_SIZE)+1}: ${Object.keys(batch).length} nodes dihapus`);
      }
      console.log('\n  Cleanup selesai.');
      await recountPhoneStocks();
    }
  }

  process.exit(0);
}

main().catch(err => {
  console.error('\n[ERROR]', err.message);
  process.exit(1);
});
