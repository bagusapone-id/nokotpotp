# REDESIGN BLUEPRINT — NOKOS OTP (RATU NOKOS)
**Phase 1: Design & UI/UX Architecture**
*Status: Rancangan — belum diimplementasikan*

---

## STEP 1 — FULL PROJECT AUDIT

### Halaman & Routes

| Route | File | Tipe | Keterangan |
|---|---|---|---|
| `/` | `landing.html` | Static | Halaman publik / marketing |
| `/landing` | `landing.html` | Static | Alias dari `/` |
| `/login` | `index.html` | SPA | Form login (tab login aktif) |
| `/register` | `index.html` | SPA | Form daftar (tab register aktif) |
| `/beranda` | `index.html` | SPA | Shop / beli nomor |
| `/riwayat` | `index.html` | SPA | Riwayat order & deposit |
| `/profil` | `index.html` | SPA | Profil pengguna + theme toggle |
| `/withdrawal` | `withdrawal.html` | Dedicated | Tarik saldo |
| `/referral` | `referral.html` | Dedicated | Program undang teman |
| `/admin` | `admin.html` | Dedicated | Panel admin |
| `/pindah` | `pindah.html` | Static | Redirect notice |
| `404` | `404.html` | Error | Halaman tidak ditemukan |
| `500` | `500.html` | Error | Halaman error server |

### Komponen & State

**SPA (index.html) — 3 screen utama:**
- `#splash-screen` — loading awal
- `#login-screen` — auth (login + register dalam satu halaman, switch tab)
- `#app-screen` — seluruh aplikasi pengguna

**App sections (di dalam `#app-screen`):**
- `#shop-section` — browse & beli nomor (default)
- `#history-section` — riwayat order + deposit
- `#profile-section` — profil & pengaturan

**Modals (dalam index.html):**
- `#math-challenge-modal` — verifikasi manusia (muncul saat centang checkbox)
- `#feature-promo-modal` — promo tarik saldo & referral
- `#account-policy-modal` — kebijakan akun aktif
- `#banned-modal` — akun dibatasi
- `#load-error-modal` — gagal koneksi
- `#timeout-modal` — OTP timeout, tombol refund
- `#success-modal` — konfirmasi berhasil
- `#deposit-modal` — top up saldo (multi-step: pilih nominal → pilih metode → instruksi)

**Dedicated pages:**
- `withdrawal.html` — form penarikan + riwayat penarikan + modal tambah rekening + dialog konfirmasi
- `referral.html` — kode undangan + statistik komisi + riwayat komisi + daftar teman

### JS Files
- `user-panel.js` — semua logika pengguna (auth, shop, order, balance, history, profile, deposit)
- `withdrawal.js` — logika penarikan saldo
- `referral.js` — logika program referral
- `admin-panel.js` — panel admin
- `firebase-config.js` — inisialisasi Firebase
- `theme.js` — dark/light theme toggle
- `page-leaving.js` — anti-blank screen saat navigasi kembali
- `page-loading.js` — global loading utilities

### Fungsi yang WAJIB dipertahankan
- Autentikasi Firebase (login, register, logout)
- Math challenge (anti-bot checkbox)
- Pembelian nomor otomatis
- Request OTP & timer countdown
- Cancel order & refund otomatis
- Balance real-time listener
- Deposit via payment gateway (multi-step)
- Penarikan saldo (dengan saved accounts)
- Program referral (kode, komisi, riwayat)
- Riwayat order & deposit
- Profil pengguna
- Dark/light theme
- Notifikasi & error banners
- Admin panel

---

## STEP 2 — OLD DESIGN ANALYSIS (Apa yang Harus Ditinggalkan)

### Pola lama yang harus dibuang sepenuhnya:

1. **Login screen** — Card putih/gelap di tengah dengan tab login/register di atas form. Branding "Nokos OTP" sebagai teks besar di kiri atas card. Susunan: logo → teks branding → card form.

2. **App topbar** — Bar horizontal tipis dengan logo + nama di kiri, tombol refresh + URL di kanan. Generik, tidak berkarakter.

3. **Balance hero** — Label "Total Saldo" di atas, angka besar di bawah, dua kotak breakdown di bawahnya. Tombol Top-Up sejajar horizontal. Semua rata kiri, monoton.

4. **Tab navigasi** — Pill segment tabs horizontal untuk memilih negara/kategori. Terasa seperti template.

5. **Country list** — List vertikal dengan 1 kolom atau 2 kolom card dengan ikon bendera, nama, harga, tombol beli. Layout tidak membedakan diri dari marketplace generik.

6. **Bottom nav** — 5 ikon vertikal dengan label teks uppercase kecil. Aktif ditandai dengan warna hijau + garis di atas. Standar, tidak khas.

7. **History section** — Tab "Order" / "Deposit" dengan list card vertikal. Tiap entry: nama di kiri, jumlah di kanan, status badge + meta di bawah. Formulaik.

8. **Profile section** — Card dengan avatar + nama, lalu list detail di bawah (UID, referral code, join date). Theme toggle di bawah. Logout button merah di bawah. Sangat generik.

9. **Withdrawal page** — Topbar + balance hero + form card + history card. Layout linier, vertikal, predictable.

10. **Referral page** — Topbar + hero text + card-card vertikal. Semua card sejajar dari atas ke bawah.

11. **Landing page** — Nav sticky + hero section + 4 stat card + features grid + bonus section + steps + FAQ + CTA + footer. Tipikal landing page SaaS generik.

12. **Pola visual umum** — Card dengan border radius 10-14px, semua elemen dibungkus card, shadow generik, semua rata kiri, tidak ada komposisi visual.

---

## STEP 3 — NEW INFORMATION ARCHITECTURE

### Prinsip Navigasi Baru

**Konsep:** Ratu Nokos bukan marketplace biasa. Ini adalah *tool* — pengguna datang dengan tujuan spesifik (beli nomor, cek OTP, tarik saldo). Navigasi harus mencerminkan ini: **action-first**, bukan browse-first.

