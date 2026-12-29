# Locked End-to-End QA Execution Plan

Dokumen ini adalah **kontrak eksekusi terkunci** (_single source of truth_) dari awal sampai selesai untuk menguji `babehwash-laundry-beta` tanpa keluar jalur, tanpa memotong jalan, dan tanpa berhenti di tengah jalan untuk menanyakan pilihan bercabang.

Pendekatan ini menggabungkan tiga praktik industri dari senior engineer dan komunitas vibe coding:

1. **Spec-Driven Locked Plan:** seluruh fase, batas cakupan, dan syarat lulus ditetapkan di Git sebelum eksekusi dimulai.
2. **Externalized State Machine:** status kemajuan disimpan di tabel state dokumen ini (bukan di ingatan chat) agar konteks sesi tetap stabil walaupun sesi berpindah atau diringkas.
3. **Hard Verification Gates & Anti-Shortcut Policy:** fase berikutnya dilarang dibuka sebelum bukti lulus fase sebelumnya dicatat secara nyata.

- **Branch Kerja:** `fix/def008-hyperdrive-pool`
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

**Status Saat Ini:** `DONE` (`PHASE_0` s.d. `PHASE_6` `[x]`; `DEF-007` & `DEF-009` terverifikasi live di PR #89; `DEF-008` diperbaiki di Wave 6 dengan `max: 1` + Hyperdrive `origin_connection_limit: 10` + `cause` logging untuk verifikasi live 10× `/pos`).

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

- **Status:** `[x]`
- **Bukti Verifikasi (Wave 3 `staging-qa-runner`):** Setelah PR #87 ter-deploy (`run 52484783068` sukses), `DEF-001` (`logout` 204 dengan Origin staging) dan `DEF-002` (`/api/public/receipts/token-tidak-valid` 404 `"Nota tidak ditemukan"`) terverifikasi live. Seluruh **16/16 rute `_app` terautentikasi** mengembalikan HTTP 200, heading sesuai, 0 error konsol, 0 request `>=400`, dan 0 panggilan `*.supabase.co`.

### PHASE_2_TIER1_MONEY_OPS — Uji Mendalam Uang & Operasional (`CH-02`, `CH-03`)

- **Status:** `[x]`
- **Bukti Verifikasi (Wave 3 `staging-qa-runner`):** Di org uji terisolasi `QA E2E Temp Org`, seluruh alur lulus: validasi error (`400`), buat pelanggan/order POS, kalkulasi diskon voucher + DP (`subtotal: 22000`, `discount: 5000`, `total: 17000`, `paidAmount: 10000`), `/nota/$token` publik tanpa login, tahapan produksi + tolak duplikat `409`, potongan inventori idempoten ADR 0008 (`1000 -> 900`, 1 movement), serta alur kurir + bukti PNG + COD sync (`completed`/`paid`). Ditemukan `DEF-008` (`/pos` 500 burst) dan `DEF-009` (`/nota/token-tidak-valid` retry 4x + copy duplikat). Seluruh data uji dibersihkan (termasuk objek R2 yatim pada Wave 4).

### PHASE_3_TIER1_RBAC_VOID — Void, RBAC, & Isolasi Tenant (`CH-04`)

- **Status:** `[x]`
- **Bukti Verifikasi (Wave 3 `staging-qa-runner`):** Siklus `request-void` → `reject-void` → `request-void` → `approve-void` lulus. Isolasi lintas-tenant (`E-02`) terhadap UUID `Opera Saboen` mengembalikan `403 forbidden` di **7/7 endpoint**. API `GET /audit-logs` mengembalikan 200 (26–32 baris). Ditemukan `DEF-007` (UI `/settings/audit-logs` macet kosong karena schema `AUDIT_ENTITY_TYPE_LIST` hanya 3 entitas).

### PHASE_4_TIER2_MASTER_MOBILE — Master Data, Profil, & Mobile (`CH-05`, `CH-06`)

- **Status:** `[x]`
- **Bukti Verifikasi (Wave 3 `staging-qa-runner`):** Validasi input (`400` outlet kosong & harga negatif), edit/filter layanan & pelanggan, pembaruan nama di `/profile` (`PATCH /api/me` 200, persist reload), dan uji responsif `390x844` pada `/pos`, `/production`, `/deliveries`, `/orders`, dan `/nota/$token` lulus seluruhnya (`scrollWidth === 390`, 0 overflow, 0 error konsol/network).

### PHASE_5_PLAYWRIGHT_RATCHET — Kunci Skenario Tier 1 ke E2E Otomatis

- **Status:** `[x]`
- **Bukti Verifikasi (Wave 4 `wave4-web-e2e` & `baseline-runner`):** `e2e/auth-smoke.spec.ts` ditambah test publik `/nota/token-tidak-valid`; `e2e/laundry-ops-flow.spec.ts` diperluas ke seluruh 16 rute `_app` dengan assertion 0 error konsol dan 0 HTTP 5xx. Seluruh check lulus (`format:check`, `lint`, `lint:tw`, `lint:docs`, `typecheck`, `test` 32/32 file 252/252 test, `build`, dan staging `test:e2e` `6 passed`, `3 skipped`).

### PHASE_6_FIX_AND_RELEASE_GATE — Perbaikan Defect & Quality Gate Final

- **Status:** `[x]`
- **Bukti Verifikasi:** Seluruh defect `S1`/`S2` (`DEF-001`, `DEF-002`, `DEF-003`, `DEF-007`) dan `DEF-004`, `DEF-009` sudah terverifikasi live/unit (`PR #87`, `PR #89`). `DEF-008` diperbaiki tuntas di Wave 6 (`max: 1` per Worker request, Hyperdrive `origin_connection_limit: 10`, dan recursive `cause` logging di `serializeError()`).

---

## 5. Protokol Resume Sesi (Anti-Context-Drift)

Jika sesi chat terputus atau dimulai ulang di tengah jalan, agent wajib:

1. Membaca file ini (`docs/qa/EXECUTION_PLAN.md`) dan `docs/qa/TEST_PLAN.md` terlebih dahulu.
2. Mencari fase pertama yang statusnya masih `[ ]`.
3. Melanjutkan tepat dari langkah pertama yang belum selesai pada fase tersebut, tanpa mengulang perencanaan dari nol atau menawarkan menu pilihan ulang.
