# Locked End-to-End QA Execution Plan

Dokumen ini adalah **kontrak eksekusi terkunci** (_single source of truth_) dari awal sampai selesai untuk menguji `babehwash-laundry-beta` tanpa keluar jalur, tanpa memotong jalan, dan tanpa berhenti di tengah jalan untuk menanyakan pilihan bercabang.

Pendekatan ini menggabungkan tiga praktik industri dari senior engineer dan komunitas vibe coding:

1. **Spec-Driven Locked Plan:** seluruh fase, batas cakupan, dan syarat lulus ditetapkan di Git sebelum eksekusi dimulai.
2. **Externalized State Machine:** status kemajuan disimpan di tabel state dokumen ini (bukan di ingatan chat) agar konteks sesi tetap stabil walaupun sesi berpindah atau diringkas.
3. **Hard Verification Gates & Anti-Shortcut Policy:** fase berikutnya dilarang dibuka sebelum bukti lulus fase sebelumnya dicatat secara nyata.

- **Branch Kerja:** `docs/qa-test-strategy`
- **Peta Cakupan:** [TEST_PLAN.md](./TEST_PLAN.md)
- **Daftar Charter SBTM:** [EXPLORATORY_CHARTERS.md](./EXPLORATORY_CHARTERS.md)

---

## 1. Alur State Machine (Wajib Berurutan)

```text
[PHASE_0_BASELINE]
        |
        v (gate: quality checks & unit test hijau)
[PHASE_1_SMOKE_SWEEP]
        |
        v (gate: semua rute publik & dashboard dicatat status console/network-nya)
[PHASE_2_TIER1_MONEY_OPS]
        |
        v (gate: CH-02 & CH-03 selesai + data uji dibersihkan)
[PHASE_3_TIER1_RBAC_VOID]
        |
        v (gate: CH-04 selesai + celah admin/audit-logs diputuskan & teruji)
[PHASE_4_TIER2_MASTER_MOBILE]
        |
        v (gate: CH-05 & CH-06 selesai + defect log lengkap)
[PHASE_5_PLAYWRIGHT_RATCHET]
        |
        v (gate: skenario Tier 1 terkunci di e2e/ dan test:e2e hijau)
[PHASE_6_FIX_AND_RELEASE_GATE]
        |
        v (gate: 0 bug S1/S2, semua command gate hijau, PR siap ke staging)
      [DONE]
```

**Status Saat Ini:** `WAITING_STAGING_DEPLOY_AND_E2E_CREDENTIALS` (`PHASE_0_BASELINE` lulus `[x]`; `PHASE_1` rute publik lulus, rute `_app` terautentikasi menunggu deploy staging + kredensial `owner`).

---

## 2. Kebijakan Anti-Shortcut (Wajib Dipatuhi Agent)

Aturan berikut mengikat selama seluruh eksekusi `PHASE_0` sampai `PHASE_6`:

1. **Dilarang loncat fase:** setiap fase hanya boleh ditandai `[x]` setelah bukti verifikasi (output command, daftar URL yang dicek, atau hasil test Playwright) ditulis di log fase tersebut.
2. **Dilarang melemahkan test:** tidak boleh menambahkan `test.skip`, menghapus assertion, menukar staging CRUD dengan mock API, atau menuliskan "lulus secara visual" tanpa bukti console/network/command.
3. **Dilarang diam-diam meninggalkan TODO atau bug Tier 1:** bug `S1` (crash/kehilangan data/keamanan) atau `S2` (alur utama gagal) wajib masuk Defect Log di [TEST_PLAN.md](./TEST_PLAN.md) dan diselesaikan sebelum `PHASE_6` ditutup.
4. **Dilarang mengubah kode di luar cakupan:** perbaikan hanya menyentuh bug yang tercatat di Defect Log dan file test `e2e/` terkait. Tidak boleh melakukan refactor kosmetik di luar daftar.
5. **Aturan Eskalasi Tunggal:** agent jalan lurus menyelesaikan semua fase secara otomatis. Agent hanya boleh berhenti dan bertanya kepada pengguna jika menemui **hard blocker**:
   - URL server/staging atau kredensial akun uji tidak tersedia atau gagal login.
   - Tindakan memerlukan operasi destruktif di database atau menyentuh environment `production`.
   - Ada kegagalan layanan eksternal berbayar/kunci rahasia (misalnya token Fonnte WA atau OAuth provider) yang membutuhkan intervensi pengguna.

