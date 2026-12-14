# Kasera Pay Webhook dan Deposit Credit Pipeline

Implementasi ini mengintegrasikan Kasera Pay sebagai payment gateway untuk deposit saldo, dengan tiga jalur pemrosesan: webhook push, polling dari `GET /status/:depositId`, dan sync langsung di `POST /create`. Ketiga jalur memanggil satu fungsi `processSuccessfulDeposit` yang menggunakan Firebase RTDB transaction untuk idempotency. Signature verification menggunakan HMAC-SHA256 dengan timing-safe compare dan replay window 5 menit. 

**Watch for:** (1) **confirmed** — jika webhook masuk bersamaan dengan `POST /create` yang mengembalikan `succeeded` instan, keduanya masuk `processSuccessfulDeposit`; satu gagal throw dan `POST /create` akan return 500 ke client meskipun saldo sudah masuk; (2) **confirmed** — `net` check di webhook pakai `data.net !== undefined` sehingga payload tanpa field `net` lolos validasi; (3) **confirmed** — referral transaction failure menyebabkan deposit stuck di `PENDING` selamanya karena `update({ status: 'SUCCESS' })` tidak terpanggil; (4) **confirmed** — `deposit_bonus_reset_at` tidak di-check di `hasUsedFirstDepositBonus`, membuat fitur reset bonus admin tidak berfungsi.

**Verdict**: NEEDS_CHANGES

---

## High-level view

Idempotency dijaga di lapisan Firebase transaction lewat `deposit_credits[depositId]` sebagai marker. Ini bekerja dengan baik untuk webhook yang datang duplikat, tapi ada window race antara `POST /create` yang menulis deposit ke DB dan memanggil `processSuccessfulDeposit` — jika Kasera mengembalikan `status: succeeded` secara instan (edge case tapi valid untuk some payment methods) dan webhook masuk di antara kedua operasi itu, kedua path bisa masuk transaction secara bersamaan; hanya satu yang commit, tapi ada kemungkinan satu gagal dengan `throw new Error('Could not credit deposit...')` yang tidak ter-handle di `POST /create` path dengan benar.

Webhook signature verification sudah benar secara kriptografis — HMAC-SHA256, timing-safe equal, replay window 5 menit, raw body dipreservasi lewat `express.raw` yang di-mount sebelum `express.json`. Yang bermasalah adalah fallback: jika `KASERA_WEBHOOK_SECRET` tidak di-set di environment, `webhookSecret` akan `undefined`, dan `verifyWebhookSignature` mengembalikan `false` di baris pertama — sehingga seluruh webhook akan 401. Ini fail-closed, bukan fail-open, tapi tidak ada startup validation yang mendeteksinya lebih awal.

Logika `net` amount di webhook berbeda dengan di `GET /status`. Di status polling, check `detail.net !== deposit.amount` terikat pada `fee_handling === 'grossed_up' || fee_bearer === 'customer'`. Di webhook, check yang sama ada tapi dengan tambahan `data.net !== undefined` — artinya jika Kasera mengirim event tanpa field `net` (payload yang lebih minimal), check dilewati dan deposit dengan `net` yang salah bisa diproses.

Referral commission diproses dalam transaction terpisah setelah transaction user berhasil. Jika transaction referrer gagal (referrer dihapus, quota RTDB, dsb.), error di-throw dan deposit record tidak di-update ke `SUCCESS` — tapi kredit ke user sudah committed dan tidak ada rollback. Ini menyebabkan deposit stuck di `PENDING` di DB padahal saldo sudah masuk, dan webhook retry dari Kasera akan masuk ke `deposit.status === 'SUCCESS'` early-return path yang salah (karena DB record masih `PENDING`).

