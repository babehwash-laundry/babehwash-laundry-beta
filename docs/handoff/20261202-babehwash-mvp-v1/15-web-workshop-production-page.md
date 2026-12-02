# Task 15: Web Workshop Production Page (`/produksi`)

- **Wave**: 4
- **Depends On**: Task 04, Task 10, Task 11
- **Status**: Todo

## Objective

Membangun halaman Produksi Workshop (`/produksi`) yang dioptimalkan untuk penggunaan satu tangan di ponsel: Antrian Produksi, Input Nomor Order, Scan QR Nota/Label Produksi, dan Checklist Tahapan Dinamis dengan timestamp otomatis, nama pegawai, serta input Rak Penyimpanan.

## Context & Constraints

- Sesuai diagram, pegawai Workshop dapat mencari order lewat tiga cara cepat:
  1. **Produksi List** (daftar antrian aktif per outlet, server-side paginated)
  2. **Input Number** (ketik `order_number`)
  3. **Scan QR Nota / Label Produksi** (via `QrScannerDialog`)
- Tahapan checklist yang tampil mengikuti `workflow_steps` layanan terkait (misalnya Layanan A menampilkan `Cleaning`, `Spotting`, `Detailing`, sedangkan Layanan B langsung dari `Sortir` ke `Cuci`).
- Setiap item checklist yang dicentang menampilkan nama pegawai (`completed_by`) dan timestamp otomatis (`completed_at`).
- Pada langkah akhir (`Rak Penyimpanan`), tampilkan input kode rak (`storage_rack`) sebelum menandai produksi selesai (`ready`).

## Owned Files

Only create or modify files listed here to keep parallel execution conflict-free:

- `apps/web/src/routes/_app/produksi.tsx`
- `apps/web/src/components/production/`

## Implementation Steps

1. Buat komponen di `apps/web/src/components/production/`:
   - `ProductionLookupBar.tsx` (input nomor order + tombol besar Scan QR).
   - `ProductionQueueList.tsx` (kartu antrian produksi ringkas dengan badge status dan estimasi selesai).
   - `ProductionStageChecklist.tsx` (stepper/checklist tahapan dinamis sesuai layanan, menampilkan timestamp + nama pegawai, serta input `Rak Penyimpanan`).
2. Rangkai ke `apps/web/src/routes/_app/produksi.tsx` dengan area sentuh `>= 44px` dan bottom sheet detail order saat dipilih di mobile.

## Acceptance Criteria

- [ ] Pegawai Workshop dapat memindai QR atau mengetik nomor order untuk langsung membuka checklist order.
- [ ] Checklist hanya menampilkan tahapan sesuai konfigurasi layanan dan mencatat timestamp + nama pegawai.
- [ ] Input kode rak penyimpanan tersimpan dan mengubah status order menjadi `ready`.

## Verification

```bash
bun run lint && bun run lint:tw && bun run typecheck
```
