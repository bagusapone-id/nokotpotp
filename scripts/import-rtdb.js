'use strict';
/**
 * scripts/import-rtdb.js
 * Backup database production lalu import migrated-db-v2.json ke Firebase RTDB.
 * 
 * ALUR:
 *   1. Backup production DB → backup-before-migration.json
 *   2. Validasi migrated-db-v2.json
 *   3. Import ke root (/) dengan overwrite
 * 
 * SAFETY:
 *   - Backup HARUS berhasil sebelum import dilakukan
 *   - Jika import gagal, jalankan: npm run rollback:rtdb
 * 
 * Cara jalankan: npm run migrate:rtdb
 */

require('dotenv').config();
const fs   = require('fs');
const path = require('path');
const { db } = require('../src/config/firebase');

const MIGRATED_DB_PATH = path.join(__dirname, '..', 'migration-output', 'migrated-db-v2.json');
const BACKUP_PATH      = path.join(__dirname, '..', 'backup-before-migration.json');

function formatBytes(bytes) {
  if (bytes < 1024) return bytes + ' B';
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
  return (bytes / 1024 / 1024).toFixed(2) + ' MB';
}

async function backupProduction() {
  console.log('  [1/3] Backing up production database...');
  const startTime = Date.now();

  const snap = await db.ref('/').once('value');
  const data = snap.val();

  if (!data) {
    console.log('  ⚠️  Production database is empty. Proceeding anyway.');
    fs.writeFileSync(BACKUP_PATH, JSON.stringify({}, null, 2), 'utf8');
  } else {
    const json = JSON.stringify(data, null, 2);
    fs.writeFileSync(BACKUP_PATH, json, 'utf8');
    const stats = fs.statSync(BACKUP_PATH);
    console.log(`  ✅ Backup saved to backup-before-migration.json (${formatBytes(stats.size)}) in ${Date.now() - startTime}ms`);

    // Show what's in production
    const rootKeys = Object.keys(data);
    console.log(`  Production nodes: ${rootKeys.join(', ')}`);
    if (data.users) console.log(`  Production users: ${Object.keys(data.users).length}`);
  }
}

async function validateMigratedDb(data) {
  console.log('\n  [2/3] Validating migrated-db-v2.json...');
  const checks = [];

  // Users
  const userCount = Object.keys(data.users || {}).length;
  checks.push(['users', userCount >= 500, `${userCount} users`]);

  // No active orders
  const activeOrders = Object.values(data.orders || {})
    .filter(o => ['WAITING_OTP', 'OTP_REQUESTED'].includes(o.status));
  checks.push(['no active orders', activeOrders.length === 0, `${activeOrders.length} active`]);

  // No locked stocks
  const lockedStocks = Object.values(data.phone_stocks || {})
    .filter(s => s.status === 'LOCKED');
  checks.push(['no locked stocks', lockedStocks.length === 0, `${lockedStocks.length} locked`]);

  // Balance > 0
  let totalBal = 0;
  Object.values(data.users || {}).forEach(u => { totalBal += (u.balance || 0); });
  checks.push(['balance > 0', totalBal > 0, `Rp ${totalBal.toLocaleString('id-ID')}`]);

  // account_ids index
  const accIdCount = Object.keys(data.account_ids || {}).length;
  checks.push(['account_ids index', accIdCount === userCount, `${accIdCount} entries`]);

  let allOk = true;
  checks.forEach(([name, pass, detail]) => {
    console.log(`    ${pass ? '✅' : '❌'} ${name} (${detail})`);
    if (!pass) allOk = false;
  });

  return allOk;
}

async function importToProduction(data) {
  console.log('\n  [3/3] Importing to production...');
  console.log('  ⚠️  This will OVERWRITE the production database!');
  console.log('  Writing data...');

  const startTime = Date.now();
  const rootRef = db.ref('/');

  // Import node by node untuk progress tracking
  const nodes = Object.entries(data);
  let done = 0;

  for (const [node, value] of nodes) {
    process.stdout.write(`    Setting /${node}... `);
    await rootRef.child(node).set(value);
    done++;
    const count = typeof value === 'object' && value !== null
      ? Object.keys(value).length : 1;
    console.log(`✅ (${count} entries)`);
  }

  const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
  console.log(`\n  ✅ Import completed in ${elapsed}s`);
  console.log(`  ${done} root nodes written`);
}

async function main() {
  console.log('═══════════════════════════════════════════');
  console.log('  Firebase RTDB Migration Import');
  console.log('═══════════════════════════════════════════');
  console.log(`  Target: ${process.env.FIREBASE_DATABASE_URL}`);
  console.log(`  Source: migration-output/migrated-db-v2.json`);
  console.log('');

  // Load migrated data
  if (!fs.existsSync(MIGRATED_DB_PATH)) {
    console.error('❌ migrated-db-v2.json not found. Run migration first.');
    process.exit(1);
  }
  const migratedData = JSON.parse(fs.readFileSync(MIGRATED_DB_PATH, 'utf8'));
  const fileSize = formatBytes(fs.statSync(MIGRATED_DB_PATH).size);
  console.log(`  Migrated DB size: ${fileSize}`);
  console.log(`  Users: ${Object.keys(migratedData.users || {}).length}`);
  console.log(`  Orders: ${Object.keys(migratedData.orders || {}).length}`);
  console.log(`  Deposits: ${Object.keys(migratedData.deposits || {}).length}`);
  console.log('');

  // Step 1: Backup
  await backupProduction();

  // Verify backup was saved
  if (!fs.existsSync(BACKUP_PATH)) {
    console.error('\n❌ Backup file was not created. Aborting import for safety.');
    process.exit(1);
  }

  // Step 2: Validate
  const isValid = await validateMigratedDb(migratedData);
  if (!isValid) {
    console.error('\n❌ Validation failed. Aborting import.');
    console.error('   Fix validation issues and try again.');
    process.exit(1);
  }

  // Step 3: Import
  await importToProduction(migratedData);

  // Final summary
  console.log('');
  console.log('═══════════════════════════════════════════');
  console.log('  IMPORT COMPLETE');
  console.log('─────────────────────────────────────────');
  console.log(`  ✅ ${Object.keys(migratedData.users || {}).length} users`);
  console.log(`  ✅ ${Object.keys(migratedData.orders || {}).length} orders`);
  console.log(`  ✅ ${Object.keys(migratedData.deposits || {}).length} deposits`);
  console.log(`  ✅ ${Object.keys(migratedData.phone_stocks || {}).length} phone stocks`);
  console.log('');
  console.log('  Backup tersedia di: backup-before-migration.json');
  console.log('  Rollback: npm run rollback:rtdb');
  console.log('═══════════════════════════════════════════');
}

main().catch(err => {
  console.error('\n❌ Fatal error:', err.message);
  console.error('   Run: npm run rollback:rtdb to restore backup');
  process.exit(1);
});