`first_deposit_bonus` logic memiliki split brain antara dua flag: `deposit_bonus_used` (di-set saat bonus diklaim) dan `deposit_bonus_reset_at` (timestamp reset untuk memungkinkan klaim ulang). `hasSuccessfulDepositAtOrAbove` menghormati `reset_at` saat memeriksa apakah ada deposit sebelumnya yang eligible, tapi `hasUsedFirstDepositBonus` mengecek `deposit_bonus_used` tanpa mempertimbangkan `reset_at`. Akibatnya setelah reset, `hasPriorBonusEligibleDeposit` akan `false` (deposit lama diabaikan), tapi `deposit_bonus_used === true` di user record menyebabkan `hasUsedFirstDepositBonus` tetap mengembalikan `true` — bonus tidak bisa diklaim ulang meskipun sudah di-reset.

---

<details>
<summary>Issues (6)</summary>

1. **Race condition di POST /create** — `processSuccessfulDeposit` dipanggil setelah `depositRef.set(depositData)` tapi dalam blok yang sama. Jika Kasera mengembalikan `status: succeeded` instan, webhook bisa masuk sebelum `depositRef.set` selesai. Solusi: panggil `processSuccessfulDeposit` hanya setelah `await depositRef.set(depositData)` selesai, atau tolak webhook untuk deposit yang belum ada di DB dengan 404 (sudah ada, tinggal pastikan ordering).

2. **`deposit_bonus_reset_at` tidak dihormati oleh `hasUsedFirstDepositBonus`** — setelah admin me-reset bonus via `deposit_bonus_reset_at`, flag `deposit_bonus_used === true` tetap memblokir klaim. Solusi: `hasUsedFirstDepositBonus` harus menerima `resetAt` sebagai parameter dan mengabaikan `deposit_bonus_used` / `deposit_credits` yang di-set sebelum timestamp reset.

3. **Referral transaction failure menyebabkan deposit stuck di PENDING** — jika `referrerRef.transaction` gagal, error di-throw setelah user sudah dikrediti, `db.ref('deposits/...').update({ status: 'SUCCESS' })` tidak terpanggil, dan DB record tetap `PENDING`. Webhook retry berikutnya akan re-enter `processSuccessfulDeposit` dan mencoba krediti user lagi (transaction idempotency guard akan menolak), lalu retry referral yang mungkin gagal lagi. Solusi: pisahkan update deposit status ke `SUCCESS` dari referral commission — commit `SUCCESS` dulu, lalu proses referral secara best-effort dengan logging yang jelas jika gagal.

4. **`net` check bisa dilewati di webhook** — kondisi `data.net !== undefined && data.net !== deposit.amount` artinya payload tanpa field `net` lolos validasi. Jika Kasera pernah mengirim event ringkas, deposit bisa dikrediti dengan amount yang salah. Solusi: jadikan `data.net` required di webhook validation — jika tidak ada, tolak dengan 400.

5. **Tidak ada startup validation untuk `KASERA_WEBHOOK_SECRET`** — jika env var tidak di-set, semua webhook gagal 401 tanpa pesan error yang jelas di startup. Tambahkan check di startup (atau di `kaseraPay.js` seperti `getConfig()` untuk API key) agar konfigurasi yang hilang terdeteksi saat deploy, bukan saat webhook pertama datang.

6. **`adjustBalance` subtract path salah hitung `withdrawable_after`** — di `balanceService.js`, saat `type === 'subtract'`, `withdrawableDelta = -(amount - bonusDeducted)`. Jika `bonusDeducted < amount` (sebagian dari bonus), sisa deduct diambil dari withdrawable. Tapi jika `referralBalance` juga ada, deduct tidak memperhitungkan referral bucket — referral balance bisa jadi negatif secara implisit. Ini tidak langsung terkait webhook tapi `adjustBalance` adalah jalur admin manual yang bisa dipanggil bersamaan dengan deposit.

</details>

---

<details>
<summary>Details</summary>

## Race antara `POST /create` dan webhook untuk deposit `succeeded` instan

