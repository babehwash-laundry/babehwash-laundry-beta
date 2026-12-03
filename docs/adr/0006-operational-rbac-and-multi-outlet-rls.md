# 0006: RBAC operasional enam peran dan isolasi multi-outlet via RLS

- **Status**: Accepted
- **Date**: 2026-12-02

## Context

Babehwash Laundry beroperasi multi-outlet dengan peran lapangan (kasir, workshop, kurir) di samping owner/admin/viewer. Isolasi data harus tetap ditegakkan di PostgreSQL RLS tanpa `service_role`, dan keanggotaan perlu menautkan staf ke outlet tertentu tanpa mematahkan model organisasi yang sudah ada.

## Decision

1. Perluas enum `public.app_role` menjadi `owner`, `admin`, `cashier`, `workshop`, `courier`, `viewer` secara idempoten.
2. Tambahkan kolom `memberships.outlet_id` (nullable, `REFERENCES public.outlets(id) ON DELETE SET NULL`). `owner`/`admin` boleh `NULL` (lintas outlet); peran operasional sebaiknya terikat satu outlet.
3. Tetap memakai helper RLS `public.is_org_member(organization_id)` dan `public.has_org_role(...)` dari ADR 0001. Kebijakan tabel domain laundry memfilter lewat `organization_id` membership; filter outlet diterapkan di lapisan API untuk scope operasional.
4. Runtime API tidak pernah memakai `service_role`. Mutasi sensitif (master data, approve void, audit) dibatasi role `owner`/`admin`.

## Alternatives Considered

- **Satu role generik + permission flags**: Lebih fleksibel tetapi memperumit RLS dan guard UI untuk MVP operasional.
- **Tabel assignment outlet terpisah many-to-many**: Over-engineering untuk staf yang biasanya terikat satu outlet pada fase MVP.
- **Filter outlet hanya di aplikasi tanpa kolom membership**: Mudah dilupakan dan sulit diaudit.

## Consequences

### Positif

- Kontrak role selaras antara JWT principal, shared Zod, Drizzle, dan UI shell.
- Outlet scope dapat dibaca dari `/me` tanpa query tambahan yang berat.
- Blast radius tetap dibatasi RLS organisasi tanpa secret database bypass.

### Negatif / Trade-off

- Enum PostgreSQL hanya bisa ditambah; menghapus nilai lama membutuhkan migrasi expand-and-contract terpisah.
- Staf multi-outlet membutuhkan beberapa membership atau perluasan skema di rilis berikutnya.