**Keputusan navigasi utama:**
- Tidak ada bottom nav 5-ikon generik
- Navigasi utama adalah **Command Bar** — satu bar di bawah yang berisi 3 aksi utama: Beli, Riwayat, Akun
- Navigasi sekunder (Withdrawal, Referral) diakses dari Akun, bukan dari nav utama
- Topbar menjadi **Status Bar** — hanya menampilkan status koneksi, nama akun, dan saldo ringkas

### Sitemap Baru

```
Landing (/)
│
└── Auth (/login, /register)
    ├── Login
    └── Register
        └── App (/beranda)
            ├── [TAB 1] Shop — Browse & Beli Nomor
            │   ├── Filter kategori (Indo / Luar)
            │   ├── Search
            │   ├── Daftar nomor
            │   └── Active orders panel (slide-up dari bawah)
            ├── [TAB 2] Activity — Riwayat & Transaksi aktif
            │   ├── Tab: Order aktif
            │   ├── Tab: Semua order
            │   └── Tab: Deposit
            └── [TAB 3] Account — Profil & Tools
                ├── Balance summary
                ├── Quick actions: Top-up, Tarik, Referral
                ├── Info akun
                ├── Pengaturan (tema)
                └── Logout

Dedicated Pages:
├── /withdrawal — Tarik Saldo
├── /referral — Program Referral
└── /admin — Panel Admin
```

### User Journey Utama

**Journey 1: Beli Nomor (happy path)**
1. App terbuka → langsung ke Shop (tab aktif)
2. Scroll/search → pilih nomor → tombol Beli muncul
3. Confirm beli → Active Order muncul di atas shop list
4. OTP masuk → kode tampil di Active Order card
5. Done

**Journey 2: Top-Up**
1. Dari Account tab → klik "Top-Up"
2. Deposit modal terbuka (sudah ada, cukup direskin)
3. Pilih nominal → pilih metode → ikuti instruksi

**Journey 3: Tarik Saldo**
1. Dari Account tab → klik "Tarik Saldo" → navigasi ke `/withdrawal`
2. Form penarikan + riwayat di satu halaman

**Journey 4: Cek OTP aktif**
1. Badge merah di Command Bar (tab Activity)
2. Tap Activity → tab "Aktif" langsung terbuka
3. Lihat nomor + timer + tombol Request OTP / Cancel

---

## STEP 4 — NEW PAGE LAYOUT

### 4.1 LANDING PAGE (`/`)

**Konsep:** Editorial dark, bukan landing page generik. Inspirasi: Vercel, Linear, Resend. Konten minimal, typografi besar, satu CTA dominan.

**Layout (mobile-first, max-width 400px):**

```
┌─────────────────────────────────────┐
│  [Logo N]  NOKOS               [CTA]│  ← Nav: logo kiri, CTA kanan, tidak ada menu
├─────────────────────────────────────┤
│                                     │
│  NOMOR VIRTUAL                      │  ← Eyebrow uppercase kecil, warna hijau
│  UNTUK SEMUA                        │  ← H1 sangat besar (2.5rem+), bold ekstrem
│  VERIFIKASI.                        │  ← Titik sebagai aksent tipografi
│                                     │
│  Beli nomor WA & OTP instan.        │  ← Satu kalimat deskripsi
│  Mulai Rp 500.                      │  ← Harga sebagai hook, bukan fitur
│                                     │
│  [Mulai Sekarang →]                 │  ← Satu CTA, full-width, hijau
│                                     │
├─────────────────────────────────────┤
│  5.000+        10.000+     100%     │  ← Stat bar horizontal — 3 angka inline
│  Pengguna      OTP         Refund   │
├─────────────────────────────────────┤
│                                     │
│  ───── Cara Kerja ─────             │  ← Section divider bergaya editorial
│                                     │
│  01  Daftar & Top Up                │  ← Numbered list besar, bukan card
│      Buat akun, isi saldo           │
│                                     │
│  02  Pilih Nomor                    │
│      Indonesia atau luar negeri     │
│                                     │
│  03  Terima OTP                     │
│      Kode masuk dalam hitungan det  │
│                                     │
├─────────────────────────────────────┤
│                                     │
│  ───── Program Bonus ─────          │
│                                     │
│  BONUS REFERRAL                     │  ← Dua blok horizontal berdampingan
│  50%  │  BONUS DEPOSIT              │
│  Komisi│  100%                      │
│  teman │  Top up pertama            │
│                                     │
├─────────────────────────────────────┤
│                                     │
│  Pertanyaan Umum                    │  ← FAQ accordion — tidak berubah struktur
│  ...                                │
│                                     │
├─────────────────────────────────────┤
│  © Nokos OTP   [Mulai Sekarang →]  │  ← Footer minimal
└─────────────────────────────────────┘
```

**Perubahan kunci vs lama:**
- H1 jauh lebih besar dan bold — bukan "Beli Nokos WhatsApp dan OTP Instan" tapi kalimat impact singkat
- Stat cards (4 card vertikal) → diganti stat bar horizontal satu baris
- Features grid 3-col → diganti numbered list editorial vertikal
- Bonus section 2 card vertikal → 2 blok horizontal side-by-side
- Tidak ada "section-top" + "eyebrow" di tiap section — gunakan divider tipografi saja

---

### 4.2 AUTH SCREEN (`/login`, `/register`)

**Konsep:** Split-screen vertikal. Bukan "card di tengah background polos". Setengah atas adalah *identity zone* — full-bleed hijau/dark dengan typografi besar. Setengah bawah adalah form zone.

**Layout:**

```
┌─────────────────────────────────────┐
│                                     │
│                                     │
│  N                                  │  ← Logo mark besar, bukan ikon kecil
│                                     │
│  Selamat datang                     │  ← Greeting, bukan nama produk
│  di Nokos OTP.                      │
│                                     │
│  Nomor virtual WA & OTP instan.     │  ← Tagline singkat
│                                     │
│                        [60% tinggi] │
├─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ┤  ← Curved separator, bukan garis lurus
│                                     │
│  Masuk    Daftar                    │  ← Tab sejajar teks, bukan pill background
│  ─────                              │  ← Underline aktif, bukan background change
│                                     │
│  Email                              │  ← Field label di atas (floating style)
│  ┌─────────────────────────────┐    │
│  │                             │    │
│  └─────────────────────────────┘    │
│                                     │
│  Password                           │
│  ┌─────────────────────────────┐    │
│  │                          👁 │    │
│  └─────────────────────────────┘    │
│                                     │
│  ☐  Saya bukan robot                │
│                                     │
│  ┌─────────────────────────────┐    │
│  │      Masuk →                │    │  ← Tombol full width, solid hijau
│  └─────────────────────────────┘    │
│                                     │
└─────────────────────────────────────┘
```

