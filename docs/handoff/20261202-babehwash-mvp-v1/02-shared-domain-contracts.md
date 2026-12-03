# Task 02: Shared Domain Contracts (`packages/shared`)

- **Wave**: 1
- **Depends On**: None
- **Status**: Done

## Objective

Mendefinisikan seluruh enum role, status transaksi, tahapan produksi, tipe TypeScript, dan skema validasi `zod/v4-mini` pada `packages/shared` agar API dan Web berbagi kontrak yang sinkron.

## Context & Constraints

- Gunakan `zod/v4-mini` (sesuai standar repo) dan pertahankan kompatibilitas export yang sudah ada di `packages/shared/src/auth.ts` serta `packages/shared/src/contracts.ts`.
- Role aplikasi: `owner`, `admin`, `cashier`, `workshop`, `courier`, `viewer`.
- Tahapan produksi standar (12 langkah): `input`, `label`, `sortir`, `cleaning`, `spotting`, `detailing`, `cuci`, `kering`, `setrika`, `lipat`, `pengemasan`, `rak_penyimpanan`. Layanan dapat mengaktifkan subset tahapan tertentu (`workflow_steps`).
- Semua endpoint daftar wajib memakai skema paginasi seragam (`page`, `pageSize`, `search`, plus filter domain).
- Nominal uang disimpan sebagai integer minor unit IDR (`scale = 0`).

## Owned Files

Only create or modify files listed here to keep parallel execution conflict-free:

- `packages/shared/src/auth.ts`
- `packages/shared/src/auth.test.ts`
- `packages/shared/src/contracts.ts`
- `packages/shared/src/laundry/`

## Implementation Steps

1. Perbarui `packages/shared/src/auth.ts` untuk menambahkan role operasional (`cashier`, `workshop`, `courier`), helper otorisasi per role/fitur, serta field `outletId` opsional pada kontrak member.
2. Buat modul kontrak domain di `packages/shared/src/laundry/`:
   - `enums.ts`: enum status order, payment timing/status, pricing unit, fulfillment type, production stages, delivery task type/status, inventory movement type, dan voucher type.
   - `master.ts`: skema Outlet, Service (termasuk `workflowSteps`), Perfume, ItemCatalog, PaymentMethod, Voucher, InventoryItem, ServiceInventoryUsage, dan InventoryAdjustment.
   - `orders.ts`: skema Customer, CreateOrderInput, OrderDetail, OrderSummary, OrderPaymentInput, OrderItemInput, RequestVoidInput, dan PublicReceipt.
   - `operations.ts`: skema ProductionCheckInput, ProductionQueueItem, DeliveryTask, CompleteDeliveryInput, dan SendWhatsAppInput.
   - `index.ts`: barrel export seluruh modul `laundry`.
3. Re-export modul `laundry` dari `packages/shared/src/contracts.ts`.
4. Perbarui `packages/shared/src/auth.test.ts` dan tambahkan unit test validasi skema `laundry` (valid/invalid payload, kalkulasi atau batasan field wajib seperti `fullName` & `whatsappNumber`).

## Acceptance Criteria

- [ ] Seluruh kontrak Zod menggunakan `zod/v4-mini` tanpa error tipe TypeScript.
- [ ] Role baru (`cashier`, `workshop`, `courier`) teruji di `auth.test.ts`.
- [ ] Unit test kontrak laundry lolos via `vitest`.

## Verification

```bash
bun run typecheck && bun run test packages/shared/
```