---

## 3. Input Prasyarat (Diberikan Sekali di Awal)

Agar seluruh fase bisa berjalan tanpa interupsi di tengah jalan, pastikan prasyarat berikut tersedia sebelum masuk `PHASE_1`:

| Prasyarat                          | Keterangan                                                                           | Status |
| :--------------------------------- | :----------------------------------------------------------------------------------- | :----: |
| URL target uji                     | URL lokal (`http://localhost:3760`) atau URL `staging` yang aktif                    | `[ ]`  |
| Akun uji `owner`                   | Email + password (lewat env var `E2E_EMAIL`/`E2E_PASSWORD`, tidak di-commit ke Git)  | `[ ]`  |
| Akun uji peran terbatas (opsional) | Untuk verifikasi 403 UI/API pada `admin`, `cashier`, `workshop`, `courier`, `viewer` | `[ ]`  |
| Persetujuan mulai                  | Konfirmasi satu kali untuk menjalankan `PHASE_0` s.d. `PHASE_6`                      | `[ ]`  |

---

## 4. Rincian Fase & Hard Exit Gate

### PHASE_0_BASELINE — Verifikasi Kesehatan Kode & Test Saat Ini

- **Status:** `[x]`
- **Langkah wajib:**
  1. Jalankan pemeriksaan statis dan automated test yang sudah ada:
     ```bash
     bun run lint && bun run lint:tw && bun run lint:docs && bun run typecheck && bun run test && bun run build
     ```
  2. Jalankan smoke E2E dasar yang tidak membutuhkan kredensial:
     ```bash
     bun run test:e2e
     ```
  3. Verifikasi `GET /health` dan `GET /health/ready` pada target uji.
- **Hard Exit Gate:** Semua command exit code `0`. Jika ada error bawaan, catat di Defect Log dan perbaiki dulu sebelum masuk `PHASE_1`.
- **Bukti Verifikasi:** Run awal (`baseline-runner`): `lint` (0 error, 32 warn), `lint:tw` (0 warn), `lint:docs` (61 files, 0 issues), `typecheck`, dan `build` lulus. `bun run test` gagal 1/252 (`DEF-004`, `refresh-lock.test.ts:168`). `bun run test:e2e` gagal (`DEF-005`: Chromium lokal belum terpasang & `playwright.config.ts` tanpa `dev:api`). Health staging terverifikasi 200 OK via `api-staging` dan `web-staging/api/*`. Re-verifikasi Wave 2 (`baseline-runner`): seluruh gate **exit 0** setelah fix `wave2-fixer` — `bunx playwright install chromium`, `format:check`, `lint` (0 error, 32 warn), `lint:tw` (0 warn), `lint:docs` (61 files, 0 issues), `typecheck`, `test` (32/32 file, 252/252 test), `build` (web + api dry-run), dan `PLAYWRIGHT_BASE_URL=https://babehwash-laundry-beta-web-staging.babehwash-laundry.workers.dev bun run test:e2e` (`5 passed`, `3 skipped` butuh kredensial staging).

### PHASE_1_SMOKE_SWEEP — Penyapuan Seluruh Rute di Browser (`CH-01`)

