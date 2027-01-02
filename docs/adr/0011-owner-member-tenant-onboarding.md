# 0011: Onboarding Tenant 2 Jalur Owner/Member dan Undangan Organisasi

- **Status**: Accepted
- **Date**: 2026-12-05

## Context

Registrasi pengguna pada `/signup` dan `/login` bersifat netral di `auth.users` dan `public.users`, tanpa membedakan jenis akun pemilik atau staf. Sesuai keputusan [ADR 0001](./0001-auth-es256-jwks-and-rls.md) dan [ADR 0010](./0010-api-worker-auth-bff.md), endpoint `GET /me` tidak melakukan pembuatan organisasi secara diam-diam. Akibatnya, pengguna baru yang belum memiliki baris di `public.memberships` dan masih berstatus `active_organization_id = NULL` terhenti pada layar `NoOrganizationAccess` yang hanya menyediakan tombol keluar.

Di sisi lain, operasional laundry menuntut fleksibilitas lintas organisasi. Satu akun email yang sama perlu dapat mendirikan dan memiliki organisasi A sebagai `owner`, sekaligus bergabung sebagai `admin` atau peran operasional (`cashier`, `workshop`, `courier`, `viewer`) di organisasi B melalui undangan.

## Decision

1. **Registrasi Netral dan Peran Per Keanggotaan**: `auth.users` dan `public.users` tetap netral tanpa kolom tipe akun global. Seluruh peran tenant (`owner`, `admin`, `cashier`, `workshop`, `courier`, `viewer`) melekat pada `public.memberships` dengan batasan unik `(organization_id, user_id)`. Satu pengguna dapat memiliki peran berbeda di banyak organisasi secara bersamaan.
2. **Tanpa Auto-Provision Diam-Diam pada `GET /me`**: `GET /me` tetap read-only terhadap keanggotaan dan `active_organization_id`. Pengguna dengan nol keanggotaan diarahkan ke antarmuka onboarding 2 jalur yang menggantikan layar buntu `NoOrganizationAccess`.
3. **Pembuatan Organisasi Mandiri (`POST /organizations`)**: Setiap pengguna terautentikasi dapat membuat organisasi baru. Operasi ini membuat baris organisasi, menyisipkan keanggotaan dengan peran `owner`, mengisi `active_organization_id` ke organisasi baru tersebut, mencatat audit log, dan menginvalidasi cache principal. Aksi pembuatan organisasi juga tersedia di pengalih organisasi agar pengguna yang sudah menjadi anggota di organisasi lain tetap dapat membuat organisasinya sendiri.
4. **Undangan Tenant via `public.organization_invitations`**: Undangan disimpan pada tabel `public.organization_invitations` (`id`, `organization_id`, `email`, `token_hash`, `role`, `invited_by`, `expires_at`, `accepted_at`, `created_at`) dengan RLS PostgreSQL. Hanya `owner` dan `admin` organisasi yang dapat membuat atau mengelola undangan organisasi tersebut, sedangkan pengguna terautentikasi dapat membaca undangan tertunda yang sesuai dengan email akunnya. Database hanya menyimpan `token_hash` (bukan token mentah), sementara token undangan mentah hanya dikembalikan sekali saat pembuatan undangan.
5. **Penerimaan Undangan dan Rute `/invite/$token`**: Pengguna dapat menerima undangan melalui `GET /me/invitations` menggunakan `invitationId`, atau lewat `POST /invitations/accept` menggunakan token undangan (termasuk dari `/invite/$token`). Pengunjung `/invite/$token` yang belum masuk diarahkan ke `/login` atau `/signup` dengan parameter `redirect` lalu dikembalikan ke `/invite/$token` setelah autentikasi. Penerimaan undangan memvalidasi status kedaluwarsa, `accepted_at IS NULL`, serta kecocokan email pengguna terautentikasi, lalu menambahkan baris `public.memberships`, memperbarui `active_organization_id`, dan menginvalidasi cache principal.
6. **Kontrak DTO Bersama**: Kontrak `zod/v4-mini` untuk pembuatan organisasi dan undangan (`CreateOrganizationInputSchema`, `CreateOrganizationResponseSchema`, `CreateInvitationInputSchema`, `InvitationSummarySchema`, `AcceptInvitationInputSchema`, dan `AcceptInvitationResponseSchema`) dibekukan di `packages/shared/src/contracts.ts` sebagai acuan tunggal `apps/api` dan `apps/web`.
7. **Status Penyiapan Awal (`setup_state`) dan Seeding Atomik Pasca-Onboarding**: Organisasi baru menyimpan status seeding pada kolom nullable `public.organizations.setup_state` (`jsonb`). Organisasi lama tetap bernilai `NULL` (`needsSetup: false`) dan tidak pernah di-backfill secara diam-diam. `createOrganization` hanya menginisialisasi `setup_state` dengan langkah wajib tertunda (`discounts`) tanpa memasukkan data seed di dalam transaksi pembuatan organisasi. `GET /me` tetap read-only dan hanya menambahkan `setupPending: true` jika organisasi aktif memiliki langkah tertunda. Langkah seeding dijalankan secara idempoten per langkah melalui `POST /organizations/:organizationId/setup/steps/:stepId` dengan kunci baris `SELECT ... FOR UPDATE`, batch insert, serta audit log di dalam satu transaksi database.

## Alternatives Considered

- **Membuat Organisasi Otomatis saat Signup atau `GET /me`**: Ditolak karena pengguna yang mendaftar untuk menerima undangan staf akan menghasilkan organisasi kosong yang tidak terpakai dan tetap harus keluar atau berpindah tenant.
- **Menyimpan Tipe Akun Global (`owner` vs `member`) pada `public.users`**: Ditolak karena menutup kemungkinan satu akun berperan sebagai `owner` di satu organisasi dan anggota di organisasi lain, sekaligus menggandakan alur pendaftaran.
- **Menyimpan Token Undangan dalam Bentuk Plaintext**: Ditolak karena eksposur data tabel atau backup akan membuka akses bergabung ke tenant; penggunaan `token_hash` memastikan token hanya valid bagi pemegang tautan atau kode undangan asli.

## Consequences

### Positif

- Satu akun pengguna mendukung onboarding Owner, onboarding Member, dan perpindahan antar-organisasi dengan peran berbeda.
- Pengguna baru tidak lagi menemui layar buntu setelah signup dan dapat langsung memilih membuat organisasi atau menerima undangan.
- Batas keamanan tenant tetap ditegakkan oleh RLS PostgreSQL tanpa `service_role`, dan token undangan tidak pernah tersimpan dalam bentuk plaintext.

### Negatif / Trade-off

- Memerlukan migrasi tabel `public.organization_invitations`, kebijakan RLS berbasis email JWT, serta pemeliharaan cache invalidation setiap kali keanggotaan berubah.
- Token undangan mentah hanya tersedia pada respons saat undangan dibuat, sehingga owner harus membagikan tautan atau token pada saat pembuatan atau membuat undangan baru bila token hilang.
