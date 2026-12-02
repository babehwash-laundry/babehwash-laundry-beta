# 0001: Verifikasi JWT ES256 JWKS dan PostgreSQL RLS tanpa `service_role`

- **Status**: Accepted
- **Date**: 2026-12-02

## Context

API berjalan di Cloudflare Workers sebagai lapisan terpisah dari Supabase Auth dan PostgreSQL. Jika API memverifikasi token menggunakan symmetric secret (`HS256`) atau mengakses database memakai `service_role` key, kebocoran satu secret pada worker akan membuka akses penuh ke seluruh tenant dan menembus Row Level Security (RLS).

## Decision

1. **Verifikasi JWT Asimetris (ES256 + JWKS)**: API memverifikasi bearer token secara lokal di edge menggunakan public key dari endpoint JWKS Supabase (`/auth/v1/.well-known/jwks.json`) dengan cache ber-TTL di memori worker (`apps/api/src/auth/jwt.ts` dan `apps/api/src/middleware/auth.ts`).
2. **Lookup Principal Terisolasi**: Setelah tanda tangan ES256, `iss`, `aud`, dan `exp` tervalidasi, API memetakan `sub` ke profil `MeResponseDTO` dari tabel `users` dan `memberships` melalui database.
3. **Tanpa `service_role` Key di Runtime API**: Worker tidak menyimpan maupun menggunakan `SUPABASE_SERVICE_ROLE_KEY`. Seluruh tabel inti (`organizations`, `users`, `memberships`, `audit_logs`) mengaktifkan RLS (`apps/api/drizzle/0000_baseline.sql`) sebagai lapisan pertahanan mendalam di level database.

## Alternatives Considered

- **HS256 Shared JWT Secret**: Membutuhkan distribusi secret simetris ke worker dan lebih rentan bila secret bocor serta lebih merepotkan saat rotasi key.
- **Menggunakan `service_role` Key di API**: Mematikan proteksi RLS di database sehingga bug otorisasi di kode aplikasi langsung berdampak lintas tenant.
- **Remote `/auth/v1/user` Check di Setiap Request**: Menambah latensi round-trip ke Supabase Auth pada setiap panggilan API.

## Consequences

### Positif

- Verifikasi token berjalan cepat di edge tanpa menyimpan secret penandatangan JWT.
- Rotasi key di Supabase Auth otomatis ditangani melalui refresh JWKS.
- Tidak adanya `service_role` key membatasi blast radius jika terjadi kompromi pada layer aplikasi.

### Negatif / Trade-off

- Membutuhkan endpoint JWKS yang dapat dijangkau saat cache dingin atau rotasi key.
- Pencabutan sesi sebelum `exp` berakhir tetap bergantung pada masa berlaku access token yang pendek atau validasi keanggotaan di database.