**Perubahan kunci vs lama:**
- Tidak ada "login-branding" di luar card yang terasa terpisah
- Identity zone (atas) memberikan karakter visual yang kuat sebelum form
- Tab underline-style (bukan pill/background)
- Field label floating di atas (konsisten dengan SaaS modern)
- Tidak ada ikon di dalam field (menyederhanakan visual)

**Catatan implementasi:**
- `#login-screen` tetap — cukup ubah struktur HTML di dalamnya
- `.login-inner` → konsep baru: `.auth-wrap` dengan flex column, dua zona
- Semua ID input tetap: `#login-email`, `#login-password`, `#register-*`
- Semua ID checkbox tetap: `#login-human-check`, `#register-human-check`

---

### 4.3 APP — SHOP SECTION (`/beranda`)

**Konsep:** Bukan "marketplace dengan search bar + card grid". Ini adalah *command interface* — pengguna tahu apa yang mau dibeli, navigasi harus cepat. Layout: status di atas, aksi di bawah.

**Layout:**

```
┌─────────────────────────────────────┐
│  Rp 24.500          [N] [⟳]        │  ← Status bar: saldo di kiri, logo kecil di kanan
│                      ●●●            │  ← Koneksi status dot
├─────────────────────────────────────┤
│                                     │
│  ══════════════════════════════     │  ← Balance section — bukan "hero" bergaya lama
│  SALDO AKTIF                        │
│  Rp 24.500                          │  ← Angka besar, tapi bukan font 2.25rem dengan
│                                     │    "Total Saldo" label kecil di atas
│  Utama  Rp 20.000  │  Bonus Rp 4.5k│  ← Dua nilai inline, bukan 2 card terpisah
│  [+ Top-Up]                         │  ← Tombol top-up kecil, tidak mendominasi
│                                     │
├─────────────────────────────────────┤
│  INDO  LUAR                         │  ← Tab dua opsi, bukan pill segment
│  ────                               │
├─────────────────────────────────────┤
│  🔍 Cari negara...                  │  ← Search minimal
├─────────────────────────────────────┤
│                                     │
│  ·  ORDER AKTIF (2)                 │  ← Active order banner — hanya muncul jika ada
│  ┌──────────────────────────────┐   │
│  │ +62 ... · WA · 04:32 · [OTP]│   │  ← Compact horizontal card, bukan vertical card
│  └──────────────────────────────┘   │
│                                     │
├─────────────────────────────────────┤
│                                     │
│  INDONESIA                          │  ← Section header tipografi, bukan card title
│  ┌──────────────────────────────┐   │
│  │ 🇮🇩  Telkomsel               │   │  ← Item: bendera + nama + harga kanan
│  │       Rp 1.200          [→]  │   │      panah → menandakan bisa dibeli
│  ├──────────────────────────────┤   │
│  │ 🇮🇩  Indosat                 │   │
│  │       Rp 900             [→] │   │
│  └──────────────────────────────┘   │
│                                     │
│  INTERNASIONAL                      │
│  ...                                │
│                                     │
└─────────────────────────────────────┘
│  [Shop]      [Activity]  [Account]  │  ← Command bar — 3 tab, bukan 5
└─────────────────────────────────────┘
```

**Perubahan kunci vs lama:**
- Topbar tidak lagi menampilkan nama produk "Nokos OTP" + URL — terlalu banyak info tidak berguna
- Balance bukan "hero" besar mendominasi — lebih compact, inline
- Tab hanya 2 (Indo/Luar), bukan segmented pill scroll — dynamic dari Firebase tetap
- Country list tetap list vertikal tapi lebih compact — 1 baris per item, bukan card dengan padding besar
- Active orders bukan "horizontal scroll container" — ditampilkan sebagai expandable banner
- Command bar 3 tab (Shop, Activity, Account) menggantikan bottom nav 5 tab

**JS mapping:**
- `data-user-section="shop"` → tetap pada tab Shop
- `#balance-display`, `#balance-withdrawable`, `#balance-referral` → tetap, hanya pindah posisi
- `#tab-container` → tetap
- `#country-search` → tetap
- `#country-list` → tetap
- `#active-orders-wrapper`, `#active-orders-container` → tetap

---

### 4.4 APP — ACTIVITY SECTION (`/riwayat`)

**Konsep:** Bukan "history page dengan tab Order/Deposit". Ini adalah *activity feed* dengan 3 mode: Aktif (order berjalan), Order (riwayat), Deposit.

**Layout:**

```
┌─────────────────────────────────────┐
│  Activity              [Filter]     │  ← Header section, bukan halaman baru
├─────────────────────────────────────┤
│  Aktif  │  Order  │  Deposit        │  ← 3 tab underline, bukan pill
│  ────   │         │                 │
├─────────────────────────────────────┤
│                                     │
│  [TAB AKTIF]                        │
│                                     │
│  ┌──────────────────────────────┐   │
│  │ STATUS: MENUNGGU OTP         │   │  ← Status badge dominan di atas
│  │ ─────────────────────────── │   │
│  │ +62 821-xxxx-xxxx            │   │  ← Nomor besar
│  │ Telkomsel · Indonesia        │   │
│  │                              │   │
│  │ Sisa waktu: 04:32  ████░░░░  │   │  ← Timer + progress bar
│  │                              │   │
│  │ [Request OTP]  [Batalkan]    │   │  ← Action buttons
│  └──────────────────────────────┘   │
│                                     │
│  [TAB ORDER]                        │
│                                     │
│  Mar 2025                           │  ← Date group header
│  ·  Telkomsel +62...  Rp 1.200  ✓  │  ← Compact list item
│  ·  Indosat +62...    Rp 900    ✓  │
│                                     │
│  Feb 2025                           │
│  ·  WA Luar           Rp 1.400  ✕  │
│                                     │
└─────────────────────────────────────┘
```

