# Handoff Overview: Babehwash Laundry MVP v1

- **Date**: 2026-12-02
- **Goal**: Membangun aplikasi operasional laundry multi-outlet **Babehwash Laundry** (POS Kasir, Produksi Workshop berbasis QR, Kurir Jemput/Antar, Inventori otomatis, dan Approval Void Owner) di atas arsitektur `fullstack-mvp`.

## Architecture & Shared Contracts

- **Runtime & Stack**: Bun workspace (`apps/web` TanStack Start + React 19 + Tailwind CSS + shadcn/ui preset `b3Z4MR346a`, `apps/api` Hono + Drizzle ORM + Cloudflare Workers + Hyperdrive + R2, `packages/shared` kontrak `zod/v4-mini`).
- **Locale & Formatting**: `id-ID`, zona waktu `Asia/Jakarta`, mata uang default `IDR` (scale `0`), angka nominal/berat/SKU menggunakan `tabular-nums`.
- **Security & Auth**: Verifikasi JWT ES256 JWKS Supabase dan PostgreSQL RLS tanpa `service_role` (ADR `0001`–`0004`). Perluasan 6 peran (`owner`, `admin`, `cashier`, `workshop`, `courier`, `viewer`) dengan isolasi `outlet_id` pada `memberships` (ADR `0006`).
- **Device & Shell Matrix**:
  - `owner` / `admin`: Desktop-first (`sidebar-07`, responsif ke mobile bottom-nav).
  - `cashier`: Mobile/Tablet-first (bottom-nav, bottom sheet, thumb-zone CTA `>= 44px`).
  - `workshop`: Mobile satu tangan (bottom-nav dengan tombol tengah Scan QR).
  - `courier`: Mobile lapangan (bottom-nav, kartu tugas satu tangan, foto bukti & COD).
- **Integrasi & Pipeline Inti**:
  - WhatsApp Gateway **Fonnte** dipanggil server-side di `apps/api` dan dicatat di `notification_logs` (ADR `0007`).
  - Cetak nota & label produksi via **Web Bluetooth ESC/POS** (Chrome Android) dengan fallback **Print Thermal 58/80mm** (`@media print`).
  - Pengurangan stok inventori otomatis & idempoten pada `inventory_movements` saat order disubmit, serta pembalikan stok (`void_reversal`) saat pengajuan hapus transaksi disetujui `owner`/`admin` (ADR `0008`).
  - Upload foto item/bukti & logo outlet terkompresi lossy WebP ke Cloudflare R2.
  - Seluruh daftar data menggunakan **server-side pagination** (`page`, `pageSize`, `search`, filter) dan endpoint `/summary` terpisah untuk KPI.

## Parallel Execution Plan

### Wave 1 (Start Immediately in Parallel)

- [x] [01-design-and-adrs.md](./01-design-and-adrs.md) - Buat `DESIGN.md` palet Babehwash Laundry dan ADR `0006`–`0008` + update `docs/adr/README.md`
- [x] [02-shared-domain-contracts.md](./02-shared-domain-contracts.md) - Definisikan role, enum, dan kontrak Zod (`zod/v4-mini`) seluruh entitas laundry di `packages/shared`
- [x] [03-database-schema-and-migration.md](./03-database-schema-and-migration.md) - Skema Drizzle, migrasi SQL `0001_extend_app_role.sql` + `0002_laundry_mvp.sql` + RLS, seed, env, dan apply ke Supabase Staging
- [x] [04-web-adaptive-shell-and-theme.md](./04-web-adaptive-shell-and-theme.md) - Token warna tema, shell adaptif (`sidebar-07` desktop + mobile bottom-nav), dan guard akses 6 role

### Wave 2 (After Wave 1: `02`, `03`)

- [x] [05-api-core-data-and-inventory.md](./05-api-core-data-and-inventory.md) - Repository dan route Core Data (outlet, layanan, parfum, item, metode bayar, voucher) serta inventori (Depends on: `02`, `03`)
- [x] [06-api-customers-and-orders.md](./06-api-customers-and-orders.md) - Repository dan route pelanggan, POS order, pembayaran, foto item R2 WebP, deduksi stok otomatis, approval void, dan nota publik (Depends on: `02`, `03`)
- [x] [07-api-production-and-deliveries.md](./07-api-production-and-deliveries.md) - Repository dan route antrian produksi, lookup QR/SKU, checklist tahapan dinamis, serta tugas kurir + COD (Depends on: `02`, `03`)
- [x] [08-api-fonnte-whatsapp-service.md](./08-api-fonnte-whatsapp-service.md) - Layanan WhatsApp Gateway Fonnte, repository `notification_logs`, dan route kirim nota WA (Depends on: `02`, `03`)

### Wave 3 (Parallel Integration & Web Utilities)

- [x] [09-api-wiring-and-members-outlet.md](./09-api-wiring-and-members-outlet.md) - Wiring seluruh route ke `app.ts`, repository interfaces (`drizzle` & `memory`), dan `outlet_id` pada `members` & `/me` (Depends on: `05`, `06`, `07`, `08`)
- [x] [10-web-api-services-and-hooks.md](./10-web-api-services-and-hooks.md) - HTTP service clients dan TanStack Query hooks untuk semua domain laundry (Depends on: `02`)
- [x] [11-web-printing-qr-and-pdf-utils.md](./11-web-printing-qr-and-pdf-utils.md) - Utilitas cetak Web Bluetooth ESC/POS, fallback thermal 58/80mm, label produksi, generator/scanner QR, dan template PDF Invoice (Depends on: `02`)

### Wave 4 (After Wave 1 `04` & Wave 3 `10`, `11`)

- [x] [12-web-dashboard-and-master-pages.md](./12-web-dashboard-and-master-pages.md) - Dashboard KPI Owner, seluruh halaman `/master/*`, dan manajemen karyawan per outlet (Depends on: `04`, `10`)
- [x] [13-web-pos-cashier-flow.md](./13-web-pos-cashier-flow.md) - Halaman POS Kasir (`/pos`) lengkap dari pilih pelanggan hingga cetak/kirim nota (Depends on: `04`, `10`, `11`)
- [x] [14-web-orders-void-and-customers.md](./14-web-orders-void-and-customers.md) - Halaman daftar transaksi + tab approval void (`/orders`), direktori pelanggan (`/customers`), dan nota publik `/nota/$token` (Depends on: `04`, `10`, `11`)
- [x] [15-web-workshop-production-page.md](./15-web-workshop-production-page.md) - Halaman Produksi Workshop (`/produksi`) dengan scan QR, input nomor order, dan checklist tahapan + rak (Depends on: `04`, `10`, `11`)
- [x] [16-web-courier-delivery-page.md](./16-web-courier-delivery-page.md) - Halaman Kurir (`/kurir`) untuk jemput/antar, foto bukti, dan pelunasan COD (Depends on: `04`, `10`)

### Wave 5 (After Wave 3 `09` & Wave 4 `12`–`16`)

- [x] [17-qa-live-staging-e2e-and-cwv.md](./17-qa-live-staging-e2e-and-cwv.md) - Quality gate penuh, E2E UI di live staging lintas viewport, audit CWV/Lighthouse, dan pembersihan data uji (Depends on: `09`, `12`, `13`, `14`, `15`, `16`)
