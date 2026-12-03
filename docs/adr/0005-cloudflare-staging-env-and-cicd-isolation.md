# 0005: Isolasi Environment Staging Cloudflare Workers dan CI/CD

- **Status**: Accepted
- **Date**: 2026-12-03

## Context

Konfigurasi `wrangler.jsonc` pada `apps/api` dan `apps/web` sebelumnya hanya memiliki blok top-level. Akibatnya, workflow `deploy-staging.yml` dan `deploy.yml` menargetkan Worker, Hyperdrive, dan bucket R2 yang sama sehingga deployment staging berisiko menimpa environment production.

Selain itu, workflow staging sebelumnya langsung gagal ketika secret Cloudflare belum dikonfigurasi pada push awal, panduan token sebelumnya masih mengarahkan pengguna ke User API Token alih-alih Account API Token, dan nama secret koneksi migrasi belum seragam antara staging dan production.

## Decision

- **Pemisahan Environment Wrangler (`top-level` vs `env.staging`)**: Konfigurasi top-level `wrangler.jsonc` dikhususkan untuk **Production** (`babehwash-laundry-beta-api`, `babehwash-laundry-beta-web`, `babehwash-laundry-beta-uploads`), sedangkan blok `env.staging` dipakai untuk **Staging** (`babehwash-laundry-beta-api-staging`, `babehwash-laundry-beta-web-staging`, `babehwash-laundry-beta-uploads-staging`, dan Hyperdrive staging terpisah dengan placeholder `REPLACE_WITH_STAGING_HYPERDRIVE_ID`).
- **Standar Account API Token untuk CI/CD**: Pipeline GitHub Actions menggunakan **Account API Token** (`Manage Account -> Account API Tokens`) agar terisolasi per akun Cloudflare dan tidak bergantung pada akun pengguna pribadi.
- **Keamanan Workflow Staging (`deploy-staging.yml`)**: Workflow staging mengabaikan perubahan dokumentasi murni melalui `paths-ignore` dan melakukan fallback ke `wrangler deploy --env staging --dry-run` jika kredensial Cloudflare belum dikonfigurasi. Workflow tetap fail-fast apabila kredensial terisi parsial atau `ENABLE_DB_MIGRATE=true` tanpa `STAGING_MIGRATE_DATABASE_URL`.
- **Pemilihan Environment Build `@cloudflare/vite-plugin` (`CLOUDFLARE_ENV=staging`)**: Untuk `apps/web` yang menggunakan `@cloudflare/vite-plugin`, konfigurasi Wrangler di-flatten ke `dist/server/wrangler.json` pada saat `vite build` berdasarkan environment variable `CLOUDFLARE_ENV`. Oleh karena itu, `deploy-staging.yml` dan `preview.yml` wajib menyetel `CLOUDFLARE_ENV: staging` pada step build dan step deploy/upload agar `babehwash-laundry-beta-web-staging` terhubung ke `babehwash-laundry-beta-api-staging` dan bukan top-level production.
- **Penyeragaman Kontrak Secret Migrasi**: Kedua environment menggunakan penamaan yang konsisten, yaitu `STAGING_MIGRATE_DATABASE_URL` untuk staging dan `PROD_MIGRATE_DATABASE_URL` untuk production.

## Alternatives Considered

- **Membuat file `wrangler.staging.jsonc` terpisah**: Ditolak karena menambah duplikasi konfigurasi dasar Worker serta memperumit substitusi placeholder di `bin/cli.mjs` dan `setup-infra.mjs`.
- **Menggunakan User API Token (`My Profile -> API Tokens`) untuk CI/CD**: Ditolak karena token terikat pada izin akun pribadi dan berisiko memutus pipeline saat anggota tim berubah.

## Consequences

### Positif

- Deployment staging dan production terisolasi pada Worker, Hyperdrive, dan bucket R2 yang berbeda.
- Push awal ke branch `staging` sebelum secret CI/CD terisi tidak langsung menghasilkan status merah, melainkan memverifikasi bundle melalui `--dry-run`.
- Penggunaan Account API Token memudahkan rotasi kredensial tim tanpa ketergantungan pada akun individu.

### Negatif / Trade-off

- Resource bindings di Wrangler (`vars`, `hyperdrive`, `r2_buckets`, `services`) bersifat non-inheritable, sehingga seluruh binding wajib dideklarasikan ulang secara eksplisit di dalam blok `env.staging`.
