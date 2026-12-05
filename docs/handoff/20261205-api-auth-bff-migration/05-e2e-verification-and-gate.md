# Task 05: End-to-End Verification & Quality Gate

- **Wave**: 3
- **Depends On**: Task 02, Task 03, Task 04
- **Status**: Todo

## Objective

Memverifikasi seluruh quality gate, test suite, build Worker, dan dry-run deploy pada `babehwash-laundry-beta` setelah seluruh migrasi Auth BFF dan perbaikan audit selesai.

## Context & Constraints

- Tidak ada file produksi baru yang diubah kecuali perbaikan regresi bila ditemukan saat verifikasi.
- Pastikan bundle client `apps/web` bebas `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, dan `@supabase/supabase-js`.

## Owned Files

Only create or modify files listed here to keep parallel execution conflict-free:

- `docs/handoff/20261205-api-auth-bff-migration/00-overview.md`

## Implementation Steps

1. Jalankan seluruh suite verifikasi: `lint`, `lint:tw`, `lint:docs`, `format:check`, `typecheck`, `test`, dan `build`.
2. Verifikasi bundle Wrangler `--dry-run` untuk `apps/api` dan `apps/web`.
3. Tandai seluruh checklist task pada `00-overview.md` selesai.

## Acceptance Criteria

- [ ] Semua command verifikasi lulus tanpa error atau warning.
- [ ] Bundle client `apps/web` bebas `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, dan `@supabase/supabase-js`.

## Verification

```bash
bun run lint && bun run lint:tw && bun run lint:docs && bun run format:check && bun run typecheck && bun run test && bun run build
```
