# Task 08: API WhatsApp Gateway Service (Fonnte)

- **Wave**: 2
- **Depends On**: Task 02, Task 03
- **Status**: Todo

## Objective

Mengimplementasikan client WhatsApp Gateway **Fonnte** di server API (`apps/api`), repository `notification_logs`, serta endpoint pengiriman nota digital ke WhatsApp pelanggan.

## Context & Constraints

- Token `FONNTE_TOKEN` hanya dibaca di server (`apps/api`) dan tidak pernah dikirim ke browser.
- Gunakan endpoint resmi Fonnte (`https://api.fonnte.com/send`) via `fetch` standar Cloudflare Workers dengan header `Authorization: <FONNTE_TOKEN>`.
- Normalisasi nomor WhatsApp Indonesia (misalnya `08xxx` -> `628xxx`) sebelum mengirim ke Fonnte.
- Setiap percobaan kirim dicatat ke `notification_logs` (status `sent` atau `failed` beserta ringkasan respons provider) agar kasir/owner bisa memantau riwayat pengiriman nota dan melakukan kirim ulang jika gagal.
- Jika `FONNTE_TOKEN` belum terkonfigurasi di environment, kembalikan error terstruktur yang jelas tanpa menjatuhkan worker.

## Owned Files

Only create or modify files listed here to keep parallel execution conflict-free:

- `apps/api/src/services/fonnte.ts`
- `apps/api/src/services/fonnte.test.ts`
- `apps/api/src/repositories/notifications/`
- `apps/api/src/routes/notifications.ts`

## Implementation Steps

1. Buat `apps/api/src/services/fonnte.ts` untuk memformat pesan nota laundry (nama outlet, nomor order, rincian ringkas, total/sisa bayar, estimasi selesai, dan tautan `/nota/$token`), normalisasi nomor WA, dan memanggil `https://api.fonnte.com/send`.
2. Buat repository `notifications/` untuk menyimpan dan membaca `notification_logs` per order/organisasi.
3. Buat `apps/api/src/routes/notifications.ts` (`POST /api/v1/orders/:id/send-wa` dan `GET /api/v1/orders/:id/notifications`).
4. Tulis unit test di `apps/api/src/services/fonnte.test.ts` menggunakan mock `fetch` untuk menguji normalisasi nomor, format pesan, dan penanganan error provider.

## Acceptance Criteria

- [ ] Normalisasi nomor WA (`08...`, `+628...`, `628...`) dan format payload Fonnte teruji.
- [ ] Setiap pengiriman tercatat di `notification_logs`.
- [ ] `apps/api/src/services/fonnte.test.ts` lulus seluruhnya.

## Verification

```bash
bun run typecheck && bun run test apps/api/src/services/fonnte.test.ts
```
