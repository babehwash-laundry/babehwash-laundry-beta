# Task 11: Web Thermal Printing (Web Bluetooth + CSS Fallback), QR & PDF Invoice

- **Wave**: 3
- **Depends On**: Task 02
- **Status**: Todo

## Objective

Membangun utilitas dan komponen reusable untuk cetak nota & label produksi via **Web Bluetooth ESC/POS** (Chrome Android), fallback **Print Thermal 58mm/80mm** (`@media print`), tampilan **PDF Invoice** (siap cetak/simpan PDF), serta **QR Generator & Camera Scanner** untuk Workshop.

## Context & Constraints

- **Web Bluetooth ESC/POS**: tangani keterbatasan browser (hanya tersedia di HTTPS / `localhost` pada browser yang mendukung `navigator.bluetooth` seperti Chrome Android), sediakan deteksi dukungan yang jujur, simpan device terpilih di state, dan sediakan tombol fallback **Print Thermal 58/80mm** satu klik jika Bluetooth tidak tersedia atau gagal terhubung.
- **Label Produksi**: format ringkas berisi nama outlet, `order_number`, nama pelanggan, layanan, estimasi selesai, dan QR code untuk ditempel di keranjang/tas cucian.
- **QR Scanner**: gunakan kamera browser (`BarcodeDetector` jika tersedia dengan fallback input manual nomor order / upload atau library ringan tanpa bloat) agar pegawai Workshop selalu bisa memproses order bahkan di perangkat tanpa akses kamera.

## Owned Files

Only create or modify files listed here to keep parallel execution conflict-free:

- `apps/web/src/lib/printing/`
- `apps/web/src/components/printing/`
- `apps/web/src/components/qr/`

## Implementation Steps

1. Buat encoder ESC/POS di `apps/web/src/lib/printing/escpos.ts` untuk menyusun byte perintah printer thermal 58mm dan 80mm (header outlet, rincian item/layanan, subtotal/diskon/total/DP/sisa, QR payload, serta format label produksi) dan helper koneksi Web Bluetooth di `bluetooth-printer.ts`.
2. Buat komponen di `apps/web/src/components/printing/`:
   - `ThermalReceiptPrint.tsx` (tampilan siap print 58mm/80mm + tombol Cetak Bluetooth & Print Browser).
   - `ProductionLabelPrint.tsx` (label produksi dengan QR code).
   - `InvoicePdfView.tsx` (tampilan PDF Invoice bersih untuk diunduh/dicetak dari `/nota/$token` maupun POS).
3. Buat komponen di `apps/web/src/components/qr/`:
   - `QrCodeSvg.tsx` (render QR code deterministik dari `qr_code_payload`).
   - `QrScannerDialog.tsx` (pemindai kamera + fallback input kode manual).
4. Tambahkan unit test ringan untuk encoder ESC/POS dan formatter teks nota.

## Acceptance Criteria

- [ ] Encoder ESC/POS menghasilkan byte command valid untuk lebar 58mm dan 80mm.
- [ ] Fallback Print Thermal dan Invoice PDF tampil rapi di mode `@media print`.
- [ ] Komponen QR Generator & Scanner berjalan dengan fallback input manual jika kamera tidak tersedia.

## Verification

```bash
bun run lint && bun run lint:tw && bun run typecheck && bun run test apps/web/src/lib/printing/
```