- **Status:** `[~]` (Rute publik & unauth selesai; rute terautentikasi terblokir)
- **Langkah wajib:**
  1. Buka seluruh rute publik (`/login`, `/signup`, `/forgot-password`, `/reset-password`, `/invite/token-tidak-valid`, `/nota/token-tidak-valid`, rute 404).
  2. Login sebagai `owner`, lalu kunjungi seluruh rute di `apps/web/src/routes/_app/`: `/`, `/pos`, `/orders`, `/customers`, `/production`, `/deliveries`, `/master/outlets`, `/master/services`, `/master/perfumes`, `/master/items`, `/master/inventory`, `/master/payment-methods`, `/master/vouchers`, `/settings/users`, `/settings/audit-logs`, `/profile`.
  3. Di setiap rute, periksa DevTools Console (harus 0 uncaught error) dan Network (tidak boleh ada 4xx/5xx tak terduga atau panggilan langsung ke `*.supabase.co`).
  4. Periksa konsistensi ketidaksesuaian awal yang ditemukan saat screening: `apps/web/src/lib/access.ts` memberi `admin` izin `audit.read`, sedangkan `apps/api/src/routes/core.ts` menjaga `GET /audit-logs` dengan `requireOwner()`.
- **Hard Exit Gate:** 100% rute terverifikasi tercatat statusnya di tabel `TEST_PLAN.md`; setiap error masuk Defect Log.
- **Bukti Verifikasi:** Sweep publik live pada `https://babehwash-laundry-beta-web-staging.babehwash-laundry.workers.dev` (`browser-sweeper`): `/login`, `/signup`, `/forgot-password`, `/reset-password`, `/invite/token-tidak-valid`, `/rute-tidak-ditemukan`, serta redirect unauth `/`, `/pos`, `/settings/audit-logs` bersih (0 panggilan `*.supabase.co`, 0 key bocor). Ditemukan `DEF-001` (`S1` staging `WEB_ORIGIN` CSRF 403), `DEF-002` (`S2` `/nota/$token` 404 proxy), dan `DEF-003` (`S2` `admin` `audit.read`). Sweep `_app` terautentikasi tertahan karena: (1) `DEF-001` perlu deploy staging, (2) tidak ada kredensial akun uji `E2E_EMAIL`/`E2E_PASSWORD`, dan (3) DB staging belum berisi data uji operasional (0 services/customers/orders/inventory/vouchers).

### PHASE_2_TIER1_MONEY_OPS — Uji Mendalam Uang & Operasional (`CH-02`, `CH-03`)

- **Status:** `[ ]`
- **Langkah wajib:**
  1. Jalankan charter `CH-02` di [EXPLORATORY_CHARTERS.md](./EXPLORATORY_CHARTERS.md): buat pelanggan uji dari POS, tambah layanan + parfum, uji voucher valid & tidak valid, uji DP vs lunas, uji submit ganda, verifikasi `/orders/$orderId` dan nota publik `/nota/$token` (tanpa login).
  2. Jalankan charter `CH-03`: lookup order di `/production`, majukan tahap produksi, verifikasi pengurangan stok inventori idempoten (ADR 0008), buat tugas `/deliveries`, unggah bukti foto valid & tolak file invalid, selesaikan tugas.
  3. Bersihkan record uji yang dibuat di `staging` (atau tandai jelas dengan prefix `E2E-` untuk pembersihan di akhir).
- **Hard Exit Gate:** Semua item B-01 s.d. B-07, C-05, dan C-07 terverifikasi dengan bukti; 0 bug S1/S2 terbuka tanpa tindak lanjut.
- **Bukti Verifikasi:** _Diisi saat eksekusi._

### PHASE_3_TIER1_RBAC_VOID — Void, RBAC, & Isolasi Tenant (`CH-04`)

- **Status:** `[ ]`
- **Langkah wajib:**
  1. Uji siklus `request-void`, `reject-void`, dan `approve-void`.
  2. Uji proteksi API dan UI untuk peran non-owner (termasuk memastikan tidak ada kebocoran `audit-logs`, `members`, `approve-void`, dan isolasi lintas organisasi/outlet sesuai ADR 0006).
  3. Pastikan mutasi penting muncul di `/settings/audit-logs`.