**Perubahan kunci vs lama:**
- Tab "Order" lama hanya 2 tab → 3 tab: Aktif, Order, Deposit
- Order aktif sebelumnya di halaman shop (horizontal scroll) → dipindah ke Activity
- Riwayat tidak lagi card dengan banyak padding — compact list dengan date grouping
- Tidak ada `.history-list` card container — langsung list flat

**JS mapping:**
- `#orders-history-list`, `#deposits-history-list` → tetap
- Active order JS tetap tapi panelnya dipindah ke Activity section

---

### 4.5 APP — ACCOUNT SECTION (`/profil`)

**Konsep:** Bukan "profile card dengan detail-detail di bawah". Ini adalah *account hub* — satu titik untuk semua aksi terkait akun dan keuangan.

**Layout:**

```
┌─────────────────────────────────────┐
│                                     │
│  ┌──────────────────────────────┐   │
│  │  B                           │   │  ← Avatar initial besar
│  │  bagus@gmail.com             │   │  ← Email
│  │  ID: Ratu_xxxx               │   │  ← Username kecil di bawah
│  └──────────────────────────────┘   │
│                                     │
│  KEUANGAN                           │  ← Section label
│  ┌──────────────────────────────┐   │
│  │ Saldo Utama       Rp 20.000 │   │
│  ├──────────────────────────────┤   │
│  │ Saldo Bonus        Rp 4.500 │   │
│  ├──────────────────────────────┤   │
│  │ [+ Top-Up]  [↓ Tarik Saldo] │   │
│  └──────────────────────────────┘   │
│                                     │
│  AKSI                               │  ← Section label
│  ┌──────────────────────────────┐   │
│  │ Undang Teman         →       │   │  ← Menu row tappable
│  ├──────────────────────────────┤   │
│  │ Kebijakan Akun       →       │   │
│  └──────────────────────────────┘   │
│                                     │
│  AKUN                               │  ← Section label
│  ┌──────────────────────────────┐   │
│  │ Kode Referral: RATU_xxx      │   │
│  ├──────────────────────────────┤   │
│  │ Bergabung: 1 Jan 2025        │   │
│  ├──────────────────────────────┤   │
│  │ Tampilan  [●○] Gelap         │   │  ← Theme toggle inline
│  └──────────────────────────────┘   │
│                                     │
│  [Keluar →]                         │  ← Tombol logout tidak dalam card
│                                     │
└─────────────────────────────────────┘
```

**Perubahan kunci vs lama:**
- Tidak ada `.profile-card` tunggal besar — dipecah menjadi section-section fungsional
- Balance summary ada di Account (bukan hanya di Shop)
- Quick actions (Top-Up, Tarik) langsung accessible dari Account
- Menu rows untuk navigasi ke Referral dll — bukan tombol terpisah
- Avatar lebih besar dan prominent
- Logout tidak dalam card — standalone di bawah

**JS mapping:**
- `#profile-username`, `#profile-email`, `#profile-uid`, `#profile-avatar` → tetap
- `#profile-referral-code`, `#profile-referral-lock`, `#profile-created-at` → tetap
- `data-theme-toggle`, `data-theme-label` → tetap
- `#logout-btn` → tetap

---

### 4.6 WITHDRAWAL PAGE (`/withdrawal`)

**Konsep:** Bukan "topbar + balance hero + form card". Ini adalah *action page* yang langsung menampilkan form sebagai fokus utama, dengan balance sebagai konteks di samping.

**Layout:**

```
┌─────────────────────────────────────┐
│  ← Tarik Saldo            [⟳]      │  ← Topbar minimal — back + judul + refresh
├─────────────────────────────────────┤
│                                     │
│  NOMINAL                            │  ← Label section langsung (tidak ada hero)
│  ┌──────────────────────────────┐   │
│  │  Rp  ___________________    │   │  ← Input besar, mata uang di kiri
│  └──────────────────────────────┘   │
│  [15rb]  [25rb]  [50rb]            │  ← Preset kecil di bawah input
│                                     │
│  Saldo tersedia: Rp 20.000          │  ← Konteks saldo — kecil, di bawah preset
│                                     │
│  TUJUAN                             │  ← Section label
│  ┌──────────────────────────────┐   │
│  │  DANA  ● +62 812-xxxx-xxxx   │   │  ← Saved account aktif
│  └──────────────────────────────┘   │
│  + Tambah rekening baru             │  ← Link, bukan tombol besar
│                                     │
│  ┌──────────────────────────────┐   │
│  │      Kirim Permintaan →      │   │  ← CTA utama
│  └──────────────────────────────┘   │
│                                     │
├─────────────────────────────────────┤
│  RIWAYAT PENARIKAN                  │
│  ...                                │
└─────────────────────────────────────┘
│  [Shop]      [Activity]  [Account]  │  ← Command bar sama
└─────────────────────────────────────┘
```

**Perubahan kunci vs lama:**
- Balance hero (blok besar di atas) dihilangkan → diganti satu baris "Saldo tersedia"
- Form langsung menjadi konten pertama (above the fold)
- Tombol submit dari `.submit-btn` standalone ke full-width CTA
- Section header lebih clean — uppercase label, bukan `.section-title` dengan ikon

**JS mapping:**
- `#available-balance`, `#balance-total-wd`, `#balance-referral-wd` → tetap
- `#withdrawal-amount`, `#withdrawal-form`, `#withdrawal-submit` → tetap
- `#saved-accounts-list`, `#add-account-btn` → tetap
- `#withdrawal-history`, `#withdrawal-message` → tetap

---

### 4.7 REFERRAL PAGE (`/referral`)

**Konsep:** Bukan halaman dengan banyak card vertikal. Ini adalah *share-first page* — kode referral dan link langsung di atas, besar dan mudah di-share. Stats di bawah sebagai reward.

**Layout:**

