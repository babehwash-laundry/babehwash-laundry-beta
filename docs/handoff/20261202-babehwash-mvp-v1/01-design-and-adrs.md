# Task 01: Design Identity (`DESIGN.md`) and Architecture Decision Records

- **Wave**: 1
- **Depends On**: None
- **Status**: Todo

## Objective

Menetapkan identitas visual **Babehwash Laundry** di `DESIGN.md` serta mencatat tiga keputusan arsitektur inti (`ADR 0006`–`0008`) di `docs/adr/` agar seluruh implementasi UI, keamanan multi-outlet, integrasi Fonnte/printer, dan mutasi stok mengikuti standar yang konsisten.

## Context & Constraints

- Gunakan preset `shadcn/ui` baseline `b3Z4MR346a` dengan penyesuaian palet brand laundry segar dan bersih:
  - Light canvas `#F8FAFC`, Pure White `#FFFFFF`; Dark canvas `#0F172A`, surface `#1E293B`.
  - Primary Accent: Fresh Cerulean `#0284C7`; Secondary Tint: Soft Mist Cyan `#E0F2FE`.
  - Semantik: Emerald (Lunas/Selesai), Amber (DP/Void Pending/Stok Menipis), Sky (Produksi/Kurir), Rose (Void/Gagal).
  - Tipografi: body text `>= 14px`, `tabular-nums` untuk nominal IDR, berat KG, dan kode SKU/Order.
- Terapkan prinsip `tactile-design` (surface bertingkat, press feedback, kontras WCAG AA, touch target `>= 44px` untuk mobile Kasir/Workshop/Kurir).
- Ikuti format template pada `docs/adr/0000-template.md` dan perbarui tabel indeks di `docs/adr/README.md`.
- **Penomoran ADR**: `0005` sudah dipakai untuk isolasi staging Cloudflare/CI. ADR laundry memakai nomor bebas berikutnya `0006`–`0008`.

## Owned Files

Only create or modify files listed here to keep parallel execution conflict-free:

- `DESIGN.md`
- `docs/adr/0006-operational-rbac-and-multi-outlet-rls.md`
- `docs/adr/0007-fonnte-whatsapp-and-dual-mode-thermal-printing.md`
- `docs/adr/0008-idempotent-inventory-deduction-ledger.md`
- `docs/adr/README.md`

## Implementation Steps

1. Buat `DESIGN.md` di root repo berisi palet warna (Light/Dark), hierarki surface, tipografi (`tabular-nums`), aturan komponen taktil, dan ergonomi per role.
2. Buat `docs/adr/0006-operational-rbac-and-multi-outlet-rls.md` yang mendokumentasikan perluasan `app_role` (`owner`, `admin`, `cashier`, `workshop`, `courier`, `viewer`) serta kolom `outlet_id` nullable pada `memberships` dengan penegakan RLS tanpa `service_role`.
3. Buat `docs/adr/0007-fonnte-whatsapp-and-dual-mode-thermal-printing.md` untuk pengiriman WA Fonnte server-side (`notification_logs`) dan dual-mode thermal printing client-side (Web Bluetooth ESC/POS + CSS `@media print` 58/80mm).
4. Buat `docs/adr/0008-idempotent-inventory-deduction-ledger.md` untuk deduksi stok otomatis berbasis `service_inventory_usages` dengan kunci idempoten dan pembalikan stok `void_reversal`.
5. Daftarkan ADR `0006`–`0008` ke tabel indeks `docs/adr/README.md`.

## Acceptance Criteria

- [ ] `DESIGN.md` ada di root repo dan mencakup palet, tipografi, surface hierarchy, dan ergonomi per role.
- [ ] ADR `0006`, `0007`, dan `0008` mengikuti struktur `0000-template.md` dan terdaftar di `docs/adr/README.md`.
- [ ] Seluruh dokumen lolos pemeriksaan Prettier dan aturan penulisan natural.

## Verification

```bash
bunx prettier --check DESIGN.md docs/adr/
```
