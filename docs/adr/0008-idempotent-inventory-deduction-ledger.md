# 0008: Ledger inventori idempoten untuk deduksi order dan void reversal

- **Status**: Accepted
- **Date**: 2026-12-02

## Context

Setiap submit order POS harus mengurangi stok bahan sesuai resep layanan (`service_inventory_usages`). Retry jaringan, double-submit, atau approve void yang mengembalikan stok tidak boleh menghasilkan stok negatif palsu atau pengurangan ganda.

## Decision

1. Mutasi stok hanya lewat tabel append-style `inventory_movements` dengan tipe minimal `order_usage`, `void_reversal`, `restock`, dan `manual_adjust`.
2. Deduksi otomatis saat order disubmit memakai resep `service_inventory_usages` dan menulis baris `order_usage` dalam transaksi database yang sama dengan pembuatan order.
3. Idempotensi dijamin constraint unik `(order_id, inventory_item_id, movement_type)` sehingga retry submit/void yang sama tidak menambah baris ganda.
4. Approve void oleh `owner`/`admin` menulis `void_reversal` (bukan hard-delete movement) dan mengembalikan kuantitas stok; reject void tidak menyentuh ledger.
5. Penyesuaian manual (`restock` / `manual_adjust`) tetap melalui endpoint inventori terpisah dengan audit log.

## Alternatives Considered

- **Update stok in-place tanpa ledger**: Sulit diaudit dan rentan race condition.
- **Idempotency key generik di header HTTP saja**: Tidak melindungi jalur internal/reproses job tanpa header yang sama.
- **Hard-delete movement saat void**: Menghapus jejak audit dan mempersulit rekonsiliasi.

## Consequences

### Positif

- Retry aman pada jaringan tidak stabil di kasir mobile.
- Riwayat stok dapat direkonsiliasi per order dan per bahan.
- Void menyisakan jejak `void_reversal` yang jelas.

### Negatif / Trade-off

- Constraint unik mengasumsikan satu baris per item per tipe per order; pemakaian bertingkat harus digabung ke kuantitas tunggal.
- Koreksi stok historis membutuhkan movement baru, bukan edit baris lama.