```
┌─────────────────────────────────────┐
│  ← Undang Teman           [⟳]      │  ← Topbar minimal
├─────────────────────────────────────┤
│                                     │
│  Ajak teman.                        │  ← H1 impactful
│  Dapat 50%.                         │
│                                     │
│  ┌──────────────────────────────┐   │
│  │  KODE UNDANGANMU             │   │  ← Kode referral — BESAR, prominent
│  │                              │   │
│  │  RATU_XXXXX                  │   │  ← Monospace besar
│  │                              │   │
│  │  [Salin Kode]  [Bagikan →]  │   │  ← Dua aksi utama
│  └──────────────────────────────┘   │
│                                     │
│  Link: nokos.id/r/RATU_XXXXX        │  ← URL kecil di bawah
│                                     │
├─────────────────────────────────────┤
│  STATISTIKMU                        │
│                                     │
│  12 Teman         Rp 48.000         │  ← Dua angka besar berdampingan
│  Bergabung        Total Komisi      │
│                                     │
├─────────────────────────────────────┤
│  KOMISI TERBARU                     │
│  · bagus123  Rp 5.000  3 hari lalu  │  ← Compact list
│  · user456   Rp 2.500  1 mgg lalu  │
│  ...                                │
├─────────────────────────────────────┤
│  CARA KERJA                         │
│  Bagikan kode → teman deposit →     │  ← Teks inline, bukan 3 step card
│  kamu dapat 50% komisi              │
└─────────────────────────────────────┘
```

**Perubahan kunci vs lama:**
- Hero text + card kode + card stats + card history + card simulasi → disederhanakan menjadi 3 zona: share zone, stats zone, activity zone
- Kode referral jauh lebih prominent (besar, center stage)
- Simulasi komisi (tabel) dihilangkan — terlalu teknis, diganti kalimat singkat
- Stats 2 angka besar berdampingan — bukan 2 stat card terpisah

**JS mapping:**
- `#referral-code-display`, `#copy-code-btn`, `#copy-link-btn` → tetap
- `#invite-link`, `#copy-message` → tetap
- `#invited-count`, `#total-earned` → tetap
- `#commission-history`, `#referral-list` → tetap
- `#claim-referral-card`, `#claim-referral-form`, `#claim-referral-code` → tetap

---

### 4.8 MODALS

**Math Challenge Modal** — tetap centered, tapi dengan visual lebih "fun":
- Background gelap dengan dot pattern halus (via CSS)
- Dialog lebih compact, angka soal sangat besar
- Tidak ada border radius berlebihan — lebih angular

**Deposit Modal** (multi-step) — tetap bottom sheet (promo-overlay style):
- Step 1 (amount): chip grid tetap, tapi lebih compact 3 kolom
- Step 2 (method): list bank dengan ikon kiri, nama kanan, panah
- Step 3 (instruksi): payment instructions

**Success / Timeout / Banned modals** — semua tetap bottom sheet, reskin visual.

**Feature Promo Modal** — tetap bottom sheet, reskin.

**Dialog overlay (withdrawal)** — tetap bottom sheet, reskin.

---

### 4.9 ERROR PAGES (404, 500)

**Konsep:** Bukan "teks + link" di tengah. Halaman yang berkarakter.

**Layout:**

```
┌─────────────────────────────────────┐
│                                     │
│         404                         │  ← Angka sangat besar, tipografi dominan
│                                     │
│         Halaman tidak ditemukan.    │  ← Satu kalimat
│                                     │
│         [← Kembali ke beranda]     │  ← Satu link
│                                     │
└─────────────────────────────────────┘
```

---

### 4.10 LOADING / SPLASH SCREEN

**Konsep:** Bukan logo + spinner dots. Satu karakter tipografi besar yang fade in.

```
┌─────────────────────────────────────┐
│                                     │
│         N                           │  ← Logo mark saja, sangat besar
│                                     │
└─────────────────────────────────────┘
```

---

## STEP 5 — DESIGN SYSTEM BARU

### 5.1 Color Palette

```css
:root {
  /* Base — bukan hitam mati, bukan abu-abu flat */
  --bg: #0c0e14;        /* background utama — almost black dengan hint biru */
  --s1: #13161f;        /* surface 1 — card background */
  --s2: #1a1e2a;        /* surface 2 — input, inset */
  --s3: #222736;        /* surface 3 — hover state, subtle accent */

  /* Border */
  --line: #252a3a;      /* border default — lebih gelap dari lama */
  --line2: #323850;     /* border emphasis */

  /* Green brand — #2DA44E (dari brief) → digunakan untuk CTA dan accent utama */
  --g: #2DA44E;
  --g-text: #3dbc63;    /* slightly lighter untuk contrast di atas bg gelap */
  --g-dim: rgba(45,164,78,.08);
  --g-bdr: rgba(45,164,78,.18);

  /* Status colors */
  --amber: #d97706;
  --amber-text: #fbbf24;
  --amber-dim: rgba(217,119,6,.08);
  --amber-bdr: rgba(217,119,6,.2);

  --rose: #dc2626;
  --rose-text: #f87171;
  --rose-dim: rgba(220,38,38,.08);
  --rose-bdr: rgba(220,38,38,.2);

  --sky: #2563eb;
  --sky-text: #60a5fa;
  --sky-dim: rgba(37,99,235,.08);
  --sky-bdr: rgba(37,99,235,.2);

  --purple: #7c3aed;
  --purple-text: #a78bfa;
  --purple-dim: rgba(124,58,237,.08);
  --purple-bdr: rgba(124,58,237,.2);

  /* Typography */
  --text: #f1f5f9;      /* primary — putih dengan hint abu */
  --text2: #8892a4;     /* secondary — lebih gelap dari lama (#94a3b8 → #8892a4) */
  --text3: #4a5568;     /* tertiary / placeholder */

  /* Semantic */
  --ok: var(--g-text);
  --err: var(--rose-text);
}
```

**Alasan perubahan warna dari palette lama:**
- `--bg: #0c0e14` (lama `#0f1117`) — lebih dalam, hint biru memberi kesan *depth*
- `--g-text: #3dbc63` (lama `#4ade80`) — hijau kurang neon, lebih premium
- `--g: #2DA44E` (dari brief) — warna brand resmi, dipakai di CTA solid
- Border lebih gelap — mengurangi visual noise di halaman yang dense

---

### 5.2 Typography

**Font:** Tetap `Outfit` (sudah diload) + `monospace` untuk angka numerik

