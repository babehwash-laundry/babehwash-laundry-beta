# Task 03: Database Schema, SQL Migration, RLS, Seed & Staging Apply

- **Wave**: 1
- **Depends On**: None
- **Status**: Done

## Objective

Menambahkan skema Drizzle dan migrasi SQL `0001_laundry_mvp.sql` lengkap dengan PostgreSQL RLS untuk seluruh tabel domain laundry, mendaftarkannya ke Drizzle journal, memperbarui seed/env, serta menerapkan migrasi ke database Supabase Staging.

## Context & Constraints

- **Wajib** mendaftarkan setiap migrasi baru ke `apps/api/drizzle/meta/_journal.json`.
- **Wajib** mengaktifkan RLS pada semua tabel baru menggunakan `public.is_org_member(organization_id)` dan `public.has_org_role(...)` tanpa pernah memakai `service_role`.
- Untuk akses nota publik (`/nota/$token`), gunakan mekanisme token unik terenkapsulasi (fungsi PostgreSQL `SECURITY DEFINER` terbatas `get_public_receipt(p_token text)` atau endpoint tervalidasi token yang hanya mengembalikan data nota non-sensitif).
- Perluas `public.app_role` ENUM dengan `'cashier'`, `'workshop'`, `'courier'` secara idempoten dan tambahkan kolom `outlet_id uuid REFERENCES public.outlets(id) ON DELETE SET NULL` pada `public.memberships`.
- Tambahkan variabel `FONNTE_TOKEN` (opsional di env schema agar test unit non-WA tetap jalan, wajib saat kirim WA) ke `apps/api/src/env.ts` dan `apps/api/.env.example`.
- Catatan Staging: DB `supabase-babehwash-laundry-beta-stg` saat ini masih kosong (`0` tabel), jadi apply `0000_baseline.sql` lalu `0001_laundry_mvp.sql` via MCP `supabase-babehwash-laundry-beta-stg`.

## Owned Files

Only create or modify files listed here to keep parallel execution conflict-free:

- `apps/api/src/db/schema.ts`
- `apps/api/drizzle/0001_extend_app_role.sql` (enum commit required before policies)
- `apps/api/drizzle/0002_laundry_mvp.sql`
- `apps/api/drizzle/meta/_journal.json`
- `apps/api/src/db/seed.ts`
- `apps/api/src/env.ts`
- `apps/api/.env.example`

## Implementation Steps

1. Perbarui `apps/api/src/db/schema.ts` dengan definisi Drizzle untuk tabel: `outlets`, `services`, `perfumes`, `item_catalog`, `inventory_items`, `service_inventory_usages`, `inventory_movements`, `payment_methods`, `vouchers`, `customers`, `orders`, `order_lines`, `order_items`, `order_payments`, `production_stage_logs`, `delivery_tasks`, dan `notification_logs`, plus relasi `db.query.*` dan perluasan `memberships.outletId`.
2. Tulis `apps/api/drizzle/0001_laundry_mvp.sql` secara idempoten (`CREATE TABLE IF NOT EXISTS`, `CREATE INDEX IF NOT EXISTS`, constraint unik `(order_id, inventory_item_id, movement_type)` pada `inventory_movements` untuk idempotensi, trigger `set_updated_at`, dan kebijakan RLS per tabel).
3. Daftarkan entry `0001_laundry_mvp` ke `apps/api/drizzle/meta/_journal.json`.
4. Perbarui `apps/api/src/db/seed.ts` dengan data contoh realistis Babehwash Laundry (1 outlet, layanan kiloan & satuan, parfum, item katalog, bahan inventori + resep pemakaian, metode bayar Cash/Transfer/QRIS, dan voucher).
5. Tambahkan `FONNTE_TOKEN` ke `apps/api/src/env.ts` dan `apps/api/.env.example` dengan komentar penggunaan per environment.
6. Terapkan `0000_baseline.sql` dan `0001_laundry_mvp.sql` ke Supabase Staging melalui MCP `supabase-babehwash-laundry-beta-stg` (`apply_migration` / `execute_sql`) dan verifikasi tabel + RLS aktif via `list_tables`.

## Acceptance Criteria

- [ ] `apps/api/drizzle/0001_laundry_mvp.sql` terdaftar di `apps/api/drizzle/meta/_journal.json`.
- [ ] Seluruh tabel baru memiliki RLS aktif dan kebijakan akses berbasis organisasi/role.
- [ ] Database Supabase Staging memiliki seluruh tabel dari `0000_baseline.sql` dan `0001_laundry_mvp.sql`.
- [ ] `bun run typecheck` pada `apps/api` lulus tanpa error skema.

## Verification

```bash
bun run typecheck
```
