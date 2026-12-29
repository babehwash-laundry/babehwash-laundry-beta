# 0012: Prepared Statements Hyperdrive dan Batas Pool per Worker Request

- **Status**: Accepted
- **Date**: 2026-12-29

## Context

Keputusan pada [ADR 0003](./0003-hyperdrive-drizzle-modular-repos.md) menetapkan `prepare: false` secara global di `apps/api/src/db/client.ts` dan ukuran pool `max: 4` per instance `postgres-js`. Pada verifikasi staging langsung (Wave 3), halaman `/pos` memicu enam atau lebih request paralel untuk memuat katalog awal (`outlets`, `services`, `perfumes`, `vouchers`, `payment-methods`, dan `item-catalog`). Beberapa request tersebut mengalami HTTP 500 intermiten.

Dokumentasi resmi Cloudflare Hyperdrive menyatakan bahwa penggunaan `prepare: false` tidak disarankan saat terhubung melalui transaction pooling Hyperdrive. Selain itu, setiap request Cloudflare Worker membuat client `postgres-js` baru (`owned = true`), sehingga `max: 4` per request mempercepat perebutan koneksi saat beberapa request berjalan bersamaan.

## Decision

ADR ini memperbarui poin 1 dari [ADR 0003](./0003-hyperdrive-drizzle-modular-repos.md) tanpa mengubah kontrak `AppRepository` maupun pola in-memory repository:

1. **Opsi `prepare?: boolean` pada `createDatabase`**: `apps/api/src/db/client.ts` menerima `prepare?: boolean` dengan nilai default `false` untuk koneksi langsung, lingkungan development lokal, atau pooler eksternal yang tidak mendukung prepared statements.
2. **Aktifkan `prepare: true` untuk Hyperdrive**: Di `apps/api/src/app.ts`, middleware database mendeteksi `const usesHyperdrive = Boolean(c.env?.HYPERDRIVE?.connectionString)` dan meneruskan `prepare: usesHyperdrive`.
3. **Batasi pool per Worker request ke `max: 1` dan `origin_connection_limit: 10`**: Pada runtime Cloudflare Workers (`navigator.userAgent === 'Cloudflare-Workers'`), `createDatabase` dipanggil dengan `max: 1` (sedangkan runtime non-Worker tetap `max: 4`). Batas `origin_connection_limit` pada config Hyperdrive staging (`53e10b852efa4893a587a7a8c5dc05fa`) diturunkan dari `20` menjadi `10` agar tetap di bawah batas koneksi Supabase Session Mode (`port 5432`, ~15 klien) ketika burst request paralel `/pos` berjalan.

## Alternatives Considered

- **Tetap `prepare: false` di semua lingkungan**: Menyimpang dari rekomendasi Cloudflare Hyperdrive untuk transaction pooling dan memaksa re-parse query berulang pada koneksi pooled.
- **Mengaktifkan `prepare: true` secara global**: Berisiko gagal saat terhubung langsung ke pooler eksternal (seperti PgBouncer mode transaction di luar Hyperdrive) pada lingkungan lokal atau skrip non-Worker.
- **Menggunakan `max: 2` dengan `origin_connection_limit: 20`**: Tetap memicu HTTP 500 intermiten (dalam ~60ms) di staging saat `/pos` mengirim 7 request paralel (`7 × max: 2 = 14` koneksi ditambah socket `end()` yang masih menutup), melampaui batas klien Supabase Session Mode.

## Consequences

### Positif

- Konfigurasi `postgres-js` selaras dengan perilaku transaction pooling Cloudflare Hyperdrive.
- Tekanan koneksi saat burst request paralel (seperti `/pos`) berkurang hingga setengahnya per Worker request.
- Koneksi non-Hyperdrive tetap aman dengan default `prepare: false` dan `max: 4`.

### Negatif / Trade-off

- Perilaku koneksi kini bercabang berdasarkan keberadaan binding `HYPERDRIVE`, sehingga perubahan query/driver perlu tetap diuji pada jalur Hyperdrive di staging.
- Query paralel di dalam satu request (seperti `Promise.all([rows, count])`) diserialisasi pada satu koneksi per Worker request, dengan latensi minimal lewat Hyperdrive pooling.
