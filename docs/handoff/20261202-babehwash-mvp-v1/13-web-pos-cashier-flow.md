# Task 13: Web POS Cashier Flow (`/pos`)

- **Wave**: 4
- **Depends On**: Task 04, Task 10, Task 11
- **Status**: Todo

## Objective

Membangun halaman POS Kasir (`/pos`) yang mobile/tablet-first sesuai alur diagram: Pilih/Daftar Pelanggan -> Pilih Layanan -> Keranjang (KG/pcs, parfum, voucher, pajak) -> Bayar (Lunas / Bayar saat ambil / DP + Cash/Transfer/QRIS) -> Listing Item & Upload Foto Bukti -> Preview & Submit Nota -> Cetak Bluetooth/Thermal, Kirim WA Fonnte, Cetak Label Produksi.

## Context & Constraints

- Dirancang mobile/tablet-first dengan thumb-zone CTA (`>= 44px`), bottom sheet di ponsel untuk ringkasan keranjang/pembayaran, serta `tabular-nums` pada seluruh nominal & berat.
- Form Daftar Pelanggan Cepat mendukung field wajib (`Nama Lengkap*`, `No WA*`) serta field opsional sesuai diagram (`Jenis Kelamin`, `Alamat`, `Sapaan`, `Tanggal Lahir DD-MM`, `Instansi`, `Email`, `Agama`).
- `Order Date` dan `Estimasi Harga` tampil otomatis (non-editable oleh kasir), sedangkan `Estimasi Date`, `Kuantitas (KG/pcs)`, `Parfum`, `Kupon/Voucher`, `Pajak & Layanan`, dan `Catatan/Note` dapat diisi sesuai layanan.
- Setelah submit nota (`order_number` + QR terbentuk), kasir langsung mendapat panel aksi:
  1. **Cetak Nota** (Web Bluetooth ESC/POS + fallback Print Thermal 58/80mm)
  2. **Kirim Nota** (WA via Fonnte API + tombol PDF Invoice)
  3. **Label Produksi** (Cetak Bluetooth / Print Thermal dengan QR)
  4. **Buat Order Baru**

## Owned Files

Only create or modify files listed here to keep parallel execution conflict-free:

- `apps/web/src/routes/_app/pos.tsx`
- `apps/web/src/components/pos/`

## Implementation Steps

1. Buat komponen modular di `apps/web/src/components/pos/`:
   - `CustomerSelectorStep.tsx` (cari cepat nama/WA + bottom sheet daftar pelanggan baru).
   - `ServiceCartStep.tsx` (grid layanan/produk, input KG/pcs, parfum, voucher, kalkulasi estimasi).
   - `PaymentAndItemsStep.tsx` (pilih waktu bayar + metode Cash/Transfer/QRIS, listing item pakaian + jumlah + catatan + upload foto bukti).
   - `OrderReceiptActionsStep.tsx` (Preview & Submit Nota + Cetak Bluetooth/Thermal, Kirim WA Fonnte, PDF Invoice, Label Produksi).
2. Rangkai ke `apps/web/src/routes/_app/pos.tsx` dengan stepper jelas dan navigasi mulus tanpa overflow horizontal.

## Acceptance Criteria

- [ ] Kasir dapat menyelesaikan transaksi dari pilih pelanggan sampai cetak/kirim nota dalam satu alur terpadu.
- [ ] Upload foto bukti item terkompresi dan tersimpan via API.
- [ ] Seluruh tombol aksi utama di mobile memiliki tinggi minimal `44px`.

## Verification

```bash
bun run lint && bun run lint:tw && bun run typecheck
```
