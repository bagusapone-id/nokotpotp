# Panel Web Nokos WA

Platform jual-beli nomor kosong (Nokos) WhatsApp berbasis Node.js + Express + Firebase Realtime Database.

## Setup

### 1. Konfigurasi Firebase

**Backend (`.env`):**
```
copy .env.example .env
```
Isi `.env` dengan kredensial Firebase project kamu:
- `FIREBASE_PROJECT_ID` � Project ID dari Firebase Console
- `FIREBASE_CLIENT_EMAIL` � Email dari service account key (JSON)
- `FIREBASE_PRIVATE_KEY` � Private key dari service account key (JSON)
- `FIREBASE_DATABASE_URL` � URL Realtime Database (contoh: `https://nama-project-default-rtdb.firebaseio.com`)
- `TELEGRAM_BOT_TOKEN` � Token bot Telegram dari BotFather
- `ADMIN_CHAT_ID` � Chat ID Telegram admin untuk notifikasi
- `ADMIN_SECRET_UID` � UID user Firebase yang dijadikan admin
- `KASERA_API_KEY` � API key Kasera Pay (jangan letakkan di frontend)
- `KASERA_WEBHOOK_SECRET` � signing secret webhook Kasera Pay
- `KASERA_PAY_BASE_URL` � opsional; default `https://pay.kasera.id`

### Deploy ke Vercel

Hubungkan repository GitHub ke Vercel dan deploy dari folder root repository. Vercel akan mendeteksi aplikasi Express dari `server.js`. Jangan menjalankan `bot.js` sebagai Vercel Function.

Tambahkan Environment Variables berikut di **Vercel Project Settings → Environment Variables** untuk setiap environment yang dipakai (Production, Preview, dan Development):

- `FIREBASE_PROJECT_ID`
- `FIREBASE_CLIENT_EMAIL`
- `FIREBASE_PRIVATE_KEY` — tempel private key service account; jika baris baru tersimpan sebagai `\n`, aplikasi akan mengubahnya.
- `FIREBASE_DATABASE_URL`
- `TELEGRAM_BOT_TOKEN`
- `ADMIN_CHAT_ID`
- `ADMIN_SECRET_UID`
- `KASERA_API_KEY` — API key Kasera Pay; simpan di server saja.
- `KASERA_WEBHOOK_SECRET` — signing secret webhook dari dashboard Kasera Pay.
- `CRON_SECRET` — secret acak untuk mengamankan endpoint cron cleanup dan expiry.

Atur URL webhook Kasera Pay ke `https://<domain-kamu>/api/deposit/webhook`. Hapus variabel gateway lama dari `.env` dan Vercel; semua pembayaran baru dan pengecekan status sekarang menggunakan Kasera Pay.

Checkout mengambil metode dan batas nominal langsung dari API Kasera, lalu hanya menawarkan QRIS, Virtual Account bank, dan DANA/OVO/ShopeePay/i.saku. E-wallet saat ini berstatus direncanakan di dokumentasi Kasera, jadi baru muncul jika sudah diaktifkan dan dikembalikan oleh API akun.

Schema API publik belum mencantumkan field `fee_bearer` pada create transaksi; opsi **Terima utuh** dijelaskan pada formulir permintaan pembayaran Kasera. Karena itu, aplikasi mengambil tarif per metode dari API lalu menambahkan biaya ke total yang dibebankan ke pembeli. Pembeli memilih satu metode sebelum create; server mengirim total tersebut sebagai `amount` dan memverifikasi `net` response sama persis dengan nominal deposit yang dikreditkan.

Deposit di atas Rp 1.000.000 memerlukan email/nomor telepon pada akun serta tanggal pemenuhan yang ditampilkan sebelum pembayaran. Akun Kasera Pay yang belum menyelesaikan verifikasi juga memiliki batas awal transaksi kumulatif Rp 1.000.000.

