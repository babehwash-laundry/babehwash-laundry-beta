# 0010: Auth BFF Dimiliki `apps/api` dengan Two-Way Cookie Forwarding via Service Binding

- **Status**: Accepted
- **Date**: 2026-12-05
- **Supersedes**: [0009](./0009-bff-httponly-auth-session.md)

## Context

[ADR 0009](./0009-bff-httponly-auth-session.md) menempatkan Backend-for-Frontend (BFF) autentikasi di `apps/web` agar cookie `HttpOnly` bersifat same-origin dengan browser. Pemisahan itu memaksa dua Worker menyimpan konfigurasi autentikasi yang terpisah: `apps/web` menyimpan `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `APP_LOCALE`, `OAUTH_GOOGLE_ENABLED`, serta seluruh klien Auth REST, refresh lock, dan pemeriksaan CSRF, sementara `apps/api` tetap membutuhkan `SUPABASE_URL` dan `APP_LOCALE` untuk verifikasi JWKS dan respons API.

Duplikasi batas konfigurasi tersebut menyulitkan setup environment (`apps/web/.dev.vars`, workflow deploy dua worker), memisahkan logika Auth BFF dari batas data/RLS di `apps/api`, dan membuat `apps/web` membawa modul server autentikasi yang semestinya terpusat di backend API.

Dengan [Cloudflare Workers Service Bindings](https://developers.cloudflare.com/workers/runtime-apis/bindings/service-bindings/), `apps/web` tetap menjadi origin tunggal bagi browser sekaligus meneruskan header `Cookie` dan `Set-Cookie` dua arah secara aman ke `apps/api` tanpa mengekspos domain API terpisah ataupun menyimpan kredensial Supabase di web worker.

Batasan dari [ADR 0001](./0001-auth-es256-jwks-and-rls.md) dan [ADR 0006](./0006-operational-rbac-and-multi-outlet-rls.md) tetap berlaku: tanpa `service_role` di runtime, endpoint resource memverifikasi JWT ES256 via JWKS dan mengeksekusi query di dalam transaksi PostgreSQL RLS dengan RBAC enam peran dan isolasi multi-outlet.

## Decision

1. **Batas Auth & Data Tunggal di `apps/api`**: Seluruh modul Auth BFF (`auth-rest`, cookie `HttpOnly`, PKCE, pemeriksaan origin CSRF, rate limit, `workerd`-safe serialized refresh lock, dan endpoint `/auth/*`) dipindahkan ke `apps/api`. Variabel `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `APP_LOCALE`, dan `OAUTH_GOOGLE_ENABLED` hanya disimpan di `apps/api` (`apps/api/.dev.vars` dan Wrangler secrets). `apps/web` tidak memiliki `.dev.vars`, `src/server/auth/*`, maupun rahasia Supabase.
2. **Same-Origin Proxy & Two-Way Cookie Forwarding di `apps/web`**: Browser tetap hanya berkomunikasi ke origin `apps/web` melalui `/api/*` (`apps/web/src/routes/api.$.ts` dan `proxyToApi`) dengan `credentials: 'same-origin'`. Proxy di `apps/web` meneruskan header `Cookie` dari incoming request (termasuk pada `getSsrBootstrap` untuk `/me`) ke `apps/api` melalui Service Binding `API` (atau `API_ORIGIN` saat dev lokal), lalu menyalin seluruh header `Set-Cookie` dari upstream menggunakan `upstream.headers.getSetCookie()` ke `Response` baru untuk browser. Setiap respons `/api/auth/*` atau respons yang membawa `Set-Cookie` wajib menyertakan `Cache-Control: private, no-store` dan `Pragma: no-store`.
3. **Kontrak Route `/auth/*` & `/api/auth/*` Terpadu**: `apps/api` melayani route BFF di bawah `/auth/*` (`/auth/login`, `/auth/signup`, `/auth/logout`, `/auth/refresh`, `/auth/session`, `/auth/forgot-password`, `/auth/reset-password`, `/auth/user`, `/auth/oauth/google/start`, `/auth/callback`), yang dipetakan 1:1 oleh strip prefix `/api` di `apps/web` dari `/api/auth/*`, sesuai pola [RFC 10017](https://datatracker.ietf.org/doc/html/draft-ietf-oauth-browser-based-apps). Respons session tetap non-secret (`authenticated`, `email`, `expiresAt`, `organizationId`).
4. **Cookie `HttpOnly` & Middleware Resource Zero-Trust di `apps/api`**: Cookie `babehwash_access`, `babehwash_refresh`, `babehwash_pkce` (dengan preferensi prefix `__Host-` pada HTTPS: `__Host-babehwash_access`, `__Host-babehwash_refresh`, `__Host-babehwash_oauth`, dan penghapusan `__Host-*` yang selalu menyertakan `Secure`), `babehwash_laundry_beta_org`, serta legacy clear `babehwash_laundry_beta_session` diterbitkan oleh `apps/api` memakai API Web/Hono standar. Endpoint resource (`/me`, `/organizations/*`, `/api/v1/organizations/*`) tetap memverifikasi JWT via JWKS dan menjalankan query di dalam transaksi RLS, dengan dukungan pembacaan token dari `Authorization: Bearer ...` maupun fallback cookie `HttpOnly` (termasuk auto-refresh terserialisasi yang aman terhadap isolate `workerd` dan melampirkan `Set-Cookie` baru bila token hampir kedaluwarsa).
5. **Perlindungan Origin pada Service Binding**: Karena panggilan Service Binding memakai URL internal worker, `apps/web` meneruskan `Origin`, `Referer`, `Sec-Fetch-Site`, dan `X-Forwarded-Host` / `X-Forwarded-Proto` asal request sehingga pemeriksaan CSRF same-origin serta pembuatan `redirectTo` OAuth/email di `apps/api` tetap merujuk ke origin publik `apps/web` yang terdaftar pada allowlist `WEB_ORIGIN`.

## Alternatives Considered

- **Mempertahankan Auth BFF di `apps/web` (ADR 0009)**: Ditolak karena menduplikasi `SUPABASE_URL` dan `SUPABASE_PUBLISHABLE_KEY` di web worker serta memisahkan implementasi sesi autentikasi dari boundary API.
- **Membuka Domain `apps/api` Langsung ke Browser via CORS Credentialed**: Ditolak karena memaksa cookie lintas-origin (`SameSite=None`), memecah origin browser dengan `/api/auth/*`, dan menghilangkan perlindungan `__Host-` cookie yang terikat ke domain `apps/web`.
- **Menjadikan `apps/web` Tetap Menyuntikkan `Bearer` dari Cookie**: Ditolak karena berarti logika refresh token, kunci publishable Supabase, dan siklus cookie masih harus tinggal di `apps/web`.

## Consequences

### Positif

- Satu batas keamanan backend (`apps/api`) untuk seluruh konfigurasi Supabase, Auth REST, cookie `HttpOnly`, verifikasi JWKS, dan PostgreSQL RLS.
- `apps/web` menyusut menjadi UI + SSR + thin proxy tanpa `.dev.vars`, tanpa rahasia Supabase, dan tanpa modul server autentikasi.
- Pemanggilan Service Binding antar-Worker berjalan internal tanpa hop jaringan publik tambahan maupun biaya egress lintas-internet, sesuai model [Cloudflare Workers Pricing](https://developers.cloudflare.com/workers/platform/pricing/) untuk Service Bindings.
- Cookie `__Host-*` tetap ber-origin pada domain `apps/web` karena browser hanya melihat respons same-origin dari `/api/*`.

### Negatif / Trade-off

- Proxy di `apps/web` (`proxyToApi` dan `ssr-data.ts`) wajib merekonstruksi `Response` dengan `Headers` mutable dan menyalin multi-nilai `Set-Cookie` melalui `headers.getSetCookie()`; penggunaan spread header biasa berisiko menggabungkan atau menghilangkan cookie refresh/PKCE.
- `apps/api` harus menangani pemeriksaan CSRF `Origin`/`Referer` dan menyusun `redirectTo` berbasis origin `apps/web` yang diteruskan oleh proxy, bukan host internal Service Binding.
- Pengujian end-to-end auth dan proxy harus memverifikasi penerusan `Cookie` dan multi-header `Set-Cookie` melintasi `apps/web` <-> `apps/api`.
