'use strict';
/**
 * scripts/import-auth.js
 * Import user ke Firebase Authentication menggunakan Admin SDK.
 * 
 * CATATAN: Script ini menggunakan importUsers() yang mendukung hash config.
 * User yang sudah ada (berdasarkan UID) akan di-skip secara otomatis.
 * 
 * Cara jalankan: npm run migrate:auth
 */

require('dotenv').config();
const path = require('path');
const { auth } = require('../src/config/firebase');

const AUTH_IMPORT_PATH = path.join(__dirname, '..', 'migration-output', 'auth-import.json');
const authImport = require(AUTH_IMPORT_PATH);

// Hash config dari project lama (nokotpotp)
const HASH_CONFIG = {
  algorithm: 'SCRYPT',
  key: Buffer.from(
    'vFk6l84OVLFhBut8NbZRXmsYJDhH2IAUgFPPa3c7FViwy5d//f7vMHVKzDAF4OrrQrF0P8dUuaL+lzIwVshuKw==',
    'base64'
  ),
  saltSeparator: Buffer.from('Bw==', 'base64'),
  rounds: 8,
  memoryCost: 14,
};

const BATCH_SIZE = 1000; // Firebase max per importUsers call

async function getExistingUids() {
  console.log('  Fetching existing UIDs from Firebase Auth...');
  const existing = new Set();
  let pageToken;
  do {
    const result = await auth.listUsers(1000, pageToken);
    result.users.forEach(u => existing.add(u.uid));
    pageToken = result.pageToken;
  } while (pageToken);
  return existing;
}

async function main() {
  console.log('═══════════════════════════════════════════');
  console.log('  Firebase Auth Import');
  console.log('═══════════════════════════════════════════');
  console.log(`  Source: migration-output/auth-import.json`);
  console.log(`  Total users to import: ${authImport.users.length}`);
  console.log('');

  // 1. Ambil UID yang sudah ada
  const existingUids = await getExistingUids();
  console.log(`  Existing UIDs in Auth: ${existingUids.size}`);

  // 2. Filter user yang belum ada
  const toImport = authImport.users.filter(u => !existingUids.has(u.localId));
  const skipped  = authImport.users.length - toImport.length;
  console.log(`  To import: ${toImport.length}, Skipping (already exists): ${skipped}`);
  console.log('');

  if (toImport.length === 0) {
    console.log('  ✅ Semua user sudah ada. Tidak ada yang perlu diimport.');
    return;
  }

  // 3. Bagi ke batch
  let totalSuccess = 0;
  let totalFail    = 0;
  const failedUsers = [];

  const batches = [];
  for (let i = 0; i < toImport.length; i += BATCH_SIZE) {
    batches.push(toImport.slice(i, i + BATCH_SIZE));
  }

  console.log(`  Importing in ${batches.length} batch(es) of ${BATCH_SIZE}...`);
  console.log('');

  for (let i = 0; i < batches.length; i++) {
    const batch = batches[i];
    process.stdout.write(`  Batch ${i + 1}/${batches.length} (${batch.length} users)... `);

    try {
      const result = await auth.importUsers(batch, { hash: HASH_CONFIG });
      totalSuccess += result.successCount;
      totalFail    += result.failureCount;

      if (result.errors && result.errors.length > 0) {
        result.errors.forEach(e => {
          failedUsers.push({ uid: batch[e.index]?.localId, error: e.error?.message });
        });
      }

      console.log(`✅ ${result.successCount} ok, ${result.failureCount} failed`);
    } catch (err) {
      console.log(`❌ Batch error: ${err.message}`);
      totalFail += batch.length;
    }
  }

  // 4. Summary
  console.log('');
  console.log('═══════════════════════════════════════════');
  console.log('  SUMMARY');
  console.log('─────────────────────────────────────────');
  console.log(`  Total processed : ${authImport.users.length}`);
  console.log(`  Skipped (exist) : ${skipped}`);
  console.log(`  Imported OK     : ${totalSuccess}`);
  console.log(`  Failed          : ${totalFail}`);

  if (failedUsers.length > 0) {
    console.log('\n  Failed users:');
    failedUsers.forEach(f => console.log(`    - ${f.uid}: ${f.error}`));
  }

  if (totalFail === 0) {
    console.log('\n  ✅ Auth import completed successfully!');
  } else {
    console.log('\n  ⚠️  Auth import completed with errors. Review failed users above.');
    process.exit(1);
  }
}

main().catch(err => {
  console.error('\n❌ Fatal error:', err.message);
  process.exit(1);
});
