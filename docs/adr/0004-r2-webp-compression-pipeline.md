# 0004: Pipeline Upload R2 dengan Kompresi Lossy WebP

- **Status**: Accepted
- **Date**: 2026-12-02

## Context

Aplikasi menerima upload gambar (seperti avatar dan lampiran) yang akan disimpan di Cloudflare R2. Gambar mentah dari perangkat pengguna sering berukuran besar (beberapa megabyte) sehingga membebani bandwidth upload, kuota penyimpanan R2, dan waktu muat halaman jika disimpan tanpa normalisasi. Selain itu, Cloudflare Workers tidak dapat menjalankan library native Node seperti `sharp`.

## Decision

1. **Normalisasi ke Lossy WebP + Batas Dimensi**: Gambar input (`image/jpeg`, `image/png`, `image/webp`) dikompresi menjadi format WebP dengan kualitas `80` dan dimensi maksimum `1920px` sebelum disimpan ke R2. Kompresi dapat dilakukan lebih awal di client sebelum upload dan **wajib** divalidasi serta diproses ulang di server menggunakan `@cf-wasm/photon` (`apps/api/src/storage/webp.ts`) yang kompatibel dengan WASM di Cloudflare Workers.
2. **Validasi Magic Bytes**: Server mendeteksi tipe file aktual dari magic bytes (`JPEG`, `PNG`, `WEBP`, `PDF`) alih-alih mempercayai header `Content-Type` atau ekstensi nama file.
3. **Isolasi Key R2 per Organisasi**: Objek disimpan di R2 melalui abstraksi `AttachmentStorage` (`apps/api/src/storage/r2.ts`) dengan key terstruktur (`{organizationId}/{transactionId}/{uuid}.{webp|pdf}` atau prefix khusus avatar) dan validasi segmen key untuk mencegah path traversal.

## Alternatives Considered

- **Menyimpan Gambar Asli Tanpa Kompresi**: Memboroskan penyimpanan dan bandwidth serta memperlambat rendering di client.
- **Menggunakan `sharp` di Server**: Membutuhkan binary native Node.js yang tidak berjalan di runtime Cloudflare Workers.
- **Mengandalkan Kompresi Client-Side Saja**: Mudah dilewati oleh request API langsung dan tidak menjamin payload yang masuk ke R2 aman atau terstandarisasi.

## Consequences

### Positif

- Ukuran file gambar berkurang signifikan dengan kualitas visual yang tetap baik untuk kebutuhan web.
- Server menjamin seluruh gambar di R2 berada dalam format dan ukuran aman meskipun client tidak melakukan pra-kompresi.
- Abstraksi `AttachmentStorage` menyediakan implementasi in-memory untuk pengujian lokal tanpa bucket R2 nyata.

### Negatif / Trade-off

- Pemrosesan WASM `@cf-wasm/photon` memakan CPU time worker saat menerima gambar besar; ukuran upload mentah tetap dibatasi (`ATTACHMENT_MAX_BYTES`) untuk mencegah timeout/OOM isolate.
- Konversi lossy WebP tidak mempertahankan data pixel lossless untuk aset yang membutuhkan presisi bit-exact (untuk dokumen non-gambar tetap menggunakan `application/pdf`).
