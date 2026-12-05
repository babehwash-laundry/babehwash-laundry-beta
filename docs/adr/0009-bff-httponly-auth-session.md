# 0009: BFF HttpOnly Auth Session (TanStack + RFC 10017)

- **Status**: Superseded by [0010](./0010-api-worker-auth-bff.md)
- **Date**: 2026-12-04
- **Supersedes**: [0002](./0002-ssr-httponly-cookie-bridge.md)

## Context

ADR 0002 mendefinisikan _cookie bridge_ di mana browser tetap login lewat Supabase client (`@supabase/supabase-js`), menyimpan token di `localStorage`/memory, lalu menyalin access token ke cookie `HttpOnly` lewat `POST/DELETE /api/session` agar SSR TanStack Start bisa prefetch. Model itu masih mengekspos access dan refresh token ke JavaScript browser, membutuhkan `VITE_SUPABASE_URL` / `VITE_SUPABASE_PUBLISHABLE_KEY` di bundle client, dan membuat refresh tetap hidup di browser.

Dokumentasi resmi Supabase untuk SSR (`@supabase/ssr`) menyatakan cookie `HttpOnly` “tidak diperlukan” / terbatas untuk SPA kaya karena browser perlu membaca refresh token, dan library default menulis cookie session yang dapat dibaca JS. Babehwash memilih arah berlawanan: **true BFF** sesuai kerangka [RFC 10017 (OAuth for Browser-Based Apps)](https://datatracker.ietf.org/doc/html/draft-ietf-oauth-browser-based-apps) dan primitif autentikasi TanStack Start — token **tidak pernah** masuk ke JS browser; refresh hanya di server web worker.

Batasan tetap dari [ADR 0001](./0001-auth-es256-jwks-and-rls.md): tanpa `service_role` di runtime; API worker hanya verifier JWKS. RBAC laundry ([ADR 0006](./0006-operational-rbac-and-multi-outlet-rls.md)) tidak berubah.

## Decision

1. **Lokasi BFF di `apps/web`**: Auth BFF hidup di TanStack Start server routes pada web worker (same-origin dengan SPA). API worker **bukan** OAuth/login client; cookie session harus same-origin dengan frontend.
2. **Namespace `/api/auth/*`**: Login, signup, logout, refresh, session metadata, password recovery/update, OAuth start, dan callback PKCE diganti dari sinkronisasi client → cookie menjadi grant Auth REST di server. Respons session ke browser hanya metadata non-secret (`authenticated`, `email`, `expiresAt`, `organizationId`) — **tanpa** access/refresh token.
3. **Cookie HttpOnly server-held**: Access dan refresh disimpan lewat `setCookie` / `getCookie` / `deleteCookie` dari `@tanstack/react-start/server`. Atribut: `HttpOnly`, `Secure` (HTTPS), `SameSite=Lax`, `Path=/`, tanpa `Domain`; prefer prefix `__Host-` di staging/prod HTTPS. Nama cookie Babehwash: `__Host-babehwash_access` / `babehwash_access`, refresh, PKCE; org `babehwash_laundry_beta_org`; legacy clear `babehwash_laundry_beta_session`.
4. **Same-origin proxy Bearer inject**: Browser memanggil resource API hanya lewat same-origin `/api/...` dengan `credentials: 'same-origin'`. Proxy (`/api/$`) membaca access cookie, refresh proaktif/serialize bila near-expiry atau 401, inject `Authorization: Bearer <access>` ke upstream API (service binding `https://babehwash-laundry-beta-api.internal`), strip `Cookie` upstream, dan set `Cache-Control: private, no-store` pada respons yang menyentuh session.
5. **Publishable key server-only di web worker**: `SUPABASE_URL` + `SUPABASE_PUBLISHABLE_KEY` (`sb_publishable_...`) hanya di env/server secrets web worker. Frontend **NEVER** bundle atau baca `VITE_SUPABASE_*` dan **NEVER** mengimpor `@supabase/supabase-js` di client path. BFF memanggil Auth REST dengan header `apikey` publishable — bukan `service_role`.
6. **Rate-limit UX**: BFF mengembalikan envelope `{ error: { code: 'rate_limited', message } }` + `Retry-After` (pesan Indonesia). Client mengklasifikasikan 429 / kode Auth email rate-limit sebagai kind `rateLimit` dengan copy _"Terlalu banyak percobaan. Coba lagi nanti."_

## Alternatives Considered

- **Mempertahankan ADR 0002 (client sync token → cookie bridge)**: Ditolak karena access/refresh tetap di JS.
- **Mengikuti default `@supabase/ssr`**: Ditolak karena cookie terbaca JS.
- **Menempatkan BFF login di `apps/api`**: Ditolak karena cookie harus same-origin dengan SPA.
- **Memakai `service_role` di BFF**: Ditolak — melanggar ADR 0001.

## Consequences

### Positif

- Access dan refresh token tidak pernah tersedia ke script browser.
- Bundle client bebas `VITE_SUPABASE_*` dan bebas `@supabase/supabase-js`.
- SSR dan client memakai kontrak cookie yang sama; proxy memastikan API tetap menerima Bearer yang diverifikasi JWKS.

### Negatif / Trade-off

- Kompleksitas BFF di web worker (Auth REST, CSRF, rate-limit, refresh serialize).
- CI/CD dan wrangler harus menyuntikkan `SUPABASE_URL` + `SUPABASE_PUBLISHABLE_KEY` ke **web** worker.
- Redirect URL Supabase Dashboard harus mengarah ke `/api/auth/callback`.
