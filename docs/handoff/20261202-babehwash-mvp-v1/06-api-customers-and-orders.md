# Task 06: API Customers, POS Orders, Inventory Deduction & Void Approval

- **Wave**: 2
- **Depends On**: Task 02, Task 03
- **Status**: Done

## Objective

Mengimplementasikan repository dan route API untuk manajemen pelanggan (`customers`), transaksi POS (`orders`, `order_lines`, `order_items`, `order_payments`), deduksi stok inventori otomatis saat submit order, alur pengajuan dan approval hapus transaksi (`owner`/`admin`), serta endpoint nota digital publik.

## Context & Constraints

- Pendaftaran pelanggan mewajibkan `fullName` dan `whatsappNumber`, dengan pencarian cepat berdasarkan nama atau nomor WA.
- Saat order disubmit (`POST /api/v1/orders`):
  - Generate `order_number` unik dan `qr_code_payload` serta `public_token`.
  - Hitung ulang `subtotal`, `discount` (voucher), `tax`, `service_fee`, dan `total` secara server-side (jangan percaya angka klien).
  - Catat pembayaran awal jika `pay_now` atau `down_payment`.
  - Kurangi stok inventori secara atomik dan idempoten ke `inventory_movements` (`order_usage`) berdasarkan `service_inventory_usages` per layanan.
- Upload foto bukti item (`POST /api/v1/orders/:id/items/:itemId/photo`) wajib melewati pipeline lossy WebP ke R2.
- Hapus transaksi tidak pernah langsung menghapus baris permanen: kasir mengajukan via `POST /api/v1/orders/:id/request-void` (`status = 'void_pending'`), lalu hanya `owner`/`admin` yang dapat menyetujui (`approve-void`) dengan pembalikan stok otomatis (`void_reversal`) atau menolak (`reject-void`).
- Sediakan endpoint `GET /api/v1/orders/summary` terpisah untuk metrik KPI dan `GET /api/v1/public/receipts/:token` untuk halaman `/nota/$token`.

## Owned Files

Only create or modify files listed here to keep parallel execution conflict-free:

- `apps/api/src/repositories/customers/`
- `apps/api/src/repositories/orders/`
- `apps/api/src/routes/customers.ts`
- `apps/api/src/routes/orders.ts`
- `apps/api/src/routes/orders.test.ts`

## Implementation Steps

1. Buat repository `customers/` (CRUD, validasi nomor WA, pencarian cepat, riwayat order pelanggan).
2. Buat repository `orders/` dengan helper transaksi Drizzle untuk:
   - Pembuatan order + kalkulasi harga + generate SKU/QR + pencatatan payment awal + deduksi stok idempoten.
   - Daftar order server-side paginated, filter status, tab khusus `void_pending`, dan `/summary` KPI.
   - Pelunasan bertahap (`order_payments`), upload foto bukti item WebP ke R2, request void, serta approve/reject void + `void_reversal`.
   - Lookup nota publik berdasarkan `public_token` tanpa mengekspos data internal.
3. Implementasikan `routes/customers.ts` dan `routes/orders.ts` dengan guard role (`cashier`/`admin`/`owner`).
4. Tulis test di `routes/orders.test.ts` yang mencakup kalkulasi harga/voucher, idempotensi deduksi stok, serta alur request void -> approve void -> pembalikan stok.

## Acceptance Criteria

- [x] Submit order menghasilkan `order_number` + QR, menghitung total di server, dan mengurangi stok inventori sesuai resep layanan.
- [x] Approve void hanya bisa dilakukan `owner`/`admin` dan mengembalikan stok via `void_reversal`.
- [x] `routes/orders.test.ts` lulus seluruhnya.

## Verification

```bash
bun run typecheck && bun run test apps/api/src/routes/orders.test.ts
```
