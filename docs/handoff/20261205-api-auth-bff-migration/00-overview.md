# Handoff Overview: API-Owned Auth BFF Migration & Audit Remediation

- **Date**: 2026-12-05
- **Goal**: Memindahkan seluruh Auth BFF (Supabase Auth REST, PKCE OAuth, cookie `HttpOnly`, refresh lock, dan CSRF) dari `apps/web` ke `apps/api` di `babehwash-laundry-beta`, sekaligus menutup seluruh pelanggaran audit repo terhadap starter `fullstack-mvp`.

## Architecture & Shared Contracts

- **Single Backend Auth & Data Boundary (`apps/api`)**: Seluruh `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `APP_LOCALE`, `OAUTH_GOOGLE_ENABLED`, serta logika Auth REST + database/RLS hanya hidup di `apps/api`. `apps/web` tidak memiliki `.dev.vars`, `src/server/auth/*`, maupun secret Supabase.
- **Same-Origin Proxy & Two-Way Cookie Forwarding (`apps/web`)**: Browser tetap hanya berkomunikasi ke origin `apps/web` melalui `/api/*` (`apps/web/src/routes/api.$.ts` -> `proxyToApi` via Cloudflare Service Binding). Untuk route `/api/auth/*` (dan SSR bootstrap), `apps/web` meneruskan header `Cookie` ke `apps/api` serta menyalin penuh semua header `Set-Cookie` (`headers.getSetCookie()`) dari `apps/api` ke browser dengan `Cache-Control: private, no-store`.
- **Zero-Trust Downstream Resource Routes**: Endpoint resource di `apps/api` tetap memverifikasi JWT `Bearer` via JWKS (`SUPABASE_URL`) dan mengeksekusi query di dalam transaksi RLS.
- **Shared Contracts**: Kontrak di `packages/shared/src/auth.ts` tetap menjadi sumber tunggal untuk `MeResponseDTOSchema`, `AuthSessionResponseDTOSchema`, dan tipe error `rate_limited`.

## ADR Impact Assessment

- Membuat `docs/adr/0010-api-worker-auth-bff.md` (men-supersede `0009-bff-httponly-auth-session.md`) pada Wave 2 (Task 02) dan memperbarui `docs/adr/README.md`.

## Official Docs Verified

- **IETF RFC 10017 (OAuth 2.0 for Browser-Based Applications — BFF Pattern)**: https://datatracker.ietf.org/doc/html/draft-ietf-oauth-browser-based-apps (verified `2026-12-05`)
- **Cloudflare Workers Service Bindings**: https://developers.cloudflare.com/workers/runtime-apis/bindings/service-bindings/ (verified `2026-12-05`)
- **Cloudflare Workers Pricing & Subrequests**: https://developers.cloudflare.com/workers/platform/pricing/ (verified `2026-12-05`)

## Parallel Execution Plan

### Wave 1 (Start Immediately)

- [ ] [01-cicd-and-governance-sync.md](./01-cicd-and-governance-sync.md) - Sinkronkan workflow CI/CD, `lint:docs`, `.gitignore`, dan hapus `docs/SIMULATE_ISSUE_CLOSE.md`

### Wave 2 (After Wave 1)

- [ ] [02-api-auth-bff-and-audit-fixes.md](./02-api-auth-bff-and-audit-fixes.md) - ADR `0010`, migrasi Auth BFF ke `apps/api`, `writeAuditLog`, `invalidatePrincipalCache`, hapus manual JOIN & barrel `index.ts` (Depends on: `01`)
- [ ] [03-web-thin-proxy-and-ui-fixes.md](./03-web-thin-proxy-and-ui-fixes.md) - Thin proxy `Cookie`/`Set-Cookie` + SSR, hapus barrel `index.ts`, rename `handle*`, teks UI `>= 14px`, route internal bahasa Inggris (Depends on: `01`)
- [ ] [04-infra-workflows-and-docs.md](./04-infra-workflows-and-docs.md) - Sinkronkan `.env.example`, docs, `setup-infra.mjs`, serta perbaiki urutan `wrangler deploy` sebelum `wrangler secret bulk` (Depends on: `01`)

### Wave 3 (After Wave 2)

- [ ] [05-e2e-verification-and-gate.md](./05-e2e-verification-and-gate.md) - Jalankan seluruh quality gate (`lint`, `lint:tw`, `lint:docs`, `format:check`, `typecheck`, `test`, `build`) dan dry-run Worker (Depends on: `02`, `03`, `04`)

## Cross-Task Conflict & Semantic Audit

- **File Ownership:** Seluruh `Owned Files` di Wave 1 (`01`) dan Wave 2 (`02`, `03`, `04`) terpisah total per direktori/file tanpa tumpang tindih dalam satu wave.
- **Semantic & Shared-Contract Impact:** Penghapusan `apps/web/.dev.vars.example` dan pemindahan `SUPABASE_PUBLISHABLE_KEY` ke `apps/api` disinkronkan di `setup-infra.mjs`, `deploy*.yml`, docs, dan test proxy.
- **Validator & Intermediate-CI Safety:** `scripts/lint-docs.mjs` dan workflow CI/CD dipasang di Wave 1 agar seluruh perubahan docs/ADR di Wave 2 langsung tervalidasi.
- **Downstream Coverage:** Task 05 mencakup seluruh modul baru di `apps/api`, `apps/web`, `packages/shared`, dan workflow CI/CD.
