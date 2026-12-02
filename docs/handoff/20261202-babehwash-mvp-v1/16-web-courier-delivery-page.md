# Task 16: Web Courier Delivery Page (`/kurir`)

- **Wave**: 4
- **Depends On**: Task 04, Task 10
- **Status**: Todo

## Objective

Membangun halaman operasional Kurir (`/kurir`) yang mobile-first untuk mengelola tugas Jemput (`pickup`) dan Antar (`delivery`), membuka navigasi/WA pelanggan, memperbarui status pengantaran, mengunggah foto bukti serah-terima, dan mencatat pelunasan COD.

## Context & Constraints

- Tugas ditampilkan dalam kartu satu tangan yang jelas: jenis tugas (`Jemput` / `Antar`), nama & nomor WA pelanggan (tautan cepat telepon/WA), alamat lengkap, status pembayaran (`Lunas` / `Tagih COD Rp ...`), dan nomor order.
- Transisi status: `assigned` -> `in_progress` (Mulai Jalan) -> `completed` (Selesai).
- Saat menyelesaikan tugas `completed`, sediakan upload foto bukti serah-terima (WebP ke R2) dan konfirmasi nominal pelunasan COD jika order belum lunas.
- `owner`/`admin`/`cashier` juga dapat membuat atau menugaskan kurir untuk order yang memilih `pickup_delivery`.

## Owned Files

Only create or modify files listed here to keep parallel execution conflict-free:

- `apps/web/src/routes/_app/kurir.tsx`
- `apps/web/src/components/deliveries/`

## Implementation Steps

1. Buat komponen di `apps/web/src/components/deliveries/`:
   - `DeliveryTaskCard.tsx` (kartu tugas mobile-first dengan aksi satu ketukan dan info tagihan COD).
   - `CompleteDeliverySheet.tsx` (bottom sheet/dialog upload foto bukti serah-terima dan input pelunasan COD).
   - `CreateDeliveryDialog.tsx` (untuk kasir/admin membuat jadwal jemput/antar).
2. Rangkai ke `apps/web/src/routes/_app/kurir.tsx` dengan filter tab `Jemput`, `Antar`, dan `Selesai` (tab-scoped fetching + server-side pagination).

## Acceptance Criteria

- [ ] Kurir dapat melihat tugas jemput/antar, mengubah status, mengunggah foto bukti, dan melunasi COD.
- [ ] Kasir/Owner dapat membuat tugas jemput/antar baru untuk order.
- [ ] Seluruh kontrol mobile memenuhi ukuran sentuh minimal `44px`.

## Verification

```bash
bun run lint && bun run lint:tw && bun run typecheck
```
