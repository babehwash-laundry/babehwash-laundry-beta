# Master QA & Testing Plan: Babehwash Laundry Beta

Dokumen ini menjadi satu-satunya peta cakupan pengujian (_single source of truth_) untuk `babehwash-laundry-beta`. Pendekatannya menggabungkan praktik senior engineer dan vibe coding modern: **Risk-Based Testing (RBT)**, **Critical User Journeys (CUJs)**, **Session-Based Test Management (SBTM)**, dan **Playwright Ratchet** (alur yang lolos eksplorasi live dikunci menjadi E2E otomatis).

- **Branch Kerja:** `docs/qa-test-strategy`
- **Target Lingkungan:** `staging` (uji CRUD nyata lalu bersihkan data uji)
- **Dokumen Pendamping:** [EXECUTION_PLAN.md](./EXECUTION_PLAN.md) (kontrak eksekusi terkunci end-to-end) dan [EXPLORATORY_CHARTERS.md](./EXPLORATORY_CHARTERS.md)

## 1. Prinsip & Prioritas Risiko

Tidak semua tombol punya dampak bisnis yang sama. Fitur dibagi menjadi 3 tier:

| Tier                           | Kriteria                                                                                              | Target Pengujian                                                                                      |
| :----------------------------- | :---------------------------------------------------------------------------------------------------- | :---------------------------------------------------------------------------------------------------- |
| **Tier 1 (Kritis)**            | Menyentuh uang, integritas data, autentikasi, isolasi tenant/outlet, atau pembatalan transaksi (void) | 100% diuji mendalam (happy path + edge case + RBAC + error state) dan wajib dikunci ke Playwright E2E |
| **Tier 2 (Operasional)**       | CRUD master data, filter, pagination, unggah gambar/logo, profil, dan riwayat audit                   | Smoke test + validasi form dasar + cek konsol/network tanpa error 4xx/5xx tak terduga                 |
| **Tier 3 (Kosmetik/Sekunder)** | Detail visual minor, state jarang dipakai, variasi tampilan non-kritis                                | Cek sekilas saat sweep; tunda perbaikan jika rilis mendesak                                           |

## 2. Matriks Hak Akses (RBAC)

Sumber acuan: [access.ts](../../apps/web/src/lib/access.ts) dan middleware API (`apps/api/src/routes/*.ts`).

| Fitur / Aksi                            | `owner` | `admin` | `cashier` | `workshop` | `courier` | `viewer` |
| :-------------------------------------- | :-----: | :-----: | :-------: | :--------: | :-------: | :------: |
| Ringkasan (`/`)                         |   Ya    |   Ya    |    Ya     |     Ya     |    Ya     |    Ya    |
| POS Kasir (`/pos`)                      |   Ya    |   Ya    |    Ya     |   Tidak    |   Tidak   |  Tidak   |
| Transaksi (`/orders`, baca)             |   Ya    |   Ya    |    Ya     |     Ya     |    Ya     |    Ya    |
| Approve/Reject Void                     |   Ya    |   Ya    |   Tidak   |   Tidak    |   Tidak   |  Tidak   |
| Pelanggan (`/customers`)                |   Ya    |   Ya    |    Ya     |   Tidak    |   Tidak   |  Tidak   |
| Produksi (`/production`)                |   Ya    |   Ya    |   Tidak   |     Ya     |   Tidak   |  Tidak   |
| Kurir (`/deliveries`)                   |   Ya    |   Ya    |    Ya     |   Tidak    |    Ya     |  Tidak   |
| Master Data (`/master/*`)               |   Ya    |   Ya    |   Tidak   |   Tidak    |   Tidak   |  Tidak   |
| Pengguna & Undangan (`/settings/users`) |   Ya    |  Tidak  |   Tidak   |   Tidak    |   Tidak   |  Tidak   |
| Riwayat Audit (`/settings/audit-logs`)  |   Ya    |   Ya    |   Tidak   |   Tidak    |   Tidak   |  Tidak   |
| Profil (`/profile`)                     |   Ya    |   Ya    |    Ya     |     Ya     |    Ya     |    Ya    |

> Catatan risiko untuk diverifikasi saat Wave 1: pastikan endpoint `GET /members` dan `GET /audit-logs` (yang memakai `requireOwner()`) konsisten dengan `routeAccess` di frontend untuk peran `admin`.

## 3. Feature & Risk Matrix

Status: `[ ]` Belum diuji live | `[~]` Sebagian / perlu perluasan | `[x]` Lulus terverifikasi | `[!]` Ada bug terbuka