Jangan gunakan `FIREBASE_SERVICE_ACCOUNT_PATH` di Vercel kecuali file service account memang disertakan dengan aman pada build. Gunakan variabel service account di atas. Setelah mengubah variabel Vercel, buat deployment baru.

Periksa **Deployment → Functions → Logs** jika fungsi masih gagal. Error konfigurasi Firebase sekarang menyebut nama variabel yang belum diisi; jangan kirim nilai rahasia ke log atau chat.

`vercel.json` menjadwalkan expiry order setiap menit dan cleanup harian. Atur `CRON_SECRET` di Vercel agar endpoint cron hanya menerima permintaan terjadwal; pastikan paket Vercel yang dipakai mendukung frekuensi tersebut. Jika tidak, gunakan scheduler eksternal yang mengirim header `Authorization: Bearer <CRON_SECRET>`. Bot interaktif `bot.js` menggunakan polling dan perlu dijalankan di worker/server yang selalu hidup, bukan di Vercel Functions.

Jika token Telegram pernah di-commit atau di-push ke GitHub, revoke token lama lewat BotFather lalu perbarui `TELEGRAM_BOT_TOKEN` di Vercel dan `.env`.

**Frontend (`public/js/firebase-config.js`):**
Ganti nilai placeholder di file ini dengan config Firebase web app kamu (dari Firebase Console ? Project Settings ? Your apps).

### 2. Jalankan Server

```bash
npm start
```

Server berjalan di `http://localhost:3000`

- **User Panel:** `http://localhost:3000`
- **Login:** `http://localhost:3000/login`
- **Daftar:** `http://localhost:3000/daftar`
- **Admin Panel:** `http://localhost:3000/admin.html`
- **Referral / Undang Teman:** `http://localhost:3000/referral`
- **Tarik Saldo:** `http://localhost:3000/withdrawal`
- **Health Check:** `http://localhost:3000/healthz`

Penarikan minimum Rp 1.000, tanpa biaya, ke DANA, GoPay, atau SeaBank. Fitur dapat diakses jika saldo yang bisa ditarik minimal Rp 15.000. Bonus deposit pertama dapat dipakai membeli layanan tetapi tidak dapat ditarik; bonus dipakai lebih dahulu sebelum saldo deposit. Komisi referral, refund, dan saldo tambahan admin tetap bisa ditarik. Saldo yang sudah ada sebelum pemisahan ini tetap dianggap sebagai saldo utama. Saldo dicadangkan saat permintaan diajukan dan dikembalikan jika admin menolak. Setelah mengubah Firebase Database Rules, salin rules terbaru dari `node set-db-rules.js` ke Firebase Console; penulisan data akun dan permintaan penarikan hanya dilakukan server.

Untuk membuat kode referral unik bagi semua akun yang sudah ada, jalankan sekali setelah konfigurasi `.env` terisi:

```bash
node scripts/migrateReferralCodes.js
```

Script aman dijalankan ulang; kode referral lama yang berupa UID akan diganti.

Sebelum memakai pencarian dan paginasi cursor di Admin Panel, jalankan migrasi indeks user satu kali:

```bash
node scripts/migrateAdminUserIndexes.js
node set-db-rules.js
```

Paste rules yang dicetak ke Firebase Console dan terbitkan rules tersebut. Migrasi menambahkan `created_at` dan `username_lower` pada akun lama serta membangun indeks banding aktif; script aman dijalankan ulang.

Sebelum deploy perubahan indeks stok dan daftar penarikan admin, jalankan migrasi operasional dalam maintenance window agar data tidak berubah selama backfill. Script hanya melakukan dry-run secara default:

```bash
node scripts/migrateOperationalIndexes.js
node scripts/migrateOperationalIndexes.js --apply
node set-db-rules.js
```

