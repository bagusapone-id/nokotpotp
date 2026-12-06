'use strict';
/**
 * scripts/rollback.js
 * Restore Firebase RTDB dari backup-before-migration.json
 * 
 * CATATAN:
 *   - Hanya merestorasi database, BUKAN Firebase Auth
 *   - Auth import tidak bisa di-rollback otomatis
 * 
 * Cara jalankan: npm run rollback:rtdb
 */

require('dotenv').config();
const fs   = require('fs');
const path = require('path');
const { db } = require('../src/config/firebase');

const BACKUP_PATH = path.join(__dirname, '..', 'backup-before-migration.json');

function formatBytes(bytes) {
  if (bytes < 1024) return bytes + ' B';
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
  return (bytes / 1024 / 1024).toFixed(2) + ' MB';
}

async function main() {
  console.log('═══════════════════════════════════════════');
  console.log('  Firebase RTDB Rollback');
  console.log('═══════════════════════════════════════════');
  console.log(`  Target: ${process.env.FIREBASE_DATABASE_URL}`);
  console.log('');

  // Cek backup
  if (!fs.existsSync(BACKUP_PATH)) {
    console.error('❌ backup-before-migration.json not found!');
    console.error('   Cannot rollback without backup file.');
    process.exit(1);
  }

  const stats = fs.statSync(BACKUP_PATH);
  console.log(`  Backup file: backup-before-migration.json (${formatBytes(stats.size)})`);

  const backupData = JSON.parse(fs.readFileSync(BACKUP_PATH, 'utf8'));
  const nodeCount = typeof backupData === 'object' ? Object.keys(backupData).length : 0;

  if (nodeCount === 0) {
    console.log('  ⚠️  Backup is empty. Restoring empty database.');
  } else {
    const userCount = Object.keys(backupData.users || {}).length;
    console.log(`  Backup has: ${nodeCount} root nodes, ${userCount} users`);
  }

  console.log('');
  console.log('  Restoring...');

  const startTime = Date.now();

  if (nodeCount === 0) {
    // Clear production
    await db.ref('/').set(null);
    console.log('  ✅ Database cleared (backup was empty)');
  } else {
    const nodes = Object.entries(backupData);
    for (const [node, value] of nodes) {
      process.stdout.write(`    Restoring /${node}... `);
      await db.ref('/').child(node).set(value);
      const count = typeof value === 'object' && value !== null
        ? Object.keys(value).length : 1;
      console.log(`✅ (${count} entries)`);
    }
  }

  const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);

  console.log('');
  console.log('═══════════════════════════════════════════');
  console.log('  ROLLBACK COMPLETE');
  console.log('─────────────────────────────────────────');
  console.log(`  ✅ Database restored in ${elapsed}s`);
  console.log('');
  console.log('  ⚠️  CATATAN: Firebase Auth TIDAK di-rollback.');
  console.log('     User yang sudah diimport tetap ada di Auth.');
  console.log('     Untuk rollback Auth, hapus manual via Firebase Console.');
  console.log('═══════════════════════════════════════════');
}

main().catch(err => {
  console.error('\n❌ Fatal error:', err.message);
  process.exit(1);
});
