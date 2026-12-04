# 0002: HttpOnly Cookie Session Bridge untuk SSR TanStack Start

- **Status**: Superseded by [0009](./0009-bff-httponly-auth-session.md)
- **Date**: 2026-12-02

## Context

Supabase Auth di browser secara default menyimpan sesi di `localStorage` atau cookie yang dapat dibaca JavaScript, sedangkan SSR TanStack Start di Cloudflare Workers membutuhkan token sesi saat merender halaman privat di server agar tidak terjadi flicker halaman login atau waterfall fetch di client. Selain itu, mengekspos token langsung ke script client meningkatkan risiko pencurian token via XSS.

## Decision

1. **Session Cookie Bridge (`/api/session`)**: Client menyinkronkan `accessToken` dan `organizationId` ke server route `apps/web/src/routes/api.session.ts` melalui helper `syncSessionCookie` / `clearSessionCookie` (`apps/web/src/lib/session-cookie.ts`).
2. **Atribut Cookie Ketat**: Server menyimpan token pada cookie `HttpOnly`, `SameSite=Lax`, `Path=/` (ditambah `Secure` pada HTTPS), dengan `Max-Age` dibatasi sesuai `exp` JWT (maksimal 86.400 detik).
3. **Proxy API Same-Origin (`/api/$`)**: Permintaan dari browser maupun SSR diteruskan melalui `apps/web/src/routes/api.$.ts` (menggunakan Cloudflare Service Binding `API` jika tersedia, atau origin API lokal) sehingga header otorisasi disuntikkan secara aman di sisi server tanpa membocorkan cookie ke lintas origin.

## Alternatives Considered

- **Client-Only Auth Rendering**: Menghilangkan kebutuhan cookie SSR, tetapi menyebabkan loading flash pada initial load dan menghambat preloading data di loader SSR.
- **Membaca Token dari `localStorage` Saja**: Tidak dapat diakses oleh server saat SSR di Cloudflare Workers.
- **Menyerahkan Token via Cookie Non-HttpOnly**: Mempermudah akses dari client, tetapi membuka token terhadap risiko pembacaan oleh script pihak ketiga/XSS.

## Consequences

### Positif

- SSR TanStack Start dapat melakukan autentikasi dan preloading data sebelum HTML dikirim ke browser.
- Access token tersimpan di `HttpOnly` cookie sehingga tidak dapat dibaca langsung oleh JavaScript di browser.
- Pemanggilan API dari frontend tetap same-origin melalui `/api/$` tanpa masalah CORS cookie lintas domain.

### Negatif / Trade-off

- Terdapat langkah sinkronisasi tambahan (`POST`/`DELETE /api/session`) setiap kali sesi login, refresh token, atau perpindahan organisasi terjadi.
- SSR worker harus memvalidasi ukuran/format payload cookie dan membersihkan cookie saat logout agar state client dan server tidak drift.
