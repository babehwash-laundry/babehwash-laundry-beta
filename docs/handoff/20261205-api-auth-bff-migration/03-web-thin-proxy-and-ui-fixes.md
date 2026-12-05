# Task 03: Web Thin Proxy, SSR & Code/UI Audit Fixes

- **Wave**: 2
- **Depends On**: Task 01
- **Status**: Todo

## Objective

Menyederhanakan `apps/web` menjadi UI + SSR + same-origin proxy `Cookie`/`Set-Cookie`, sekaligus menutup seluruh pelanggaran `code-standard` dan `ui-ux-standards` di `apps/web` dan `packages/shared`.

## Context & Constraints

- Pengecualian ukuran teks `< 14px` hanya boleh di komponen cetak thermal/label (`ThermalReceiptPrint.tsx`, `ProductionLabelPrint.tsx`); seluruh UI layar reguler wajib minimal `14px` (`text-sm`).
- Route internal `_app` dan komponen wajib memakai identifier bahasa Inggris.

## Owned Files

Only create or modify files listed here to keep parallel execution conflict-free:

- `apps/web/.dev.vars.example`
- `apps/web/.env.example`
- `apps/web/src/server/auth/*`
- `apps/web/src/routes/api.auth.*.ts`
- `apps/web/src/routes/api.$.ts`
- `apps/web/src/routeTree.gen.ts`
- `apps/web/src/lib/api.ts`
- `apps/web/src/lib/api.proxy.test.ts`
- `apps/web/src/lib/ssr-data.ts`
- `apps/web/src/components/**`
- `apps/web/src/routes/**`
- `packages/shared/src/laundry/index.ts`

## Implementation Steps

1. Hapus `apps/web/.dev.vars.example`, `apps/web/src/server/auth/*`, dan `apps/web/src/routes/api.auth.*.ts`.
2. Perbarui `apps/web/src/lib/api.ts`, `apps/web/src/routes/api.$.ts`, `apps/web/src/lib/ssr-data.ts`, dan `apps/web/src/lib/api.proxy.test.ts` untuk forwarding `Cookie`/`Set-Cookie` dua arah via Service Binding.
3. Hapus barrel `index.ts` di `apps/web/src/components/pos/index.ts`, `apps/web/src/components/production/index.ts`, dan `packages/shared/src/laundry/index.ts`, lalu ubah seluruh import ke file langsung.
4. Ganti penamaan fungsi internal berawalan `handle*` di `apps/web/src/routes/` dan `apps/web/src/components/` menjadi nama aksi langsung.
5. Tingkatkan kelas teks UI reguler yang memakai `text-[11px]` / `text-xs` (`mobile-bottom-nav.tsx`, `OrdersListPage.tsx`, `VoidApprovalTab.tsx`, `settings.audit-logs.tsx`, `CustomersDirectory.tsx`, `service-recipe-editor.tsx`, dan komponen `ui/`) menjadi minimal `text-sm` (`14px`).
6. Ubah nama file route internal non-Inggris (`_app/produksi.tsx` -> `_app/production.tsx`, `_app/kurir.tsx` -> `_app/deliveries.tsx`) serta perbarui link navigasi terkait, lalu jalankan `tsr generate`.

## Acceptance Criteria

- [ ] `apps/web/.dev.vars.example`, `src/server/auth/*`, dan `src/routes/api.auth.*.ts` terhapus.
- [ ] Tidak ada barrel `index.ts` dan tidak ada fungsi internal `handle*` di `apps/web/src/`.
- [ ] Seluruh teks UI reguler berukuran minimal `14px` (`text-sm`).

## Verification

```bash
bun run lint && bun run lint:tw && bun run typecheck && bun run test -- apps/web/
```