Pastikan project dan database pada `.env` adalah target yang benar sebelum memakai `--apply`. Periksa ringkasan dry-run dan selesaikan nomor stok duplikat terlebih dahulu; migrasi akan berhenti jika menemukannya. Terbitkan rules hasil `node set-db-rules.js` sebelum deploy kode yang memakai indeks baru. Migrasi produksi tidak dijalankan otomatis oleh aplikasi.

### 3. Seed Data Firebase (Manual)

Di Firebase Realtime Database, buat struktur data awal:

```json
{
  "countries": {
    "indonesia_reguler": {
      "tab": "indo",
      "country_name": "Indonesia",
      "flag": "????",
      "price": 5000
    },
    "usa_reguler": {
      "tab": "luar",
      "country_name": "United States",
      "flag": "????",
      "price": 15000
    }
  },
  "users": {
    "UID_USER_KAMU": {
      "username": "nama_user",
      "balance": 100000
    }
  }
}
```

Lalu tambah stok nomor dari **Admin Panel ? Tambah Stok**.

## Struktur Folder

```
+-- server.js                    # Entry point Express
+-- src/
�   +-- config/firebase.js       # Firebase Admin SDK init
�   +-- middleware/
�   �   +-- authUser.js          # Auth middleware untuk user
�   �   +-- authAdmin.js         # Auth middleware untuk admin
�   +-- routes/
�   �   +-- purchaseRoutes.js    # POST /api/purchase
�   �   +-- orderRoutes.js       # POST /api/orders/:id/*
�   �   +-- cancelRoutes.js      # POST /api/orders/:id/cancel
�   �   +-- adminRoutes.js       # POST /api/admin/*
�   +-- services/
�   �   +-- purchaseService.js   # Logika beli + atomic transaction
�   �   +-- orderService.js      # OTP request, resend, submit, complete
�   �   +-- cancelService.js     # Cancel + refund
�   �   +-- expiryGuardian.js    # Background job expiry stok
�   �   +-- telegramService.js   # Kirim notifikasi Telegram
�   +-- utils/retryTransaction.js
+-- public/
�   +-- index.html               # User Panel
�   +-- admin.html               # Admin Panel
�   +-- js/
�       +-- firebase-config.js   # Firebase web SDK config
�       +-- user-panel.js        # Logic user panel
�       +-- admin-panel.js       # Logic admin panel
```

## Fitur

- ?? **Beli Nomor Instant** � Timer 15 menit, stok diklaim secara kondisional
- ?? **User Panel** � Tab Indo/Luar, saldo real-time, timer countdown
- ?? **Admin Panel** � Monitor order, input OTP, kelola stok/user/penarikan, dan audit aktivitas admin
- ?? **Notifikasi Telegram** � OTP request & resend auto-notify admin
- ?? **Resend OTP** � Maksimal satu kali dengan cooldown 5 menit yang ditegakkan server
- ?? **Auto-Refund** � Cancel order = saldo kembali 100%
- ? **Expiry Guardian** � Cron terproteksi memproses order kedaluwarsa dalam batch berindeks
- **Referral** � Kode undangan unik berformat `RATUXXXXX`; pengundang mendapat komisi 50% tanpa batas jumlah deposit sukses. Akun yang terlanjur mendaftar tanpa kode dapat mengaitkannya sekali dari halaman Undang Teman.
- **Tarik Saldo** � Permintaan manual DANA, GoPay, dan SeaBank; biaya gratis, minimum penarikan Rp 1.000 dan saldo yang bisa ditarik minimal Rp 15.000 untuk akses. Bonus deposit pertama (1x untuk deposit sukses pertama: Rp 10.000 sampai Rp 24.999 mendapat 50%, Rp 25.000 ke atas mendapat 100%; deposit sukses di bawah Rp 10.000 tidak mendapat bonus; bonus tetap berlaku untuk deposit berikutnya minimal Rp 10.000) tidak dapat ditarik. Permintaan tampil di dashboard admin dan dikirim melalui Telegram.
