'use strict';
/**
 * Export Firebase Auth dari project LAMA (nokotpotp)
 * Output: migration-output/auth-export-old.json
 * Format: kompatibel dengan importUsers Firebase Admin SDK
 */
const admin = require('firebase-admin');
const fs    = require('fs');
const path  = require('path');

// Service account project LAMA (nokotpotp) — inline dari input user
const OLD_SERVICE_ACCOUNT = {
  type: 'service_account',
  project_id: 'nokotpotp',
  private_key_id: '9ea7b51eee227dc0ca6fa0af7763aff1abb6e52f',
  private_key: '-----BEGIN PRIVATE KEY-----\nMIIEvAIBADANBgkqhkiG9w0BAQEFAASCBKYwggSiAgEAAoIBAQCxK1+M5xtucV9R\nfgoL9BB0XN7vs1MH2B5FXdzVbK+lCtjWM1/pw3TW5Zd6W2wDXgsRC1Ufw0R3PXc/\n7O9VEFfJp33yuwJxl/GY26ZO90K/3Mq6C0tU+5CYCMhv2INGwBTm74KFvNyjmP7R\nUrcDrPy5yjZY4eP+ykM8a63oJjIvSJ14xS4UKQsWtnZdyAkqhxiwectzdirXhMH6\nR7SuHfdVmsSI6SLp759XWL7h1ywrkCTAdM+rSLkc9j+Ts6gKrsRd/pag9ma8TzHw\nX9yR89Y6I9RcXZuL8JNoBUhm3DFUSB1zAuYMObdgp9ou6urM3NVTP40vdeg2nKdy\nH0xDU4jHAgMBAAECggEANHz9Gel+HwJHkwUcRN5R4aeCBNHDz5cfoL1mJ3TDtMm5\n4/vkdoUJoID0l7NuFLFP5gTNe1OGfS0gnze60CC/YWbV0YvF9ZFmajro0ow+okjv\nZp7h+pNtCx3PBBPJELTnfGOI78Y8N9uj4q/2uIgPd5uI7lw+B8Y0lTnxk819ILSM\nICQaAP+JxRmjXWn6ZpzggaVD4k+H+k5H3q+TD6btR+dPfjZT+Ag61j2L0seu/+FA\neyFg13ZAdV+n+lz8K79bza17PG+gSZk4QDExHNqLmGaOgD/ndgFzqV9pTtXjAAO/\nGElQXZWl/6L0wZ6ueY4wwu3i3N9ZaJZErft5whGFAQKBgQDmNog/bwDg60h0EEfz\nORDl/DqS1tsEGc26gnCNpGjEl8iv+1k5ysDm2SbjCbdztsnZ6ntjQ0OM7qBUDYtU\nEeLNAi2PveC5fGjepMSovEtWUtez5FGgNfv7Z+hEL0iCV7uYXy/xd/WYeq2y2zeu\nexqsIfqUpW5pq64vMyAptZMd0QKBgQDFA8p1RqBgHUAeenhIWtiEXXdefBK8SZq7\nWf82PLviRpFS0aAgNDkgGDDG2XLruaZTvm2BLMCckyxKUu8tW0S/LUhrEVpILwDG\nxv+1LcqQUc3GuJ8hVgyEBwjVnjg1Sk3gXrWfk6jOjvGNRAs0Z74EQnsBd/aI4W3s\n9NeVWS3rFwKBgG4wwexi7G+8DrUHKflAYldC8KJiVvjShQd18fvKKx+Wa0fYri+c\nXdLhM9zORNINNvaoZqDvjEDD41f4F62I1h88oKRBxXPjGasgAMWnQwQxqO+BJJTj\n4hXG+YTRgQpqhe97+E3DFnoClmuaxD8uy2iC5xcJTB0mQLx04zsznxRRAoGAQvrz\n9QUq9yJar0IB7M999xpzv9q83+jCQ1noi38AfYByXc7I+snmdgPjaWd6S6wVYTlH\nr3gQj+r1Ttt9V1VFPR3fFg+TOyFHyUzUmLtVt9Un+ZzA9St1G9nsZfvhrjRx34sz\ngmpIJNmyQ83TZWCz2Gzltu0bExRZNAtV0/+6vccCgYBp4ttFwCRNfOus+7VPRRYS\n9dLA82vqJULLOEcSXb+2NP/wwh2nKEgUmn1BDHMqslVLTcM+MKU6F17b/PL8itnm\nV4rK4Azq1eKDaKdSPDxEsR/9m4GNU0ayyN1FbLhKKvhI+pGuhdOXTcTAVgHlcTB1\nKfAiF21xJxIKF6dsDP++YQ==\n-----END PRIVATE KEY-----\n',
  client_email: 'firebase-adminsdk-fbsvc@nokotpotp.iam.gserviceaccount.com',
  client_id: '111047468818506897590',
  auth_uri: 'https://accounts.google.com/o/oauth2/auth',
  token_uri: 'https://oauth2.googleapis.com/token',
};

