# Task 04: Web Adaptive Shell, Theme Tokens, and Role Access Guard

- **Wave**: 1
- **Depends On**: None
- **Status**: Done

## Objective

Mengadaptasi tema warna Babehwash Laundry pada CSS tokens dan membangun shell navigasi adaptif (desktop `sidebar-07` untuk Owner/Admin, serta mobile bottom-nav dengan thumb-zone CTA untuk Kasir, Workshop, dan Kurir) beserta guard akses untuk 6 role.

## Context & Constraints

- Pertahankan preset `shadcn/ui` `b3Z4MR346a` dan sesuaikan variabel warna di `apps/web/src/styles/app.css` agar selaras dengan `DESIGN.md` (Fresh Cerulean `#0284C7`, Soft Mist Cyan `#E0F2FE`, light/dark surface tokens, `tabular-nums` helper).
- Di viewport desktop (`>= md`), `owner` dan `admin` menggunakan `AppSidebar` (`sidebar-07`) lengkap dengan menu Core Data (`/master/*`), Transaksi (`/orders`), Pelanggan (`/customers`), POS (`/pos`), Produksi (`/produksi`), Kurir (`/kurir`), dan Pengaturan.
- Di viewport mobile (`< md`) atau untuk role operasional (`cashier`, `workshop`, `courier`), tampilkan `MobileBottomNav` dengan tombol sentuh minimal `44x44px` dan tombol tengah **Scan QR** khusus untuk role `workshop`.
- Pastikan tidak ada CLS (Cumulative Layout Shift) saat transisi shell dan ikuti aturan `tactile-design` + `antislop`.

## Owned Files

Only create or modify files listed here to keep parallel execution conflict-free:

- `apps/web/src/styles/app.css`
- `apps/web/src/components/layout/app-logo.tsx`
- `apps/web/src/components/layout/app-shell.tsx`
- `apps/web/src/components/layout/app-sidebar.tsx`
- `apps/web/src/components/layout/mobile-bottom-nav.tsx`
- `apps/web/src/lib/access.ts`
- `apps/web/src/components/auth/access.tsx`

## Implementation Steps

1. Perbarui `apps/web/src/styles/app.css` dengan token warna Babehwash Laundry (light & dark mode), kelas utilitas print thermal (`@media print`), dan styling tactile surface.
2. Perbarui `app-logo.tsx` dengan identitas Babehwash Laundry.
3. Buat `mobile-bottom-nav.tsx` dengan daftar menu dinamis per role (`cashier`, `workshop`, `courier`, `owner`/`admin`) serta tombol aksi cepat di thumb-zone.
4. Perbarui `app-sidebar.tsx` dan `app-shell.tsx` agar merender navigasi sesuai role dan ukuran viewport secara bersih tanpa overflow horizontal.
5. Perbarui `apps/web/src/lib/access.ts` dan `apps/web/src/components/auth/access.tsx` untuk mendukung pengecekan akses berbasis 6 role (`owner`, `admin`, `cashier`, `workshop`, `courier`, `viewer`) dan `outletId`.

## Acceptance Criteria

- [ ] `AppShell` menampilkan `sidebar-07` untuk Owner/Admin di desktop dan `MobileBottomNav` untuk mobile/role operasional.
- [ ] Semua tombol navigasi mobile memiliki area sentuh minimal `44px`.
- [ ] Guard akses di `access.ts` dan `access.tsx` mengenali 6 role tanpa error TypeScript.

## Verification

```bash
bun run lint && bun run lint:tw && bun run typecheck
```