### A. Autentikasi, Sesi, & Onboarding (ADR 0009, 0010, 0011)

| ID   | Route Web                             | Endpoint API Utama                                                | Tier | Cakupan Otomatis Saat Ini                                                                                                                        | Status |
| :--- | :------------------------------------ | :---------------------------------------------------------------- | :--: | :----------------------------------------------------------------------------------------------------------------------------------------------- | :----: |
| A-01 | `/login`                              | `POST /api/auth/login`, `GET /api/auth/session`                   |  1   | [auth-smoke.spec.ts](../../e2e/auth-smoke.spec.ts) (UI, BFF cookie, no client Supabase key); staging `WEB_ORIGIN` CSRF fix in Wave 2 (`DEF-001`) | `[!]`  |
| A-02 | `/signup`                             | `POST /api/auth/signup`                                           |  1   | Nav form smoke saja; submit nyata belum diotomasi                                                                                                | `[ ]`  |
| A-03 | `/forgot-password`, `/reset-password` | `POST /api/auth/forgot-password`, `POST /api/auth/reset-password` |  1   | Nav form smoke `/forgot-password`                                                                                                                | `[ ]`  |
| A-04 | `/onboarding`                         | `POST /organizations`                                             |  1   | Unit test API (`onboarding.test.ts`), belum E2E live                                                                                             | `[ ]`  |
| A-05 | `/invite/$token`                      | `GET /me/invitations`, `POST /invitations/accept`                 |  1   | Belum ada E2E                                                                                                                                    | `[ ]`  |
| A-06 | Logout & Refresh                      | `POST /api/auth/logout`, `POST /api/auth/refresh`                 |  1   | Unit test (`refresh-lock.test.ts`, `auth-rest.test.ts`), belum E2E                                                                               | `[ ]`  |
| A-07 | 404 & Redirect Unauth                 | Guard rute `_app.tsx`                                             |  1   | [auth-smoke.spec.ts](../../e2e/auth-smoke.spec.ts) + verified live on staging (`/`, `/pos`, `/settings/audit-logs`, `/rute-tidak-ditemukan`)     | `[x]`  |

### B. Alur Operasional Inti & Uang (Critical User Journeys)

| ID   | Route Web                      | Endpoint API Utama                                                                                              | Tier | Cakupan Otomatis Saat Ini                                                                              | Status |
| :--- | :----------------------------- | :-------------------------------------------------------------------------------------------------------------- | :--: | :----------------------------------------------------------------------------------------------------- | :----: |
| B-01 | `/` (Ringkasan)                | `GET /orders/summary`                                                                                           |  1   | Route load di [laundry-ops-flow.spec.ts](../../e2e/laundry-ops-flow.spec.ts)                           | `[~]`  |
| B-02 | `/pos` (POS Kasir)             | `POST /orders`, `POST /orders/:orderId/payments`, `POST /orders/:orderId/items/:itemId/photo`                   |  1   | Entry point pelanggan saja di `laundry-ops-flow.spec.ts`; submit order, bayar, voucher, foto belum E2E | `[ ]`  |
| B-03 | `/orders` & `/orders/$orderId` | `GET /orders`, `GET /orders/:orderId`, `POST .../request-void`, `POST .../approve-void`, `POST .../reject-void` |  1   | Unit/API test (`orders.test.ts`), route load saja di E2E                                               | `[ ]`  |
| B-04 | `/nota/$token` (Publik)        | `GET /api/v1/public/receipts/:token`, `GET /public/receipts/:token`                                             |  1   | Web proxy 404 `Endpoint tidak ditemukan` (`DEF-002`); dual-mount fix in Wave 2                         | `[!]`  |
| B-05 | Notifikasi WhatsApp            | `POST /orders/:id/send-wa`, `GET /orders/:id/notifications`                                                     |  1   | Unit test (`fonnte.test.ts`), belum E2E/staging check                                                  | `[ ]`  |
| B-06 | `/production`                  | `GET /production/queue`, `GET /production/lookup`, `POST /production/stages`                                    |  1   | Unit test (`operations.test.ts`), route load saja di E2E                                               | `[ ]`  |
| B-07 | `/deliveries`                  | `GET /deliveries`, `POST /deliveries`, `PATCH /deliveries/:taskId`, `POST .../complete`, `POST .../proof`       |  1   | Unit test (`operations.test.ts`), route load saja di E2E                                               | `[ ]`  |
| B-08 | `/customers`                   | `GET/POST /customers`, `GET/PATCH/DELETE /customers/:customerId`, `GET .../orders`                              |  2   | Belum ada E2E                                                                                          | `[ ]`  |