- **Hard Exit Gate:** Semua item A-01 s.d. A-07, D-01, D-02, E-02 terverifikasi; ketidaksesuaian `admin`/`audit-logs` tercatat jelas untuk diperbaiki di `PHASE_6` (atau diverifikasi ulang setelah fix).
- **Bukti Verifikasi:** _Diisi saat eksekusi._

### PHASE_4_TIER2_MASTER_MOBILE — Master Data, Profil, & Mobile (`CH-05`, `CH-06`)

- **Status:** `[ ]`
- **Langkah wajib:**
  1. Uji tambah/ubah/cari/filter pada pelanggan dan master data (`outlets`, `services`, `perfumes`, `items`, `payment-methods`).
  2. Uji batas validasi input (field kosong, angka negatif/nol, teks panjang) dan upload logo outlet/avatar `/profile`.
  3. Uji viewport ponsel `390x844` pada `/pos`, `/production`, `/deliveries`, `/orders` untuk menangkap overflow horizontal atau tombol terpotong.
  4. Bersihkan seluruh data uji Tier 2.
- **Hard Exit Gate:** Semua item B-08, C-01 s.d. C-04, C-06, D-03, E-03, E-04 terverifikasi dan dicatat di `TEST_PLAN.md`.
- **Bukti Verifikasi:** _Diisi saat eksekusi._

### PHASE_5_PLAYWRIGHT_RATCHET — Kunci Skenario Tier 1 ke E2E Otomatis

- **Status:** `[ ]`
- **Langkah wajib:**
  1. Perluas [laundry-ops-flow.spec.ts](../../e2e/laundry-ops-flow.spec.ts) agar mencakup smoke seluruh rute `_app` (bukan hanya 7 rute awal) serta alur inti POS → order → nota publik → produksi → void.
  2. Tambahkan assertion console error dan tidak ada request `5xx` di test E2E.
  3. Jalankan `bun run test:e2e` sampai lulus stabil tanpa flakiness.
- **Hard Exit Gate:** File spec baru/terbarui lulus `oxlint`, `typecheck`, `prettier`, dan `bun run test:e2e`.
- **Bukti Verifikasi:** _Diisi saat eksekusi._

### PHASE_6_FIX_AND_RELEASE_GATE — Perbaikan Defect & Quality Gate Final

- **Status:** `[ ]`
- **Langkah wajib:**
  1. Perbaiki semua bug `S1`/`S2` (dan `S3` berisiko rendah yang jelas penyebabnya, termasuk penyelarasan RBAC `admin` pada `audit-logs`) dengan commit atomik per perbaikan (`fix: ...`).
  2. Jalankan ulang test yang terdampak perbaikan.
  3. Jalankan full quality gate:
     ```bash
     bun run lint && bun run lint:tw && bun run lint:docs && bun run typecheck && bun run test && bun run test:e2e && bun run build
     ```
  4. Pastikan tidak ada sisa data uji di `staging`, perbarui semua status `[x]` di [TEST_PLAN.md](./TEST_PLAN.md), lalu buat ringkasan hasil akhir dan buka PR dari `docs/qa-test-strategy` ke `staging`.
- **Hard Exit Gate:** 0 bug `S1`/`S2` terbuka, semua perintah quality gate exit code `0`, `git status` bersih.
- **Bukti Verifikasi:** _Diisi saat eksekusi._

---

## 5. Protokol Resume Sesi (Anti-Context-Drift)

Jika sesi chat terputus atau dimulai ulang di tengah jalan, agent wajib:

1. Membaca file ini (`docs/qa/EXECUTION_PLAN.md`) dan `docs/qa/TEST_PLAN.md` terlebih dahulu.
2. Mencari fase pertama yang statusnya masih `[ ]`.
3. Melanjutkan tepat dari langkah pertama yang belum selesai pada fase tersebut, tanpa mengulang perencanaan dari nol atau menawarkan menu pilihan ulang.