**Type Scale:**
```
Display  — 2.5rem, weight 900, tracking -0.06em  → H1 landing, angka hero
Heading1 — 1.75rem, weight 800, tracking -0.05em → Page title
Heading2 — 1.25rem, weight 700, tracking -0.04em → Section title
Heading3 — 1rem,    weight 600, tracking -0.02em → Card title, label penting
Body     — 0.875rem, weight 400, lh 1.6          → Teks biasa
Small    — 0.75rem,  weight 500                  → Meta, timestamp
Label    — 0.625rem, weight 700, tracking 0.08em, uppercase → Section header
Mono     — Outfit mono weight 700                → Angka, kode, nomor telepon
```

**Prinsip tipografi:**
- Headings di halaman utama menggunakan tracking sangat negatif (`-0.05em`)
- Angka numerik (saldo, harga, kode) selalu `font-family: var(--mono); font-weight: 700`
- Label section uppercase (`KEUANGAN`, `AKSI`, `RIWAYAT`) — tidak bold, tracking 0.1em
- Tidak ada mix antara `font-size: .5rem` dan `font-size: .625rem` untuk label — standardisasi ke `.625rem`

---

### 5.3 Spacing & Layout

**Grid:** Kolom tunggal, `max-width: 400px`, margin auto
**Padding halaman:** `16px` horizontal
**Gap antar section:** `1px border` (bukan margin) — menggunakan border-bottom sebagai divider
**Component internal padding:**
- Card besar: `20px`
- Card compact: `14px 16px`
- Menu row: `14px 16px`
- Input: `12px 14px`
- Button: height `44px` untuk primary, `36px` untuk secondary, `28px` untuk tertiary

**Spacing philosophy:**
- Gunakan `gap` pada flex/grid, bukan `margin-bottom` individual
- Tidak ada `padding: 22px` di satu tempat dan `padding: 20px` di tempat lain — standardisasi
- Section divider: `border-bottom: 1px solid var(--line)` pada parent container, bukan `<div class="h-line">`

---

### 5.4 Component Tokens

**Border radius:**
- `--r-sm: 6px`   → input, badge kecil
- `--r-md: 10px`  → card, button
- `--r-lg: 16px`  → modal, overlay
- `--r-xl: 24px`  → bottom sheet top corners
- Tidak ada `border-radius: 14px` di satu tempat dan `12px` di tempat lain

**Shadow:**
- Tidak digunakan untuk card-card internal
- Hanya untuk modal overlay: `box-shadow: 0 -4px 24px rgba(0,0,0,.4)`

**Transition:**
- Default: `150ms ease`
- Interactive states: `opacity`, `border-color`, `color` — bukan `transform` untuk hover

---

### 5.5 Button System

```
Primary     → background: var(--g), color: #fff, h: 44px
Secondary   → border: 1px solid var(--line2), color: var(--text2), h: 44px
Ghost       → background: var(--s2), border: 1px solid var(--line), h: 36px
Danger      → background: var(--rose-dim), border: rose-bdr, color: rose-text, h: 36px
Link        → no border no bg, color: var(--g-text), h: auto
Icon        → w: 36px h: 36px, background: var(--s2), border: line
```

**Tidak ada:** `btn-sky`, `btn-amber`, `btn-purple` sebagai varian terpisah — cukup gunakan warna semantik via inline modifier pada satu class `.btn--status`

---

### 5.6 Input System

**Standard field:**
```
background: var(--s2)
border: 1px solid var(--line)
border-radius: var(--r-sm)
height: 44px
padding: 0 14px
color: var(--text)
placeholder color: var(--text3)
focus: border-color: var(--g-bdr), outline: none
```

**Tidak ada `.field-row` + `.field-ico` + `.field-inp` tiga elemen terpisah** — cukup `.field` dengan `position: relative` dan ikon sebagai `::before` pseudo atau inline SVG jika diperlukan.

**Label:** Selalu di atas field (`display: block; margin-bottom: 6px`), bukan floating/placeholder.

---

### 5.7 Navigation — Command Bar

Menggantikan bottom nav 5-tab:

```css
.command-bar {
  position: fixed;
  bottom: 0;
  width: min(100%, 400px);
  height: 56px;
  display: grid;
  grid-template-columns: 1fr 1fr 1fr;
  background: var(--s1);
  border-top: 1px solid var(--line);
}
.command-tab {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 4px;
  color: var(--text3);
  font-size: 0.625rem;
  font-weight: 700;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}
.command-tab.active {
  color: var(--g-text);
}
.command-tab.active::before {
  content: '';
  position: absolute;
  top: 0;
  width: 32px;
  height: 2px;
  background: var(--g-text);
  border-radius: 0 0 2px 2px;
}
```

**Badge notifikasi** (order aktif):
```css
.command-tab[data-badge]::after {
  content: attr(data-badge);
  position: absolute;
  top: 8px;
  right: calc(50% - 18px);
  min-width: 16px;
  height: 16px;
  background: var(--rose-text);
  color: #fff;
  border-radius: 8px;
  font-size: 0.5625rem;
  font-weight: 700;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 0 3px;
}
```

---

### 5.8 List Item — Country/Service

Menggantikan country card lama:

```
┌──────────────────────────────────────┐
│  🇮🇩  Telkomsel           Rp 1.200 →│
│       Indonesia · 15 menit           │
└──────────────────────────────────────┘
```

```css
.service-item {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 13px 16px;
  border-bottom: 1px solid var(--line);
  cursor: pointer;
  transition: background 150ms;
}
.service-item:active { background: var(--s2); }
.service-flag { font-size: 1.25rem; flex-shrink: 0; }
.service-info { flex: 1; min-width: 0; }
.service-name { font-size: 0.875rem; font-weight: 600; color: var(--text); }
.service-meta { font-size: 0.75rem; color: var(--text3); margin-top: 1px; }
.service-price { font-family: var(--mono); font-size: 0.875rem; font-weight: 700; color: var(--text); flex-shrink: 0; }
.service-arrow { color: var(--text3); font-size: 11px; margin-left: 6px; }
```

---

### 5.9 Active Order Card

Compact, single-line card untuk order aktif:

```
┌────────────────────────────────────────┐
│ ● +62 812-xxxx-xxxx  Telkomsel  04:32  │
│   [OTP: 123456]                [Batal] │
└────────────────────────────────────────┘
```