### C. Master Data & Inventori

| ID   | Route Web                 | Endpoint API Utama                                                                                 | Tier | Cakupan Otomatis Saat Ini                                                   | Status |
| :--- | :------------------------ | :------------------------------------------------------------------------------------------------- | :--: | :-------------------------------------------------------------------------- | :----: |
| C-01 | `/master/outlets`         | `CRUD /outlets`, `POST/GET /outlets/:outletId/logo`                                                |  2   | Route load di `laundry-ops-flow.spec.ts`                                    | `[~]`  |
| C-02 | `/master/services`        | `CRUD /services`                                                                                   |  2   | Route load di `laundry-ops-flow.spec.ts`                                    | `[~]`  |
| C-03 | `/master/perfumes`        | `CRUD /perfumes`                                                                                   |  2   | Belum ada E2E                                                               | `[ ]`  |
| C-04 | `/master/items`           | `CRUD /item-catalog`                                                                               |  2   | Belum ada E2E                                                               | `[ ]`  |
| C-05 | `/master/inventory`       | `CRUD /inventory/items`, `GET/PUT/DELETE /inventory/usages`, `POST /adjustments`, `GET /movements` |  1   | Route load di `laundry-ops-flow.spec.ts`; cek idempotency ledger (ADR 0008) | `[ ]`  |
| C-06 | `/master/payment-methods` | `CRUD /payment-methods`                                                                            |  2   | Belum ada E2E                                                               | `[ ]`  |
| C-07 | `/master/vouchers`        | `CRUD /vouchers`                                                                                   |  1   | Belum ada E2E (memengaruhi kalkulasi harga di POS)                          | `[ ]`  |

### D. Pengaturan, Audit, & Profil

| ID   | Route Web              | Endpoint API Utama                            | Tier | Cakupan Otomatis Saat Ini                                                                                    | Status |
| :--- | :--------------------- | :-------------------------------------------- | :--: | :----------------------------------------------------------------------------------------------------------- | :----: |
| D-01 | `/settings/users`      | `CRUD /members`, `POST /invitations`          |  1   | Unit test (`core-data.test.ts`), belum E2E                                                                   | `[ ]`  |
| D-02 | `/settings/audit-logs` | `GET /audit-logs`                             |  2   | Unit test (`audit-logs.test.ts`); `admin` `audit.read` mismatch (`DEF-003`), aligned to owner-only in Wave 2 | `[!]`  |
| D-03 | `/profile`             | `GET/PATCH /me`, `GET/POST/DELETE /me/avatar` |  2   | Unit test (`me.test.ts`), belum E2E                                                                          | `[ ]`  |

### E. Kesehatan Sistem & Keamanan Lintas-Layer

| ID   | Area                        | Target Verifikasi                                                                            | Tier | Status |
| :--- | :-------------------------- | :------------------------------------------------------------------------------------------- | :--: | :----: |
| E-01 | Health & Readiness          | `GET /health`, `GET /health/ready`                                                           |  1   | `[x]`  |
| E-02 | Isolasi Multi-Tenant/Outlet | User organisasi/outlet A tidak bisa membaca atau mengubah data B (ADR 0006)                  |  1   | `[ ]`  |
| E-03 | Upload WebP & R2            | Kompresi/validasi MIME/ukuran file di avatar, logo outlet, foto item, bukti kurir (ADR 0004) |  2   | `[ ]`  |
| E-04 | Responsive Mobile Shell     | Navigasi peran operasional (`cashier`, `workshop`, `courier`) pada viewport ponsel           |  2   | `[ ]`  |

## 4. Gelombang Eksekusi (Wave Plan)

Urutan eksekusi dirancang agar bug paling mahal ketemu lebih dulu dalam waktu sesingkat mungkin:

1. **Wave 1 (Cepat, ~20 menit):** Smoke sweep seluruh rute publik dan dashboard via `/browser` untuk menangkap blank page, error konsol, request API 4xx/5xx, dan redirect auth/RBAC yang salah.
2. **Wave 2 (Prioritas Tinggi, ~45 menit):** Eksekusi charter Tier 1 (`CH-01` s.d. `CH-04`) untuk alur uang dan operasional: POS → pembayaran/voucher → produksi → kurir → nota publik → void → inventori.
3. **Wave 3 (Pelengkap, ~30 menit):** Uji cepat Tier 2 (`CH-05` s.d. `CH-06`) untuk CRUD master data, pengaturan pengguna/undangan, audit logs, profil, dan viewport mobile.
4. **Wave 4 (Playwright Ratchet):** Perluas test E2E di `e2e/` untuk alur Tier 1 yang sudah stabil agar pengujian berikutnya cukup dijalankan otomatis.

