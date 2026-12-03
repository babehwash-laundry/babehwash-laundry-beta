# Task 12: Web Owner Dashboard, Core Data (`/master/*`) & Staff Management

- **Wave**: 4
- **Depends On**: Task 04, Task 10
- **Status**: Done

## Objective

Membangun halaman Dashboard KPI Owner (`/`), seluruh halaman manajemen Core Data (`/master/*`), serta perluasan manajemen karyawan per outlet (`/settings/users`).

## Context & Constraints

- Untuk role `cashier`, `workshop`, dan `courier`, route `/` langsung mengarahkan ke ruang kerja utamanya (`/pos`, `/produksi`, `/kurir`), sedangkan `owner`/`admin` melihat dashboard KPI (omzet hari ini, order aktif, menunggu approval void, stok bahan menipis).
- Seluruh halaman `/master/*` mencakup:
  - `/master/outlets`: profil outlet, upload logo WebP, syarat & ketentuan, pajak/biaya layanan.
  - `/master/services`: layanan/produk, harga, satuan, durasi, checklist tahapan produksi (`workflowSteps`), serta resep pemakaian bahan (`service_inventory_usages`).
  - `/master/perfumes`: daftar parfum & biaya tambahan.
  - `/master/items`: katalog jenis item pakaian.
  - `/master/inventory`: stok bahan per outlet, restock/adjust manual, peringatan stok minimum, dan riwayat `inventory_movements`.
  - `/master/payment-methods` & `/master/vouchers`: metode bayar (`cash`, `transfer`, `qris`) dan kupon/voucher.
- Perbarui `/settings/users` agar Owner/Admin bisa mengundang/menetapkan role (`cashier`, `workshop`, `courier`, `admin`, `viewer`) beserta `outletId`.
- Gunakan `ResponsiveDataList` / server-side pagination, Zero CLS skeletons, dan aturan `tactile-design` + `antislop`.

## Owned Files

Only create or modify files listed here to keep parallel execution conflict-free:

- `apps/web/src/routes/_app/index.tsx`
- `apps/web/src/routes/_app/master.outlets.tsx`
- `apps/web/src/routes/_app/master.services.tsx`
- `apps/web/src/routes/_app/master.perfumes.tsx`
- `apps/web/src/routes/_app/master.items.tsx`
- `apps/web/src/routes/_app/master.inventory.tsx`
- `apps/web/src/routes/_app/master.payment-methods.tsx`
- `apps/web/src/routes/_app/master.vouchers.tsx`
- `apps/web/src/routes/_app/settings.users.tsx`
- `apps/web/src/components/master/`

## Implementation Steps

1. Perbarui `apps/web/src/routes/_app/index.tsx` dengan redirect berbasis role untuk staf operasional dan dashboard ringkasan KPI + peringatan stok/void untuk Owner/Admin.
2. Buat komponen form/tabel modular di `apps/web/src/components/master/` dan route `/master/*` dengan sticky portal dialog untuk create/edit serta server-side pagination.
3. Pada `/master/services`, sertakan pemilih tahapan produksi (`workflow_steps`) dan editor resep bahan baku (`service_inventory_usages`).
4. Perbarui `settings.users.tsx` untuk assignment role operasional dan outlet.

## Acceptance Criteria

- [x] Seluruh menu Core Data pada diagram (Outlet, S&K, Layanan, Parfum, Item, Inventori, Metode Bayar, Karyawan) tersedia dan fungsional.
- [x] Role operasional otomatis diarahkan ke halaman kerjanya saat membuka `/`.
- [x] `lint`, `lint:tw`, dan `typecheck` lulus.

## Verification

```bash
bun run lint && bun run lint:tw && bun run typecheck
```
