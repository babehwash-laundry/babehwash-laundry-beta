# Task 02: API Auth BFF Migration & Backend Audit Fixes

- **Wave**: 2
- **Depends On**: Task 01
- **Status**: Todo

## Objective

Memigrasikan Auth BFF ke `apps/api`, membuat ADR `0010-api-worker-auth-bff.md`, sekaligus memperbaiki seluruh pelanggaran audit backend (`writeAuditLog`, manual JOIN Drizzle, `invalidatePrincipalCache`, dan barrel `index.ts`).

## Context & Constraints

- Sesuai `backend-data-standards` dan `code-standard`: setiap mutasi wajib mencatat `writeAuditLog`, query relasi wajib memakai `db.query.*` dengan `with` (tanpa `.innerJoin()`/`.leftJoin()`), dan tanpa barrel `index.ts`.
- Endpoint resource tetap memverifikasi JWT via JWKS (`SUPABASE_URL`) dan mengeksekusi query di dalam transaksi RLS.

## Owned Files

Only create or modify files listed here to keep parallel execution conflict-free:

- `docs/adr/0010-api-worker-auth-bff.md`
- `docs/adr/0009-bff-httponly-auth-session.md`
- `docs/adr/README.md`
- `apps/api/src/env.ts`
- `apps/api/src/app.ts`
- `apps/api/src/app.test.ts`
- `apps/api/src/middleware/auth.ts`
- `apps/api/src/routes/auth.ts`
- `apps/api/src/routes/outlets.ts`
- `apps/api/src/auth/*`
- `apps/api/.env.example`
- `apps/api/src/repositories/customers/*`
- `apps/api/src/repositories/deliveries/*`
- `apps/api/src/repositories/notifications/*`
- `apps/api/src/repositories/orders/*`
- `apps/api/src/repositories/production/*`

## Implementation Steps

1. Buat `docs/adr/0010-api-worker-auth-bff.md` (men-supersede `0009`) dan perbarui `docs/adr/README.md`.
2. Migrasikan Auth BFF (`/auth/*`, cookies, refresh-lock, CSRF, PKCE, rate-limit) ke `apps/api/src/auth/` + `apps/api/src/routes/auth.ts` + `apps/api/src/env.ts` + `apps/api/src/app.ts` + `apps/api/src/middleware/auth.ts`.
3. Tambahkan `writeAuditLog` pada mutasi di `repositories/deliveries/`, `repositories/production/`, dan `repositories/notifications/`.
4. Ganti `.innerJoin(...)` di `repositories/deliveries/drizzle.ts` dan `.leftJoin(...)` di `repositories/production/drizzle.ts` menjadi relational query `db.query.*` dengan `with`.
5. Tambahkan `invalidatePrincipalCache` di `routes/outlets.ts` saat outlet diperbarui atau di-soft-delete.
6. Hapus barrel `index.ts` di `apps/api/src/repositories/{customers,deliveries,notifications,orders,production}/index.ts` dan ubah import ke file modul langsung.

## Acceptance Criteria

- [ ] Seluruh endpoint `/auth/*` berjalan di `apps/api`.
- [ ] Tidak ada `.innerJoin`/`.leftJoin` maupun barrel `index.ts` di `apps/api/src/repositories/`.
- [ ] Mutasi `deliveries`, `production`, dan `notifications` mencatat `writeAuditLog`.

## Verification

```bash
bun run typecheck && bun run test -- apps/api/
```