`POST /create` memanggil `await depositRef.set(depositData)` lalu langsung `processSuccessfulDeposit` jika `transaction.status === 'succeeded'`. Jika Kasera juga langsung mengirim webhook (latency rendah, succeeded instan), webhook handler menemukan deposit record yang sudah ada dan masuk ke `processSuccessfulDeposit` bersamaan. Firebase transaction di dalam fungsi itu menangani concurrency dengan benar — hanya satu yang commit karena `deposit_credits[depositId]` guard — tapi yang kalah akan throw `Error('Could not credit deposit...')`. Di webhook path error ini menyebabkan response 500 dan Kasera retry. Di `POST /create` path error ini tidak dibedakan dari error lain, sehingga client menerima 500 meskipun saldo sudah masuk.

Perbaikan: di `POST /create`, setelah `processSuccessfulDeposit` throw, cek apakah `deposit_credits[depositId]` sudah ada di DB (artinya webhook yang menang) dan return 201 dengan data yang sudah ada, bukan 500.

Ada juga skenario sebaliknya: jika `depositRef.set` lambat committed dan webhook datang sebelumnya, webhook return 404 (deposit belum ada). Ini tidak menyebabkan kehilangan kredit — Kasera akan retry dan berhasil di percobaan berikutnya — tapi log 404 yang muncul bisa menyesatkan.

`hasPriorBonusEligibleDeposit` diambil di luar Firebase transaction lalu dipakai di dalam callback. Jika transaction di-retry karena concurrent write, nilai ini sudah stale. Untuk deposit pertama user yang diproses bersamaan dengan deposit lain yang besar, ada **possible** race di mana keduanya melihat `hasPriorBonusEligibleDeposit = false` dan keduanya mendapat bonus.

## Referral commission dan partial commit

Setelah `userRef.transaction` berhasil dan `credit` di-read dari snapshot, kode masuk ke referral block:

```js
if (deposit.referrer_id && referralCommission > 0) {
  const referralResult = await referrerRef.transaction(user => { ... });
  const earning = referralResult.snapshot.child(`referral_earnings/${depositId}`).val();
  if (!earning) throw new Error(`Could not credit referral commission...`);
}
await db.ref(`deposits/${depositId}`).update({ status: 'SUCCESS', ... });
```

Jika referral transaction gagal (throw atau `!earning`), `db.ref('deposits/...').update({ status: 'SUCCESS' })` tidak pernah dipanggil. User sudah dikrediti (transaction pertama committed), tapi deposit record tetap `PENDING`. Webhook retry akan re-enter seluruh `processSuccessfulDeposit`, transaction user akan abort (early return di `deposit_credits[depositId]` check), dan retry referral akan terjadi lagi.

Ini sebenarnya retry-safe untuk referral — jika referrer memang ada dan quota tidak habis, retry akan berhasil dan deposit akhirnya ter-update `SUCCESS`. Masalahnya jika referrer dihapus atau transaction-nya terus gagal: deposit stuck selamanya di `PENDING`, dan webhook Kasera akan terus retry (tergantung policy mereka, bisa puluhan kali). **Solusi yang tepat**: update deposit ke `SUCCESS` segera setelah `userRef.transaction` berhasil, lalu proses referral secara best-effort dengan `console.error` jika gagal — commission yang gagal bisa diretry secara manual.

## Webhook signature dan raw body preservation

`server.js` me-mount `express.raw({ type: 'application/json' })` khusus untuk `/api/deposit/webhook` *sebelum* `express.json()` global, sehingga body tersimpan sebagai `Buffer` dan `verifyWebhookSignature` dapat memverifikasinya. Signature algorithm menggunakan format `t=<timestamp>,v1=<hex>` dengan HMAC-SHA256, replay window 5 menit, dan `crypto.timingSafeEqual`. Tidak ada bypass yang terlihat di implementasi ini.

Yang missing: tidak ada check apakah `KASERA_WEBHOOK_SECRET` sudah di-set saat startup. Jika variabel ini tidak ada di environment, `webhookSecret` adalah `undefined` dan `verifyWebhookSignature` mengembalikan `false` di guard paling awal (`!secret`) — semua webhook gagal 401 tanpa log warning di startup. Ini fail-closed tapi sulit di-debug di production.

