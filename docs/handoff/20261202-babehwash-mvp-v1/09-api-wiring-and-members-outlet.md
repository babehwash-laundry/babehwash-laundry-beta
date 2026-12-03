# Task 09: API Wiring, Repository Registry & Outlet-Scoped Members

- **Wave**: 3
- **Depends On**: Task 05, Task 06, Task 07, Task 08
- **Status**: Done

## Objective

Menghubungkan seluruh repository dan route baru ke `apps/api/src/app.ts`, menyinkronkan interface repository (`types.ts`, `drizzle-repository.ts`, `memory-repository.ts`), serta memperluas `members` dan `/me` agar mendukung `outletId` dan 6 role.

## Context & Constraints

- Pastikan `memory-repository.ts` dan `drizzle-repository.ts` mengimplementasikan seluruh method baru sehingga test unit in-memory dan eksekusi Cloudflare Worker + Hyperdrive tetap konsisten.
- Perbarui `repositories/members/` serta `routes/core.ts` dan `routes/me.ts` agar karyawan (`cashier`, `workshop`, `courier`) dapat dikaitkan ke `outletId` tertentu dan `/me` mengembalikan role + `outletId` aktif.
- Pertahankan seluruh endpoint dan test baseline di `apps/api/src/app.test.ts` agar tetap lulus.

## Owned Files

Only create or modify files listed here to keep parallel execution conflict-free:

- `apps/api/src/app.ts`
- `apps/api/src/db/types.ts`
- `apps/api/src/db/drizzle-repository.ts`
- `apps/api/src/db/memory-repository.ts`
- `apps/api/src/repositories/members/`
- `apps/api/src/routes/core.ts`
- `apps/api/src/routes/me.ts`
- `apps/api/src/app.test.ts`

## Implementation Steps

1. Perbarui `apps/api/src/db/types.ts`, `drizzle-repository.ts`, dan `memory-repository.ts` untuk mengekspos semua method repository Wave 2.
2. Perbarui `repositories/members/` dan `routes/core.ts` + `routes/me.ts` untuk mendukung `outletId` dan 6 role operasional.
3. Daftarkan seluruh route baru (`outlets`, `master`, `inventory`, `customers`, `orders`, `production`, `deliveries`, `notifications`) ke `apps/api/src/app.ts` di bawah `/api/v1` (plus route publik `/api/v1/public/receipts/:token`).
4. Perbarui dan jalankan `apps/api/src/app.test.ts` bersama seluruh suite test `apps/api`.

## Acceptance Criteria

- [x] Seluruh route baru terdaftar di `apps/api/src/app.ts` dan dapat diakses dengan JWT + RBAC yang sesuai.
- [x] `/me` mengembalikan role dan `outletId` pengguna.
- [x] Seluruh test di `apps/api` lulus dan `typecheck` bersih.

## Verification

```bash
bun run typecheck && bun run test apps/api/
```
