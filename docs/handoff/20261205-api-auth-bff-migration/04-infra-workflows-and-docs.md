# Task 04: Infra, Deploy Workflows & Docs Sync

- **Wave**: 2
- **Depends On**: Task 01
- **Status**: Todo

## Objective

Menyelaraskan `.env.example`, dokumentasi setup, `setup-infra.mjs`, serta workflow deploy staging dan production dengan arsitektur Auth BFF di `apps/api`.

## Context & Constraints

- Sekaligus memperbaiki temuan audit pada `deploy-staging.yml` dan `deploy.yml`: jalankan `wrangler deploy` sebelum `wrangler secret bulk` dan hapus fallback `vars.PREVIEW_VITE_SUPABASE_URL`.

## Owned Files

Only create or modify files listed here to keep parallel execution conflict-free:

- `.env.example`
- `README.md`
- `docs/ENVIRONMENT_SETUP.md`
- `docs/TROUBLESHOOTING.md`
- `apps/api/wrangler.jsonc`
- `apps/web/wrangler.jsonc`
- `.github/workflows/deploy-staging.yml`
- `.github/workflows/deploy.yml`
- `scripts/setup-infra.mjs`

## Implementation Steps

1. Perbarui `.env.example`, `README.md`, `docs/ENVIRONMENT_SETUP.md`, dan `docs/TROUBLESHOOTING.md` agar `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `APP_LOCALE`, dan `OAUTH_GOOGLE_ENABLED` hanya didokumentasikan untuk `apps/api`.
2. Perbarui `.github/workflows/deploy-staging.yml` dan `.github/workflows/deploy.yml` agar `wrangler deploy` dijalankan lebih dulu, lalu menyinkronkan `SUPABASE_URL` dan `SUPABASE_PUBLISHABLE_KEY` hanya ke Worker `apps/api` via `wrangler secret bulk`, serta hapus `vars.PREVIEW_VITE_SUPABASE_URL`.
3. Perbarui `scripts/setup-infra.mjs` agar tidak menulis `apps/web/.dev.vars` dan tidak menyuntikkan secret Supabase ke `apps/web`.

## Acceptance Criteria

- [ ] Tidak ada referensi `apps/web/.dev.vars` atau `SUPABASE_PUBLISHABLE_KEY` pada `apps/web` di docs, scripts, maupun deploy workflows.
- [ ] `bun run lint:docs` dan `bun run format:check` lulus.

## Verification

```bash
bun run lint:docs && bun run format:check
```