// Init app lama dengan nama berbeda agar tidak konflik
const oldApp = admin.initializeApp({
  credential: admin.credential.cert(OLD_SERVICE_ACCOUNT),
  databaseURL: 'https://nokotpotp-default-rtdb.firebaseio.com',
}, 'nokotpotp-old');

const oldAuth = admin.auth(oldApp);

const OUT_PATH = path.join(__dirname, '..', 'migration-output', 'auth-export-old.json');

async function main() {
  console.log('Exporting Firebase Auth from project: nokotpotp');
  const users = [];
  let pageToken;
  let page = 0;

  do {
    page++;
    process.stdout.write(`  Page ${page}... `);
    const result = await oldAuth.listUsers(1000, pageToken);
    result.users.forEach(u => {
      const record = {
        localId: u.uid,
        email: u.email || '',
        displayName: u.displayName || '',
        emailVerified: u.emailVerified || false,
        disabled: u.disabled || false,
        createdAt: u.metadata.creationTime
          ? String(new Date(u.metadata.creationTime).getTime())
          : String(Date.now()),
        lastLoginAt: u.metadata.lastSignInTime
          ? String(new Date(u.metadata.lastSignInTime).getTime())
          : null,
        providerUserInfo: (u.providerData || []).map(p => ({
          providerId: p.providerId,
          rawId: p.uid,
          email: p.email || '',
          displayName: p.displayName || '',
          photoUrl: p.photoURL || '',
        })),
        // Password hash dari Firebase Auth (tersedia via Admin SDK export)
        passwordHash: u.passwordHash || null,
        salt: u.passwordSalt || null,
        customAttributes: u.customClaims ? JSON.stringify(u.customClaims) : null,
      };
      // Hapus field null
      Object.keys(record).forEach(k => { if (record[k] === null) delete record[k]; });
      users.push(record);
    });
    console.log(`${result.users.length} users`);
    pageToken = result.pageToken;
  } while (pageToken);

  const output = { users };
  fs.writeFileSync(OUT_PATH, JSON.stringify(output, null, 2), 'utf8');

  // Stats
  const withPassword = users.filter(u => u.passwordHash).length;
  const withEmail    = users.filter(u => u.email).length;
  const emailProvider = users.filter(u =>
    u.providerUserInfo && u.providerUserInfo.some(p => p.providerId === 'password')
  ).length;

  console.log('\n=== EXPORT SUMMARY ===');
  console.log(`Total users     : ${users.length}`);
  console.log(`With email      : ${withEmail}`);
  console.log(`Email+Password  : ${emailProvider}`);
  console.log(`With passwordHash: ${withPassword}`);
  console.log(`\nOutput: migration-output/auth-export-old.json`);

  if (withPassword === 0) {
    console.log('\n⚠️  WARNING: No passwordHash found!');
    console.log('   Firebase Admin SDK listUsers() does not return passwordHash by default.');
    console.log('   You need to use Firebase CLI: firebase auth:export to get password hashes.');
  } else {
    console.log('\n✅ Password hashes exported successfully!');
  }
}

main()
  .catch(e => { console.error('Error:', e.message); process.exit(1); })
  .finally(() => oldApp.delete());
