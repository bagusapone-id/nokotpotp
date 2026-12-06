'use strict';
/**
 * scripts/import-auth.js
 * Import user dari auth-export-old.json ke Firebase Auth project BARU (ratu-nokos)
 * dengan email + password hash SCRYPT dari project lama.
 *
 * Rules:
 * - Provider = password (Email/Password), BUKAN anonymous
 * - UID tetap sama
 * - Email tetap sama
 * - Password hash tetap valid (SCRYPT)
 * - Skip user yang sudah ada
 *
 * Cara jalankan: npm run migrate:auth
 */

require('dotenv').config();
const path = require('path');
const { auth } = require('../src/config/firebase');

const AUTH_EXPORT_PATH = path.join(__dirname, '..', 'migration-output', 'auth-export-old.json');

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

const BATCH_SIZE = 1000;

async function getExistingUids() {
  console.log('  Fetching existing UIDs from ratu-nokos Auth...');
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
  console.log('  Firebase Auth Import (Email+Password)');
  console.log('═══════════════════════════════════════════');

  // Load export dari project lama
  if (!require('fs').existsSync(AUTH_EXPORT_PATH)) {
    console.error('❌ auth-export-old.json not found!');
    console.error('   Run: node scripts/export-old-auth.js first');
    process.exit(1);
  }

  const exportData = require(AUTH_EXPORT_PATH);
  const allUsers = exportData.users || [];

  // Validasi: pastikan semua punya passwordHash
  const withoutHash = allUsers.filter(u => !u.passwordHash);
  if (withoutHash.length > 0) {
    console.error(`❌ ${withoutHash.length} users missing passwordHash.`);
    console.error('   Cannot import without password hash. Aborting.');
    process.exit(1);
  }

  console.log(`  Source: auth-export-old.json`);
  console.log(`  Total users: ${allUsers.length}`);
  console.log(`  All have passwordHash: ✅`);
  console.log('');

  // Ambil existing UIDs
  const existingUids = await getExistingUids();
  console.log(`  Existing UIDs in ratu-nokos: ${existingUids.size}`);

  // Filter yang belum ada
  const toImport = allUsers.filter(u => !existingUids.has(u.localId));
  const skipped  = allUsers.length - toImport.length;
  console.log(`  To import: ${toImport.length}, Skip (already exists): ${skipped}`);
  console.log('');

  if (toImport.length === 0) {
    console.log('  ✅ Semua user sudah ada. Tidak ada yang perlu diimport.');
    return;
  }

  // Format untuk importUsers
  const formattedUsers = toImport.map(u => {
    if (!u.email) {
      throw new Error(`User ${u.localId} tidak punya email — tidak boleh diimport tanpa email`);
    }
    if (!u.passwordHash) {
      throw new Error(`User ${u.localId} tidak punya passwordHash — tidak boleh diimport tanpa hash`);
    }

    const record = {
      uid:           u.localId,
      email:         u.email,
      emailVerified: u.emailVerified || false,
      displayName:   u.displayName || '',
      disabled:      u.disabled || false,
      passwordHash:  Buffer.from(u.passwordHash, 'base64'),
      // Provider info — pastikan 'password' provider
      providerData: [{
        uid:        u.email,
        email:      u.email,
        providerId: 'password',
      }],
    };

    if (u.salt) record.passwordSalt = Buffer.from(u.salt, 'base64');
    if (u.phoneNumber) record.phoneNumber = u.phoneNumber;
    if (u.photoURL) record.photoURL = u.photoURL;

    return record;
  });

  // Bagi ke batch
  const batches = [];
  for (let i = 0; i < formattedUsers.length; i += BATCH_SIZE) {
    batches.push(formattedUsers.slice(i, i + BATCH_SIZE));
  }

  console.log(`  Importing in ${batches.length} batch(es) of max ${BATCH_SIZE}...`);
  console.log('');

  let totalSuccess = 0;
  let totalFail    = 0;
  const failedUsers = [];

  for (let i = 0; i < batches.length; i++) {
    const batch = batches[i];
    process.stdout.write(`  Batch ${i + 1}/${batches.length} (${batch.length} users)... `);
    try {
      const result = await auth.importUsers(batch, { hash: HASH_CONFIG });
      totalSuccess += result.successCount;
      totalFail    += result.failureCount;
      if (result.errors && result.errors.length > 0) {
        result.errors.forEach(e => {
          failedUsers.push({
            uid:   batch[e.index]?.uid,
            email: batch[e.index]?.email,
            error: e.error?.message,
          });
        });
      }
      console.log(`✅ ${result.successCount} ok, ${result.failureCount} failed`);
    } catch (err) {
      console.log(`❌ Batch error: ${err.message}`);
      batch.forEach(u => failedUsers.push({ uid: u.uid, email: u.email, error: err.message }));
      totalFail += batch.length;
    }
  }

  console.log('');
  console.log('═══════════════════════════════════════════');
  console.log('  SUMMARY');
  console.log('─────────────────────────────────────────');
  console.log(`  Total processed : ${allUsers.length}`);
  console.log(`  Skipped (exist) : ${skipped}`);
  console.log(`  Imported OK     : ${totalSuccess}`);
  console.log(`  Failed          : ${totalFail}`);

  if (failedUsers.length > 0) {
    console.log('\n  Failed users:');
    failedUsers.slice(0, 20).forEach(f =>
      console.log(`    - ${f.uid} (${f.email}): ${f.error}`)
    );
    if (failedUsers.length > 20) console.log(`    ... and ${failedUsers.length - 20} more`);
  }

  if (totalFail === 0) {
    console.log('\n  ✅ Auth import completed successfully!');
    console.log('  Users can now login with their original email + password.');
  } else {
    console.log('\n  ⚠️  Auth import completed with some errors.');
    process.exit(1);
  }
}

main().catch(err => {
  console.error('\n❌ Fatal error:', err.message);
  process.exit(1);
});
