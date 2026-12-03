# Task 07: API Production Workshop & Courier Deliveries

- **Wave**: 2
- **Depends On**: Task 02, Task 03
- **Status**: Done

## Objective

Mengimplementasikan repository dan route API untuk modul Produksi Workshop (antrian, lookup QR/nomor order, checklist tahapan dinamis dengan timestamp dan rak penyimpanan) serta modul Kurir (penugasan jemput/antar, update status, foto bukti serah-terima WebP, dan pelunasan COD).

## Context & Constraints

- Di Workshop (`production`), tahapan checklist per order mengikuti `workflow_steps` layanan terkait (misalnya Layanan A memakai `cleaning`/`spotting`/`detailing`, sedangkan Layanan B tidak).
- Setiap centang tahapan mencatat `completed_by` (pegawai workshop/admin/owner), `completed_at` timestamp server, dan `rack_code` saat tahap `rak_penyimpanan`.
- Ketika seluruh tahapan wajib selesai, status order otomatis berpindah menjadi `ready` (atau `out_for_delivery` saat kurir memulai pengantaran).
- Di Kurir (`deliveries`), petugas dapat melihat daftar tugas `pickup` dan `delivery`, mengubah status (`assigned` -> `in_progress` -> `completed`), mengunggah foto bukti serah-terima ke R2 (lossy WebP), dan mencatat nominal pelunasan COD ke `order_payments`.

## Owned Files

Only create or modify files listed here to keep parallel execution conflict-free:

- `apps/api/src/repositories/production/`
- `apps/api/src/repositories/deliveries/`
- `apps/api/src/routes/production.ts`
- `apps/api/src/routes/deliveries.ts`
- `apps/api/src/routes/operations.test.ts`

## Implementation Steps

1. Buat repository `production/` untuk antrian produksi per outlet, lookup berdasarkan QR payload atau `order_number`, dan pencatatan `production_stage_logs` beserta transisi status order.
2. Buat repository `deliveries/` untuk CRUD tugas kurir, filter tugas per `courier_user_id`/outlet, upload foto bukti R2 WebP, dan pencatatan pelunasan COD.
3. Implementasikan `routes/production.ts` dan `routes/deliveries.ts` dengan RBAC (`workshop`, `courier`, `cashier`, `admin`, `owner`).
4. Tulis `routes/operations.test.ts` untuk memverifikasi lookup QR, checklist tahapan + timestamp + rak penyimpanan, dan penyelesaian tugas kurir COD.

## Acceptance Criteria

- [x] Lookup QR/nomor order mengembalikan detail item dan tahapan checklist aktif sesuai layanan.
- [x] Checklist tahap `rak_penyimpanan` menyimpan `rack_code` dan memperbarui status order.
- [x] Penyelesaian tugas kurir dapat mencatat foto bukti dan pelunasan COD sekaligus.
- [x] `routes/operations.test.ts` lulus seluruhnya.

## Verification

```bash
bun run typecheck && bun run test apps/api/src/routes/operations.test.ts
```
