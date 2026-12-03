# Task 10: Web API Services & TanStack Query Hooks

- **Wave**: 3
- **Depends On**: Task 02
- **Status**: Done

## Objective

Membangun layer HTTP service client (`apps/web/src/services/`) dan TanStack Query hooks (`apps/web/src/hooks/api/`) untuk seluruh domain laundry (outlets, master, inventory, customers, orders, production, deliveries, notifications).

## Context & Constraints

- Ikuti pola `apps/web/src/services/members/` dan `apps/web/src/hooks/api/useMemberList.ts` yang sudah ada.
- Gunakan kontrak dan tipe dari `packages/shared` (`zod/v4-mini`).
- Setelah mutasi berhasil (misalnya buat order, bayar, approve void, checklist produksi, selesaikan kurir), invalidasi query key terkait dan tampilkan feedback toast di bottom-center sesuai standar UI.
- Gunakan server-side pagination parameters (`page`, `pageSize`, `search`, filter) pada semua hook list.

## Owned Files

Only create or modify files listed here to keep parallel execution conflict-free:

- `apps/web/src/services/outlets/`
- `apps/web/src/services/master/`
- `apps/web/src/services/inventory/`
- `apps/web/src/services/customers/`
- `apps/web/src/services/orders/`
- `apps/web/src/services/production/`
- `apps/web/src/services/deliveries/`
- `apps/web/src/services/notifications/`
- `apps/web/src/hooks/api/useOutlets.ts`
- `apps/web/src/hooks/api/useMasterData.ts`
- `apps/web/src/hooks/api/useInventory.ts`
- `apps/web/src/hooks/api/useCustomers.ts`
- `apps/web/src/hooks/api/useOrders.ts`
- `apps/web/src/hooks/api/useProduction.ts`
- `apps/web/src/hooks/api/useDeliveries.ts`
- `apps/web/src/hooks/api/useNotifications.ts`

## Implementation Steps

1. Buat folder service (`get.ts`, `post.ts`, `patch.ts`, `delete.ts` sesuai kebutuhan) untuk masing-masing 8 domain di `apps/web/src/services/`.
2. Buat TanStack Query hooks (`useQuery` dan `useMutation`) di `apps/web/src/hooks/api/` lengkap dengan query key factories dan invalidasi cache pasca-mutasi.
3. Pastikan upload file gambar (logo outlet, foto bukti item, foto bukti kurir) dikompresi/dikirim sebagai `FormData` atau payload WebP sesuai kontrak API.

## Acceptance Criteria

- [x] Seluruh endpoint Wave 2 memiliki service dan hook TanStack Query yang typed end-to-end.
- [x] Mutasi menginvalidasi query list dan `/summary` terkait secara konsisten.
- [x] `bun run typecheck` dan `bun run lint` pada `apps/web` lulus.

## Verification

```bash
bun run lint && bun run typecheck
```
