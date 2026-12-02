# Task 05: API Core Data & Inventory Modules

- **Wave**: 2
- **Depends On**: Task 02, Task 03
- **Status**: Todo

## Objective

Mengimplementasikan repository modular Drizzle dan route REST API untuk seluruh Core Data (`outlets`, `services`, `perfumes`, `item_catalog`, `payment_methods`, `vouchers`) serta manajemen stok bahan (`inventory_items`, `service_inventory_usages`, `inventory_movements`).

## Context & Constraints

- Gunakan pola repository modular Drizzle (`db.query.*` dan `withDbContext` / RLS) seperti pada `apps/api/src/repositories/members/`.
- Semua endpoint daftar memakai server-side pagination (`page`, `pageSize`, `search`).
- Upload logo outlet wajib melalui pipeline kompresi lossy WebP ke Cloudflare R2 (`apps/api/src/storage/`).
- Endpoint mutasi Core Data hanya boleh diakses oleh role `owner` dan `admin`, sedangkan role operasional (`cashier`, `workshop`, `courier`) memiliki akses baca (`GET`) sesuai scope outlet.
- Catat setiap mutasi penting ke `audit_logs`.

## Owned Files

Only create or modify files listed here to keep parallel execution conflict-free:

- `apps/api/src/repositories/outlets/`
- `apps/api/src/repositories/master/`
- `apps/api/src/repositories/inventory/`
- `apps/api/src/routes/outlets.ts`
- `apps/api/src/routes/master.ts`
- `apps/api/src/routes/inventory.ts`
- `apps/api/src/routes/core-data.test.ts`

## Implementation Steps

1. Buat repository `outlets/` untuk CRUD profil outlet (logo R2 key, alamat, telp, WA, sosmed, syarat & ketentuan, pajak, biaya layanan).
2. Buat repository `master/` untuk CRUD `services` (termasuk `workflowSteps`), `perfumes`, `item_catalog`, `payment_methods`, dan `vouchers`.
3. Buat repository `inventory/` untuk CRUD `inventory_items`, pengaturan resep `service_inventory_usages`, penyesuaian stok manual (`restock` / `manual_adjust`), dan daftar ledger `inventory_movements`.
4. Implementasikan route Hono pada `routes/outlets.ts` (termasuk endpoint upload logo WebP), `routes/master.ts`, dan `routes/inventory.ts` dengan validasi kontrak `zod/v4-mini` dari `packages/shared`.
5. Tulis unit/integration test di `routes/core-data.test.ts` untuk memverifikasi RBAC, paginasi, dan kalkulasi penyesuaian stok.

## Acceptance Criteria

- [ ] Seluruh CRUD Core Data & Inventori tervalidasi Zod dan menegakkan RBAC (`owner`/`admin` tulis, staf baca).
- [ ] Upload logo outlet tersimpan ke R2 dalam format WebP.
- [ ] `routes/core-data.test.ts` lulus tanpa error.

## Verification

```bash
bun run typecheck && bun run test apps/api/src/routes/core-data.test.ts
```
