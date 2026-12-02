# 0003: Cloudflare Hyperdrive, Drizzle Modular Repositories, dan In-Memory Repository

- **Status**: Accepted
- **Date**: 2026-12-02

## Context

Cloudflare Workers bersifat stateless dan tidak cocok mempertahankan pool koneksi TCP PostgreSQL jangka panjang per isolate. Di sisi lain, unit test API perlu berjalan cepat, deterministik, dan terisolasi tanpa bergantung pada instance PostgreSQL eksternal.

## Decision

1. **Hyperdrive + `postgres-js` (`prepare: false`)**: Di production/staging, API terhubung ke PostgreSQL melalui binding `HYPERDRIVE` (`apps/api/src/db/client.ts`) dengan `prepare: false` agar kompatibel dengan connection pooling Hyperdrive dan PgBouncer-style multiplexing.
2. **Kontrak `AppRepository` dan Modular Repositories**: Seluruh operasi data didefinisikan di balik antarmuka `AppRepository` (`apps/api/src/db/types.ts`). Implementasi Drizzle (`apps/api/src/db/drizzle-repository.ts`) memecah setiap query/mutasi ke modul per fungsi di `apps/api/src/repositories/` (misalnya `members/`, `users/`, `audit-logs/`).
3. **In-Memory Repository untuk Unit Test**: `createMemoryRepository` (`apps/api/src/db/memory-repository.ts`) mengimplementasikan kontrak `AppRepository` yang sama sehingga route dan domain logic dapat diuji penuh secara lokal dengan Vitest tanpa database nyata.

## Alternatives Considered

- **Koneksi Langsung ke PostgreSQL dari Worker**: Memicu kehabisan koneksi dan latensi handshake TLS/TCP tinggi pada setiap cold start isolate.
- **Query Drizzle Langsung di Route Handler**: Mengikat logika HTTP ke SQL sehingga sulit diuji tanpa PostgreSQL atau mocking yang rapuh.
- **ORM Berat dengan Code Generation / Runtime Engine**: Menambah ukuran bundle worker dan berisiko tidak kompatibel dengan runtime `workerd`.

## Consequences

### Positif

- Latensi koneksi PostgreSQL dari edge turun drastis berkat pooling Hyperdrive.
- Route handler tetap ramping dan terpisah dari detail query SQL.
- Unit test berjalan dalam hitungan milidetik tanpa setup container database.

### Negatif / Trade-off

- Setiap perubahan perilaku pada query Drizzle harus tetap dijaga paritasnya di `createMemoryRepository` agar test tetap merepresentasikan perilaku nyata.
- Fitur PostgreSQL tertentu (misalnya RLS atau constraint kompleks) tetap perlu diverifikasi melalui test/migrasi terhadap PostgreSQL nyata.
