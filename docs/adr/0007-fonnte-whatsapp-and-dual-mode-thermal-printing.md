# 0007: WhatsApp Gateway Fonnte dan dual-mode thermal printing

- **Status**: Accepted
- **Date**: 2026-12-02

## Context

Kasir perlu mengirim nota digital ke pelanggan via WhatsApp dan mencetak nota/label produksi di printer thermal. Integrasi harus aman di Cloudflare Workers, dapat diaudit, dan tetap berfungsi saat perangkat tidak mendukung Web Bluetooth.

## Decision

1. **Fonnte server-side only**: Pengiriman WhatsApp dipanggil dari `apps/api` memakai `FONNTE_TOKEN` (opsional di unit test; wajib saat kirim nyata). Klien web tidak pernah memegang token provider.
2. Setiap percobaan kirim dicatat di `notification_logs` (tujuan, payload ringkas, status, respons provider) untuk audit dan retry.
3. **Dual-mode printing di klien**:
   - Primer: Web Bluetooth ESC/POS pada Chrome Android.
   - Fallback: CSS `@media print` untuk thermal 58mm/80mm (nota dan label produksi).
4. Endpoint kirim WA dan utilitas cetak memakai kontrak shared; kegagalan Fonnte tidak membatalkan transaksi yang sudah tersimpan.

## Alternatives Considered

- **SDK WhatsApp Business Cloud resmi saja**: Onboarding dan verifikasi bisnis lebih berat untuk MVP laundry lokal.
- **Cetak hanya lewat bridge native / USB**: Tidak cocok untuk kasir tablet browser-first.
- **Memanggil Fonnte langsung dari browser**: Mengekspos token dan mempersulit audit.

## Consequences

### Positif

- Token provider tetap di edge/API; audit trail terpusat.
- Kasir tetap bisa mencetak tanpa Bluetooth melalui dialog print browser.
- Dry-run tanpa token memungkinkan test dan staging aman.

### Negatif / Trade-off

- Web Bluetooth terbatas pada browser/perangkat yang mendukung; fallback print wajib diuji per model printer.
- Dependensi pada uptime dan format API Fonnte; perubahan provider membutuhkan adapter service.
