# Task 14: Web Orders, Void Approval, Customers & Public Receipt

- **Wave**: 4
- **Depends On**: Task 04, Task 10, Task 11
- **Status**: Todo

## Objective

Membangun halaman daftar transaksi (`/orders`) beserta tab **Pengajuan Hapus Transaksi** khusus `owner`/`admin`, detail transaksi (edit, pelunasan sisa bayar, cetak ulang, kirim WA, ajukan hapus), direktori pelanggan (`/customers`), serta halaman nota digital publik (`/nota/$token`).

## Context & Constraints

- Sesuai diagram, aksi **Hapus Transaksi** oleh kasir tidak langsung menghapus transaksi: transaksi masuk ke tab **"Daftar Transaksi yang Perlu Dihapus"** (`void_pending`) yang hanya dapat dibuka dan diproses (`Approve` / `Reject`) oleh `owner` dan `admin`.
- Pastikan fetch tab berjalan **tab-scoped** (tab Approval Void hanya mengambil data saat tab aktif atau untuk role `owner`/`admin`).
- Halaman publik `/nota/$token` tidak memerlukan login, menampilkan logo outlet, nomor order, QR code, rincian layanan & item, status pembayaran, status produksi terkini, syarat & ketentuan outlet, serta tombol **Cetak / Simpan PDF Invoice**.

## Owned Files

Only create or modify files listed here to keep parallel execution conflict-free:

- `apps/web/src/routes/_app/orders.tsx`
- `apps/web/src/routes/_app/orders.$orderId.tsx`
- `apps/web/src/routes/_app/customers.tsx`
- `apps/web/src/routes/nota.$token.tsx`
- `apps/web/src/components/orders/`
- `apps/web/src/components/customers/`

## Implementation Steps

1. Buat `apps/web/src/routes/_app/orders.tsx` dan komponen di `components/orders/` dengan server-side pagination, filter status/tanggal/outlet, serta tab khusus **Pengajuan Hapus Transaksi** (hanya terlihat dan aktif untuk `owner`/`admin`).
2. Buat `apps/web/src/routes/_app/orders.$orderId.tsx` untuk melihat detail lengkap order, melakukan pelunasan sisa bayar, edit catatan/item sebelum selesai, cetak ulang nota/label, kirim ulang WA Fonnte, dan tombol ajukan hapus transaksi (dengan alasan).
3. Buat `apps/web/src/routes/_app/customers.tsx` dan `components/customers/` untuk melihat/mengedit data pelanggan dan riwayat transaksinya.
4. Buat `apps/web/src/routes/nota.$token.tsx` yang merender `InvoicePdfView` secara bersih dan mobile-friendly.

## Acceptance Criteria

- [ ] Tab Pengajuan Hapus Transaksi hanya tampil dan dapat diakses oleh `owner`/`admin`.
- [ ] Approve hapus transaksi memperbarui status menjadi `voided` dan menyegarkan daftar.
- [ ] Halaman `/nota/$token` dapat dibuka tanpa login dan menampilkan rincian nota lengkap.

## Verification

```bash
bun run lint && bun run lint:tw && bun run typecheck
```
