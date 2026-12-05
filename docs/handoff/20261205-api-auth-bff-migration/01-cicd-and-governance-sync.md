# Task 01: CI/CD, Docs Linter & Governance Sync

- **Wave**: 1
- **Depends On**: None
- **Status**: Todo

## Objective

Menutup seluruh temuan audit CI/CD, governance GitHub, dan kebersihan repo di `babehwash-laundry-beta` agar sejajar dengan `fullstack-mvp/template`.

## Context & Constraints

- `staging` adalah integration branch; PR ke `main` hanya boleh berasal dari `staging` atau `release-please--*`.
- `lint:docs` wajib tersedia di `package.json` dan CI agar seluruh ADR dan dokumen handoff tervalidasi otomatis.

## Owned Files

Only create or modify files listed here to keep parallel execution conflict-free:

- `.github/workflows/ci.yml`
- `.github/workflows/close-staging-issues.yml`
- `.github/workflows/sync-main-to-staging.yml`
- `scripts/lint-docs.mjs`
- `package.json`
- `.gitignore`
- `docs/SIMULATE_ISSUE_CLOSE.md`

## Implementation Steps

1. Tambahkan `.github/workflows/close-staging-issues.yml` dan `.github/workflows/sync-main-to-staging.yml` sesuai standar `fullstack-mvp/template/.github/workflows/`.
2. Perbarui `.github/workflows/ci.yml` untuk menambahkan `permissions: { contents: read, pull-requests: read }`, job `branch-policy`, serta step `bun run lint:tw` dan `bun run lint:docs`.
3. Tambahkan `scripts/lint-docs.mjs` dan script `"lint:docs": "node scripts/lint-docs.mjs"` di `package.json`.
4. Tambahkan `.gemini/` ke `.gitignore` dan hapus file sementara `docs/SIMULATE_ISSUE_CLOSE.md`.

## Acceptance Criteria

- [ ] `close-staging-issues.yml` dan `sync-main-to-staging.yml` tersedia di `.github/workflows/`.
- [ ] `ci.yml` memiliki `branch-policy`, `lint:tw`, dan `lint:docs`.
- [ ] `bun run lint:docs` berjalan sukses.

## Verification

```bash
bun run lint:docs && bun run format:check
```
