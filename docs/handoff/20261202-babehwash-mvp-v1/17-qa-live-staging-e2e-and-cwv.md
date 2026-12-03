# Task 17: Full Quality Gate, Live Staging E2E & CWV Audit

- **Wave**: 5
- **Depends On**: Task 09, Task 12, Task 13, Task 14, Task 15, Task 16
- **Status**: Done

## Objective

Menjalankan seluruh quality gate repository, memverifikasi alur end-to-end (E2E) pada lingkungan live staging melalui interaksi UI nyata lintas viewport (Desktop, Tablet, Mobile), melakukan audit Core Web Vitals & Lighthouse, serta membersihkan data uji staging.

## Context & Constraints

- Jalankan pre-flight API/DB readiness check terlebih dahulu (`bun scripts/setup-infra.mjs check`, health endpoint, dan koneksi DB staging) sebelum membuka browser.
- Gunakan `browser` subagent (`flash` model) untuk menguji alur UI nyata:
  1. Owner login -> verifikasi Core Data (Outlet, Layanan, Inventori).
  2. Kasir POS (`/pos`) -> buat pelanggan & order -> upload foto item -> cek pengurangan stok inventori -> cetak/preview nota & kirim WA (atau verifikasi log notifikasi).
  3. Workshop (`/produksi`) -> lookup/input nomor order -> centang checklist tahapan & input rak penyimpanan.
  4. Kurir (`/kurir`) -> selesaikan tugas antar + pelunasan COD.
  5. Kasir ajukan hapus transaksi -> Owner buka tab Approval Void (`/orders`) -> approve void -> verifikasi stok kembali (`void_reversal`).
- Gunakan `chrome-devtools` MCP untuk audit Core Web Vitals (`TTFB, FCP, LCP, CLS, INP`), `lighthouse_audit`, serta inspeksi console/network error.
- Hapus seluruh data transaksi/pelanggan uji yang dibuat di staging setelah verifikasi selesai.

## Owned Files

Only create or modify files listed here to keep parallel execution conflict-free:

- `e2e/`

## Implementation Steps

1. Jalankan full quality gate lokal: `bun run format:check`, `bun run lint`, `bun run lint:tw`, `bun run typecheck`, `bun run test`, dan `bun run build`.
2. Tambahkan/perbarui skrip E2E di `e2e/` sesuai alur utama Babehwash Laundry.
3. Nyalakan server lokal terhubung ke live staging (`bun run dev`), verifikasi readiness API/DB, lalu jalankan E2E UI nyata via `browser` subagent pada Desktop (`1280x800`), Tablet (`768x1024`), dan Mobile (`390x844`).
4. Jalankan audit `chrome-devtools` MCP (CWV & `lighthouse_audit`) dan pastikan `CLS ~ 0`, tanpa error console/network `401`/`403`/`500`.
5. Bersihkan seluruh record uji coba dari database staging dan bucket R2 staging.

## Acceptance Criteria

- [x] Seluruh command quality gate (`format:check`, `lint`, `lint:tw`, `typecheck`, `test`, `build`) lulus 100%.
- [x] Alur Owner -> POS Kasir -> Inventori -> Workshop -> Kurir -> Approval Void terverifikasi di browser nyata lintas 3 viewport.
- [x] Audit CWV/Lighthouse bersih dan seluruh data uji staging telah dibersihkan.

## Verification

```bash
bun run format:check && bun run lint && bun run lint:tw && bun run typecheck && bun run test && bun run build
```