```css
.active-order-item {
  padding: 11px 16px;
  border-bottom: 1px solid var(--line);
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.active-order-row1 {
  display: flex;
  align-items: center;
  gap: 8px;
}
.active-order-dot { width: 7px; height: 7px; border-radius: 50%; background: var(--g-text); animation: pulse 1.6s infinite; }
.active-order-number { font-family: var(--mono); font-size: 0.875rem; font-weight: 700; color: var(--text); flex: 1; }
.active-order-operator { font-size: 0.75rem; color: var(--text3); }
.active-order-timer { font-family: var(--mono); font-size: 0.75rem; font-weight: 700; color: var(--amber-text); }
```

---

### 5.10 Skeleton Loading

Tetap gunakan shimmer animation, tapi lebih subtle:

```css
@keyframes shimmer {
  from { background-position: -300px 0; }
  to   { background-position:  300px 0; }
}
.sk {
  background: linear-gradient(90deg, var(--s2) 25%, var(--s3) 50%, var(--s2) 75%);
  background-size: 600px 100%;
  animation: shimmer 1.2s infinite;
  border-radius: var(--r-sm);
}
```

---

### 5.11 Toast / Notification

Menggantikan `#notif-banners` yang fixed di bawah topbar:

```css
.toast-wrap {
  position: fixed;
  top: max(16px, env(safe-area-inset-top));
  left: 50%;
  transform: translateX(-50%);
  width: min(calc(100% - 32px), 368px);
  z-index: 90;
  display: flex;
  flex-direction: column;
  gap: 6px;
  pointer-events: none;
}
.toast {
  background: var(--s1);
  border: 1px solid var(--line2);
  border-radius: var(--r-md);
  padding: 10px 14px;
  display: flex;
  align-items: center;
  gap: 9px;
  font-size: 0.8125rem;
  pointer-events: auto;
  box-shadow: 0 4px 16px rgba(0,0,0,.35);
}
```

---

### 5.12 Responsive Behavior

Semua halaman: `max-width: 400px`, centered, mobile-first.
- Tidak ada breakpoint desktop yang berbeda — ini adalah mobile product
- Pada layar > 400px: konten tercentral, background tetap `--bg`
- Pastikan `safe-area-inset` digunakan untuk bottom nav dan top elements

---

## STEP 6 — DESIGN SPECIFICATION

### 6.1 Sitemap Lengkap Baru

```
Landing (/)
└── marketing content

Auth
├── /login → index.html [#login-screen, tab login aktif]
└── /register → index.html [#login-screen, tab register aktif]

App (index.html — #app-screen)
├── /beranda → Shop section
├── /riwayat → Activity section
└── /profil → Account section

Dedicated
├── /withdrawal → withdrawal.html
├── /referral → referral.html
└── /admin → admin.html

Utility
├── /landing → landing.html
├── /pindah → pindah.html
├── 404 → 404.html
└── 500 → 500.html
```

---

### 6.2 Function Mapping — Lama ke Baru

| Fungsi Lama | ID/Selector Lama | Letak Baru | Perubahan |
|---|---|---|---|
| Balance display | `#balance-display` | App status bar + Account section | CSS position saja |
| Balance breakdowns | `#balance-withdrawable`, `#balance-referral` | Account section | CSS position saja |
| Tab negara | `#tab-container` | Shop section — tetap di bawah search | CSS saja |
| Search | `#country-search` | Shop section | CSS saja |
| Country list | `#country-list` | Shop section | Reskin list item |
| Active orders | `#active-orders-wrapper` | Activity section — tab Aktif | Pindah section |
| Riwayat order | `#orders-history-list` | Activity section — tab Order | Reskin |
| Riwayat deposit | `#deposits-history-list` | Activity section — tab Deposit | Reskin |
| Profil | `#profile-username` dll. | Account section | Reskin |
| Theme toggle | `data-theme-toggle` | Account section | CSS saja |
| Logout | `#logout-btn` | Account section | CSS saja |
| Math challenge | `#math-challenge-modal` | Tetap — centered modal | Reskin dialog |
| Deposit modal | `#deposit-modal` | Tetap — bottom sheet | Reskin |
| Promo modal | `#feature-promo-modal` | Tetap | Reskin |
| Policy modal | `#account-policy-modal` | Tetap | Reskin |
| Banned modal | `#banned-modal` | Tetap | Reskin |
| Success modal | `#success-modal` | Tetap | Reskin |
| Timeout modal | `#timeout-modal` | Tetap | Reskin |
| Error banner | `#error-banner` | Tetap — sticky bawah topbar baru | CSS saja |
| Notif banners | `#notif-banners` | Toast system baru | Reskin CSS |
| Bottom nav | `.bottom-nav .nav-pill` | Command Bar 3 tab | HTML + CSS baru |

**Catatan kritis:** `data-user-section` attribute tetap digunakan untuk navigasi SPA. Yang berubah hanya mapping visual: 5 tab → 3 tab (Withdrawal dan Referral masuk ke Account section sebagai menu rows).

---

### 6.3 Component HTML Baru — Command Bar

```html
<!-- Menggantikan <nav class="bottom-nav"> -->
<nav class="command-bar" aria-label="Navigasi utama">
  <a href="/beranda" class="command-tab active" data-user-section="shop" aria-current="page">
    <i class="fa-solid fa-house"></i>
    <span>Shop</span>
  </a>
  <a href="/riwayat" class="command-tab" data-user-section="activity">
    <i class="fa-solid fa-clock-rotate-left"></i>
    <span>Aktivitas</span>
  </a>
  <a href="/profil" class="command-tab" data-user-section="account">
    <i class="fa-solid fa-user-circle"></i>
    <span>Akun</span>
  </a>
</nav>
```

**Perubahan JS yang diperlukan:**
- `USER_SECTION_PATHS` di `user-panel.js` perlu ditambah key `activity` → `"/riwayat"`
- `USER_SECTION_TITLES` perlu ditambah `activity`
- Selector `[data-user-section]` di nav — tetap bekerja jika atribut dijaga
- History section JS tidak perlu diubah — hanya section `id` dijaga

---

### 6.4 Auth Screen — HTML Skeleton Baru

