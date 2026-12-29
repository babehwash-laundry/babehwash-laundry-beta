# Exploratory Testing Charters (SBTM)

Dokumen ini berisi daftar _charter_ singkat berbasis **Session-Based Test Management (SBTM)** untuk menguji aplikasi secara terarah tanpa membuang waktu menulis skenario kaku. Setiap sesi dibatasi waktunya (_time-box_) dan merujuk ke ID pada [TEST_PLAN.md](./TEST_PLAN.md).

## Panduan Eksekusi Sesi

- Fokus mencari bug nyata, bukan sekadar memvalidasi _happy path_.
- Di setiap sesi, periksa selalu: **DevTools Console**, **Network (4xx/5xx)**, **empty state**, **loading state**, dan **pesan error dalam Bahasa Indonesia**.
- Catat temuan langsung ke bagian **Defect Log** di [TEST_PLAN.md](./TEST_PLAN.md).
- Jika alur Tier 1 sudah stabil, tandai kandidat untuk dipromosikan ke Playwright E2E di folder `e2e/`.

---

## CH-01: Smoke Sweep Seluruh Rute & Console Hygiene

- **Wave:** 1
- **Time-box:** 20 menit
- **Cakupan:** Semua route di `apps/web/src/routes/` (A-01 s.d. D-03)
- **Misi:** Pastikan setiap halaman bisa dibuka tanpa blank screen, exception React, error konsol, atau request API gagal (4xx/5xx tak terduga).
- **Heuristik yang dicek:**
  - Akses rute privat saat belum login harus redirect ke `/login`.
  - Akses rute tak dikenal memunculkan halaman 404 yang rapi.
  - Navigasi antar menu sidebar tidak memutus state atau menimbulkan layout shift kasar.
- **Kandidat Playwright:** Perluas assertion daftar rute di [laundry-ops-flow.spec.ts](../../e2e/laundry-ops-flow.spec.ts) agar mencakup `/customers`, `/master/perfumes`, `/master/items`, `/master/payment-methods`, `/master/vouchers`, `/settings/users`, `/settings/audit-logs`, dan `/profile`.

## CH-02: Transaksi POS, Pembayaran, & Voucher

- **Wave:** 2
- **Time-box:** 35 menit
- **Cakupan:** B-02, B-03, B-04, C-07
- **Misi:** Uji integritas kalkulasi harga, diskon voucher, status pembayaran, pembuatan order baru, dan tampilan nota publik (`/nota/$token`).
- **Heuristik yang dicek:**
  - Buat pelanggan baru langsung dari POS (cek format nomor WhatsApp dan validasi field kosong).
  - Tambah layanan kiloan/satuan + parfum + voucher valid vs voucher tidak valid/kedaluwarsa.
  - Uji pembayaran sebagian (DP), lunas, dan submit ganda cepat (pastikan tidak membuat order duplikat).
  - Buka tautan `/nota/$token` tanpa sesi login dan pastikan data nota muncul akurat tanpa membocorkan informasi sensitif tenant lain.
- **Kandidat Playwright:** Alur lengkap buat pelanggan → buat order POS → verifikasi di `/orders` → buka `/nota/$token`.

## CH-03: Alur Produksi, Kurir, & Potongan Inventori

- **Wave:** 2
- **Time-box:** 30 menit
- **Cakupan:** B-06, B-07, C-05, E-03
- **Misi:** Pastikan perpindahan status dari antrian produksi sampai tugas kurir selesai berjalan konsisten dan stok inventori terpotong sesuai ledger idempoten (ADR 0008).
- **Heuristik yang dicek:**
  - Cari order di `/production` (lookup) dan majukan tahap produksi secara berurutan.
  - Pastikan stok inventori di `/master/inventory` berkurang tepat sekali (tidak dobel saat reload/retry).
  - Buat tugas antar/jemput di `/deliveries`, unggah bukti foto (uji file valid dan file non-gambar/kebesaran), lalu selesaikan tugas.
  - Pastikan data di halaman `/orders/$orderId` langsung sinkron.
- **Kandidat Playwright:** Advance status produksi + verifikasi riwayat movement inventori.

## CH-04: Siklus Void, RBAC, & Isolasi Akses

- **Wave:** 2
- **Time-box:** 30 menit
- **Cakupan:** B-03, D-01, D-02, E-02
- **Misi:** Verifikasi alur persetujuan void dan pastikan tiap peran hanya melihat serta mengeksekusi aksi yang diizinkan.
- **Heuristik yang dicek:**
  - Ajukan void (`request-void`) dengan peran kasir/owner, lalu uji `approve-void` dan `reject-void`.
  - Pastikan `cashier`, `workshop`, `courier`, dan `viewer` ditolak (UI dan API 403) saat mencoba akses halaman atau aksi di luar haknya (terutama `/settings/users`, `/master/*`, `approve-void`).
  - Cek konsistensi peran `admin` terhadap `/settings/users` dan `/settings/audit-logs` (API memakai `requireOwner()`, sedangkan UI `access.ts` mengizinkan `audit.read` untuk `admin`).
  - Pastikan perubahan penting tercatat di `/settings/audit-logs`.
- **Kandidat Playwright:** Request void → reject/approve void + cek 403 lintas peran.

## CH-05: CRUD Master Data & Validasi Form

- **Wave:** 3
- **Time-box:** 25 menit
- **Cakupan:** B-08, C-01 s.d. C-06
- **Misi:** Pastikan semua halaman CRUD master data dapat menambah, mengubah, mencari/memfilter, dan menonaktifkan/menghapus record tanpa merusak referensi order lama.
- **Heuristik yang dicek:**
  - Input kosong, teks sangat panjang, angka negatif atau nol pada harga/stok.
  - Upload logo outlet di `/master/outlets`.
  - Filter, pencarian, dan pagination pada daftar pelanggan serta item master.
  - Bersihkan record uji setelah sesi selesai.

## CH-06: Profil, Undangan Anggota, & Responsif Mobile

- **Wave:** 3
- **Time-box:** 20 menit
- **Cakupan:** A-05, D-01, D-03, E-04
- **Misi:** Uji pengalaman pengguna baru yang menerima undangan, pembaruan profil/avatar, dan ergonomi layar ponsel untuk peran operasional.
- **Heuristik yang dicek:**
  - Buka `/invite/$token` dengan token tidak valid/kedaluwarsa (pesan error harus ramah pengguna).
  - Ubah nama dan upload/hapus avatar di `/profile`.
  - Uji tampilan lebar ponsel (`390x844`) pada `/pos`, `/production`, `/deliveries`, dan `/orders`: cek overflow horizontal, tombol yang terpotong, dan keterbacaan tabel.

---

## Ringkasan Waktu Total

| Sesi                                 | Wave |    Durasi Target    |
| :----------------------------------- | :--: | :-----------------: |
| `CH-01` Smoke Sweep                  |  1   |      20 menit       |
| `CH-02` POS, Pembayaran, & Voucher   |  2   |      35 menit       |
| `CH-03` Produksi, Kurir, & Inventori |  2   |      30 menit       |
| `CH-04` Void, RBAC, & Isolasi Akses  |  2   |      30 menit       |
| `CH-05` CRUD Master Data             |  3   |      25 menit       |
| `CH-06` Profil, Undangan, & Mobile   |  3   |      20 menit       |
| **Total Estimasi**                   |      | **~2 jam 40 menit** |

Jika waktu lebih ketat lagi, cukup jalankan **Wave 1 + Wave 2** (~1 jam 55 menit) untuk mengamankan seluruh jalur kritis sebelum rilis.