## 5. Exit Criteria (Siap Rilis ke `main`)

- Semua item **Tier 1** berstatus `[x]` tanpa bug severity `S1` (Blocker) atau `S2` (Critical).
- Tidak ada kebocoran token Supabase ke client bundle atau browser network.
- Perintah quality gate hijau:
  ```bash
  bun run lint && bun run lint:tw && bun run lint:docs && bun run typecheck && bun run test && bun run build
  ```
- Smoke E2E lulus:
  ```bash
  bun run test:e2e
  ```
- Data uji yang dibuat di `staging` selama pengujian manual/live sudah dibersihkan.

## 6. Defect Log

Catat setiap temuan dari pengujian live atau `/browser` di tabel ini.

| ID        | Severity |       Feature ID       | Route / Endpoint                                                                     | Ringkasan Masalah & Langkah Reproduksi                                                                                                                                                                                                                                                                                                                                               |                           Status                           |
| :-------- | :------: | :--------------------: | :----------------------------------------------------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :--------------------------------------------------------: |
| `DEF-001` |  **S1**  |       A-01, A-02       | `POST web-staging/api/auth/*` (`apps/api/wrangler.jsonc`)                            | `env.staging.vars.WEB_ORIGIN` masih `http://localhost:3760,http://127.0.0.1:3760`, sehingga browser login/logout dari `web-staging` terkena **HTTP 403 `csrf_forbidden`** (`apps/api/src/auth/csrf.ts:71`). Fix config masuk Wave 2; butuh deploy staging agar aktif live.                                                                                                           |          Fixed locally (awaiting staging deploy)           |
| `DEF-002` |  **S2**  |          B-04          | `/nota/$token` (`apps/api/src/app.ts:196`)                                           | Web memanggil `/api/public/receipts/:token`, proxy memotong prefix `/api` menjadi `/public/receipts/:token`, tetapi API hanya me-mount `/api/v1/public/receipts` sehingga mengembalikan 404 `Endpoint tidak ditemukan` (dan React Query me-retry 4x). Fix dual-mount masuk Wave 2.                                                                                                   |          Fixed locally (awaiting staging deploy)           |
| `DEF-003` |  **S2**  |          D-02          | `/settings/audit-logs` (`apps/web/src/lib/access.ts`)                                | Frontend memberi `admin` izin `audit.read`, sedangkan API `core.ts:141` (`requireOwner()`) dan RLS `audit_logs_owner_select` hanya mengizinkan `owner`. Fix hapus `audit.read` dari `admin` masuk Wave 2.                                                                                                                                                                            |          Fixed locally (awaiting staging deploy)           |
| `DEF-004` |  **S3**  |          A-06          | `apps/api/src/auth/refresh-lock.test.ts:168`                                         | Test konkuren gagal intermiten (`expected [reqA, reqB]`, terima `[reqB, reqA]`) karena dua promise `setTimeout(resolve, 10)` di `Promise.all` selesai dalam urutan acak. Fix assertion order-insensitive masuk Wave 2.                                                                                                                                                               |                      Fixed (verified)                      |
| `DEF-005` |  **S3**  |          E2E           | `playwright.config.ts` & mesin lokal                                                 | Binary Playwright Chromium (`chromium_headless_shell-1255`) belum terpasang lokal, dan `playwright.config.ts` hanya menyalakan `dev:web` tanpa `dev:api` (test `/api/auth/session` gagal lokal tanpa `PLAYWRIGHT_BASE_URL` ke staging).                                                                                                                                              | Partial (Chromium installed; local `dev:api` note remains) |
| `DEF-006` |  **S3**  | D-01, B-06, B-07, B-08 | Audit RBAC (`invitations.ts`, `deliveries.ts`, `production.ts`, `customers.ts`, RLS) | Ketidaksesuaian minor: API/RLS `invitations` izinkan `owner`+`admin` tetapi UI `/settings/users` hanya `owner`; `POST /deliveries` izinkan `courier` tetapi UI menyembunyikan tombol buat; `GET /production/queue` izinkan `cashier` padahal web/shared mengecualikannya; `GET /customers` tanpa guard peran; RLS tabel produksi/pengantaran/order lebih longgar daripada guard API. |                            Open                            |

> Skala Severity: **S1** = crash/kehilangan data/celah keamanan | **S2** = alur utama gagal tanpa workaround | **S3** = bug fungsi dengan workaround | **S4** = kosmetik/copy minor.