## `net` amount validation di webhook vs polling

Di `GET /status/:depositId`, check `detail.net !== deposit.amount` terikat pada `fee_handling === 'grossed_up' || fee_bearer === 'customer'`. Di webhook, check yang sama ada tapi ditambah `data.net !== undefined`:

```js
((deposit.fee_handling === 'grossed_up' || deposit.fee_bearer === 'customer') &&
  data.net !== undefined && data.net !== deposit.amount)
```

Payload tanpa field `net` lolos validasi ini. Ini bukan bypass karena signature harus valid dulu, tapi bisa menjadi celah jika Kasera pernah mengirim event ringkas atau ada bug di sisi mereka. Jadikan `data.net` required di webhook validation — jika tidak ada, tolak dengan 400.

## `first_deposit_bonus` dan `deposit_bonus_reset_at` split brain

`hasSuccessfulDepositAtOrAbove` membaca `deposit_bonus_reset_at` dari RTDB dan mengabaikan deposit sebelum timestamp tersebut. `hasUsedFirstDepositBonus` mengecek `deposit_bonus_used` flag dan `deposit_credits` entries — keduanya tidak di-filter berdasarkan `reset_at`.

Skenario bug:
1. User deposit Rp 25.000, dapat bonus 100% (Rp 25.000). `deposit_bonus_used = true` di-set.
2. Admin set `deposit_bonus_reset_at = now()`.
3. `hasSuccessfulDepositAtOrAbove` → `false` (deposit lama diabaikan).
4. `hasPriorBonusEligibleDeposit = false`.
5. `hasUsedFirstDepositBonus(user, false)` → **`true`** karena `deposit_bonus_used === true`.
6. Bonus tidak diklaim.

Ini adalah **confirmed** bug — reset tidak berfungsi. Perbaikan: `hasUsedFirstDepositBonus` harus menerima `resetAt` timestamp dan mengabaikan `deposit_bonus_used` serta `deposit_credits` entries yang created_at-nya sebelum reset.

## `adjustBalance` dan referral bucket pada admin adjustment

`adjustBalance` menghitung:
```js
const bonusDeducted = type === 'subtract' ? Math.min(current.bonusBalance, amount) : 0;
const withdrawableDelta = type === 'subtract' ? -(amount - bonusDeducted) : amount;
```

Urutan spend: bonus dulu baru withdrawable, tapi referral bucket tidak dilibatkan. Jika user memiliki `referralBalance > 0` dan `bonusBalance = 0`, admin subtract langsung kurangi `withdrawableBalance` — tidak konsisten dengan `spendBalance` yang mengurangi referral sebelum withdrawable. `withdrawable_balance` bisa turun lebih dari seharusnya, dan `referral_balance` di user record tidak di-update, sehingga bucket menjadi inkonsisten.

</details>

---

<details>
<summary>File map</summary>

- `src/routes/depositRoutes.js` — semua endpoint deposit (create, webhook, status, history, access, bonus-eligibility) dan `processSuccessfulDeposit` helper
- `src/services/kaseraPay.js` — HTTP client ke Kasera Pay API, `verifyWebhookSignature`, `calculateGrossAmount`
- `src/services/balanceService.js` — semua operasi balance bucket (deposit credit, referral credit, spend, refund, admin adjust)
- `src/services/depositAccessService.js` — cek apakah user punya deposit sukses, dengan filter `deposit_bonus_reset_at`
- `src/utils/firstDepositBonus.js` — kalkulasi bonus dan eligibility check
- `src/middleware/rateLimits.js` — rate limiter untuk deposit create dan methods endpoints
- `src/middleware/authUser.js` — Firebase token verification dan ban check
- `server.js` — mounting order untuk `express.raw` di webhook path

Diff penuh: jalankan `git diff main` di root project untuk membandingkan dengan branch utama.

</details>