```html
<div id="login-screen">
  <div class="auth-identity-zone">
    <div class="auth-logo-mark">N</div>
    <div class="auth-headline">
      Selamat datang<br>di <em>Nokos OTP.</em>
    </div>
    <div class="auth-tagline">Nomor virtual WA & OTP instan.</div>
  </div>
  <div class="auth-form-zone">
    <!-- Tab switch -->
    <div class="auth-tabs" role="tablist">
      <button id="tab-login-btn" class="auth-tab active" onclick="showAuthTab('login')">Masuk</button>
      <button id="tab-register-btn" class="auth-tab" onclick="showAuthTab('register')">Daftar</button>
    </div>
    <!-- Alerts — ID tetap -->
    <div id="auth-error" class="auth-alert auth-alert--error hidden">...</div>
    <div id="auth-success" class="auth-alert auth-alert--success hidden">...</div>
    <!-- Login form — semua ID tetap -->
    <form id="login-form">...</form>
    <!-- Register form — semua ID tetap -->
    <form id="register-form" style="display:none">...</form>
  </div>
</div>
```

---

### 6.5 Responsive Scroll Behavior

- `#app-scroll-area` — tetap, `padding-top` disesuaikan dengan tinggi status bar baru
- Status bar baru tinggi `48px` (sama dengan sebelumnya)
- Command bar baru tinggi `56px` → `padding-bottom` scroll area disesuaikan ke `72px`
- `updateScrollPadding()` di `user-panel.js` perlu disesuaikan dengan tinggi command bar baru

---

### 6.6 Dark Mode Variables (theme.js)

Variabel untuk LIGHT mode perlu diupdate mengikuti palette baru:

```js
// LIGHT theme override
{
  '--bg': '#f8fafc',
  '--s1': '#ffffff',
  '--s2': '#f1f5f9',
  '--s3': '#e2e8f0',
  '--line': '#e2e8f0',
  '--line2': '#cbd5e1',
  '--text': '#0f172a',
  '--text2': '#475569',
  '--text3': '#94a3b8',
  '--g-text': '#16a34a',  // hijau lebih gelap untuk kontras di background putih
  '--g-dim': 'rgba(22,163,74,.06)',
  '--g-bdr': 'rgba(22,163,74,.2)',
}
```

---

### 6.7 Admin Panel

Tidak ada perubahan struktur atau desain admin — `admin.html` hanya mendapat reskin warna mengikuti design system baru. Fungsionalitas tidak berubah.

---

### 6.8 Error Pages (404, 500)

**New HTML structure:**
```html
<body>
  <main class="error-page">
    <div class="error-code">404</div>
    <div class="error-message">Halaman tidak ditemukan.</div>
    <a href="/" class="error-cta">← Kembali ke beranda</a>
  </main>
</body>
```

**New CSS:**
```css
body { background: #0c0e14; color: #f1f5f9; font-family: 'Outfit', sans-serif; display: grid; place-items: center; min-height: 100vh; }
.error-page { text-align: center; padding: 24px; }
.error-code { font-size: clamp(5rem, 25vw, 8rem); font-weight: 900; color: #252a3a; letter-spacing: -0.08em; line-height: 1; }
.error-message { font-size: 1rem; color: #8892a4; margin: 12px 0 20px; }
.error-cta { color: #3dbc63; font-size: 0.875rem; font-weight: 600; }
```

---

### 6.9 Pindah Page

Tidak ada perubahan — halaman redirect, tidak memerlukan redesign.

---

### 6.10 Implementasi Prioritas

Urutan pengerjaan yang disarankan:

1. **Design system CSS** — Buat variables baru, reset classes, typography, button, input, component tokens. Ini fondasi semua halaman.

2. **Landing page** — Paling mandiri, tidak ada JS yang terpengaruh.

3. **Auth screen** — `#login-screen` HTML restrukturisasi. Semua ID input dipertahankan.

4. **Command bar + App status bar** — Gantikan bottom nav dan topbar. Update JS mapping `USER_SECTION_PATHS`.

5. **Shop section** — Balance compact, service list baru, search tetap.

6. **Activity section** — Pindahkan active orders dari shop ke sini, tambah tab ketiga "Aktif".

7. **Account section** — Profil + balance + quick actions + settings.

8. **Modals** — Reskin semua modal (tidak ada perubahan JS).

9. **Withdrawal page** — Restrukturisasi HTML, semua ID JS dipertahankan.

10. **Referral page** — Restrukturisasi HTML, semua ID JS dipertahankan.

11. **Error pages** — 404, 500.

12. **Admin page** — Hanya reskin warna.

13. **theme.js** — Update LIGHT mode variables.

---

## CATATAN IMPLEMENTASI

### Hal yang TIDAK boleh diubah saat implementasi:
- Semua `id` yang digunakan oleh JS (lihat tabel mapping di 6.2)
- Semua `class` yang digunakan oleh JS (`is-checked`, `is-verifying`, `hidden`, `active`, `fu`, `sk`)
- Semua `data-*` attribute yang digunakan oleh JS
- Logic flow `classList.add("hidden")` / `classList.remove("hidden")` — CSS `.hidden{display:none!important}` WAJIB ada
- `aria-*` attribute pada modal — digunakan oleh JS (`aria-hidden`)
- Form `id` dan input `id` — digunakan oleh JS event listeners

### Breaking changes yang perlu penyesuaian JS minimal:
1. **Command bar 3-tab** — tambahkan `activity` ke `USER_SECTION_PATHS` dan `USER_SECTION_TITLES`
2. **Active orders di Activity** — section `#history-section` perlu mendukung sub-tab ketiga "Aktif" atau active orders dipindah ke HTML baru tapi tetap dikontrol JS yang ada
3. **Scroll padding** — `updateScrollPadding()` perlu tahu tinggi command bar baru

### Yang tidak perlu perubahan JS sama sekali:
- Math challenge flow
- Deposit modal flow
- Balance listeners
- Order purchase flow
- OTP timer
- Cancel/refund flow
- Authentication flow
- Referral flow
- Withdrawal flow
- History loading

---

*Blueprint ini adalah panduan implementasi lengkap. Setiap keputusan di atas didasarkan pada audit penuh codebase, bukan asumsi. Implementasi dapat dimulai setelah blueprint dikonfirmasi.*
