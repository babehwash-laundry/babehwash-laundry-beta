# Environment Setup SOP — Babehwash Laundry Beta

Panduan ini menjelaskan cara menyiapkan environment variable dan secret untuk **Local + Docker**, **Local + Remote Staging**, **Cloudflare Preview/Staging**, dan **Production** tanpa pernah memasukkan kredensial ke Git.

> **Penting — Supabase API Keys (2027 Ready):**
> Gunakan **Publishable Key (`sb_publishable_...`)** dari **Supabase Dashboard → Project Settings → API Keys → tab Publishable and secret API keys**. Legacy JWT keys (`anon` dan `service_role`) mulai dihentikan pada awal 2027 ([Migrating to new API keys](https://supabase.com/docs/guides/getting-started/migrating-to-new-api-keys)).
> Backend `apps/api` sudah bebas `service_role` key karena memakai **ES256 JWKS** (`SUPABASE_URL`) + PostgreSQL RLS.

---

## 0. Jalur Cepat (Direkomendasikan): CLI Setup Mandiri

Daripada mengedit file `.env` dan `wrangler.jsonc` satu per satu secara manual, jalankan CLI interaktif bawaan langsung di terminal Anda sendiri (password & token di-_mask_ dan tidak pernah masuk ke chat AI):

```bash
# Gate #1 — Setup lokal + Staging (env lokal, auto URL-encode DB password, Hyperdrive env.staging, R2 staging, + opsi push secret staging ke Worker & GitHub Actions)
bun run setup:staging

# Gate #2 — Setup Production (Hyperdrive top-level, Cloudflare Worker runtime secrets + GitHub Actions secrets/variables)
bun run setup:prod

# Verifikasi kesiapan lokal (read-only, tidak mencetak nilai secret)
bun run setup:check

# Setup GitHub SSH key (default / multi-akun), full-access `gh auth`, remote `origin`, dan proteksi branch `main` & `staging`
bun run setup:github
# (atau khusus menerapkan/update proteksi branch saja:)
bun run setup:github protect

# Setup Cloudflare Wrangler auth profile (multi-akun), bind ke direktori proyek, dan cek Account ID
bun run setup:cloudflare
```

Langkah manual di bawah tetap disediakan sebagai referensi/fallback apabila Anda ingin mengatur salah satu bagian lewat dashboard.

---

## 1. Ringkasan File Environment Lokal

File lokal berikut sudah masuk `.gitignore` dan **tidak boleh di-commit**:

| File                  | Dipakai Oleh                           | Sumber Template         |
| :-------------------- | :------------------------------------- | :---------------------- |
| `apps/web/.env.local` | Vite / TanStack Start (`dev:web`)      | `apps/web/.env.example` |
| `apps/api/.dev.vars`  | Cloudflare `wrangler dev` (`dev:api`)  | `apps/api/.env.example` |
| `apps/api/.env.local` | `drizzle-kit`, `db:migrate`, `db:seed` | `apps/api/.env.example` |

---

## 2. Mode A — Local + Remote Staging (Direkomendasikan)

Mode ini menjalankan frontend (`localhost:3760`) dan API (`localhost:3761`) di laptop sambil terhubung ke Supabase Staging agar verifikasi CRUD, Auth, dan RLS langsung nyata.

### Langkah 1: Salin template environment

```bash
cp apps/web/.env.example apps/web/.env.local
cp apps/api/.env.example apps/api/.dev.vars
cp apps/api/.env.example apps/api/.env.local
```

### Langkah 2: Isi env web (client + BFF server-only)

- **Client (`apps/web/.env.local`):** Jangan taruh `VITE_SUPABASE_*`. Browser memakai same-origin `/api` (BFF proxy).
- **BFF server-only:** `SUPABASE_URL` + `SUPABASE_PUBLISHABLE_KEY` di `apps/web/.dev.vars` (lihat `.dev.vars.example`). **NEVER** prefix `VITE_`.
- **Redirect URLs:** sertakan `http://localhost:3760/api/auth/callback` (dan origin staging/prod yang sama pola `/api/auth/callback`).
- **Docs resmi:** [Supabase API Keys](https://supabase.com/docs/guides/api/api-keys)

```env
# apps/web/.env.local
VITE_API_URL=http://localhost:3761

# apps/web/.dev.vars (NOT VITE_*)
SUPABASE_URL=https://hplixysclbyrqltilplo.supabase.co
SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
```

### Langkah 3: Isi `apps/api/.dev.vars` dan `apps/api/.env.local`

- **Jalur Dashboard:** Buka proyek Staging di Supabase → klik tombol **Connect** (bar atas) → tab **Connection String** → pilih **Method: Session pooler** (port `5432`, kompatibel IPv4 untuk lokal & Hyperdrive).
- **Penting (Region Host):** Salin **seluruh URI** dari tombol **Connect** karena host region (misalnya `aws-0-ap-southeast-1.pooler.supabase.com` vs `aws-1-ap-southeast-1.pooler.supabase.com`) dapat berbeda per proyek.
- **Penting (URL-Encode Password):** Jika password database mengandung karakter khusus (`@`, `#`, `%`, `?`, `/`, `:`, `&`), encode dulu lewat terminal agar URI valid (jangan kirim password ke chat):
  ```bash
  node -e 'console.log(encodeURIComponent("PASTE_PASSWORD_DISINI"))'
  ```
  Jika lupa password database, reset lewat **Project Settings → Database → Reset database password**.
- **Docs resmi:** [Connecting to your Supabase Postgres database](https://supabase.com/docs/guides/database/connecting-to-postgres)

Pastikan isi `apps/api/.dev.vars` dan `apps/api/.env.local` sama:

```env
ENVIRONMENT=staging
SUPABASE_URL=https://hplixysclbyrqltilplo.supabase.co
DATABASE_URL=postgresql://postgres.hplixysclbyrqltilplo:<URL_ENCODED_PASSWORD>@<POOLER_HOST>:5432/postgres
CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE=postgresql://postgres.hplixysclbyrqltilplo:<URL_ENCODED_PASSWORD>@<POOLER_HOST>:5432/postgres
WEB_ORIGIN=http://localhost:3760,http://127.0.0.1:3760
```

### Langkah 4: Jalankan lokal

```bash
bun run dev
```

---

## 3. Mode B — Local + Docker (Supabase CLI)

Cocok untuk eksperimen offline atau testing terisolasi:

1. Jalankan Supabase lokal (`supabase start`, port default di template `:3762` API / `:3763` DB).
2. Jalankan `supabase status` untuk melihat **Publishable key** lokal.
3. Aktifkan blok `MODE 1: Local + Docker` di `apps/web/.env.local`, `apps/api/.dev.vars`, dan `apps/api/.env.local`.
4. Terapkan migrasi database lokal lalu jalankan server dan verifikasi di `http://localhost:3760`:
   ```bash
   bun run db:migrate
   bun run dev
   ```

---

## 4. Cloudflare Workers (Hyperdrive & Runtime Secrets)

Jangan pernah menaruh `DATABASE_URL`, token API pihak ketiga, atau secret lainnya di `wrangler.jsonc`.

### A. Membuat Cloudflare Hyperdrive Configuration ID

- **Via Dashboard:** Buka **Cloudflare Dashboard → Storage & Databases → Hyperdrive → Create configuration** → tempel connection string **Session Pooler (`:5432`)** Supabase → simpan → salin **Configuration ID** ke `apps/api/wrangler.jsonc` (`REPLACE_WITH_HYPERDRIVE_ID`).
- **Via CLI (alternatif):**
  ```bash
  wrangler --profile <profile> hyperdrive create babehwash-laundry-beta-db \
    --connection-string="postgresql://postgres.<PROJECT_REF>:<URL_ENCODED_PASSWORD>@<POOLER_HOST>:5432/postgres"
  ```
- **Langkah lanjutan & verifikasi:** Setelah ID ditempel di `apps/api/wrangler.jsonc`, commit perubahan `wrangler.jsonc` dan jalankan `bun run build` untuk memastikan konfigurasi valid sebelum deploy.
- **Docs resmi:** [Cloudflare Hyperdrive — Get Started](https://developers.cloudflare.com/hyperdrive/get-started/)

### B. Menambahkan Runtime Secrets pada Worker API

- **Via Dashboard:** **Cloudflare Dashboard → Workers & Pages → `babehwash-laundry-beta-api` → Settings → Variables and Secrets → Add (Type: Secret)**.
- **Via CLI:**
  ```bash
  wrangler --profile <profile> secret put SUPABASE_URL --cwd apps/api
  wrangler --profile <profile> secret put DATABASE_URL --cwd apps/api
  ```
  _(Tambahkan secret integrasi lain seperti API token WhatsApp/email dengan pola yang sama.)_
- **Langkah lanjutan & verifikasi:** Pastikan semua secret tercatat dengan:
  ```bash
  wrangler --profile <profile> secret list --cwd apps/api
  ```
  Setelah seluruh secret terpasang dan CI hijau, buka/merge PR `staging` → `main` untuk memicu production deploy otomatis (atau jalankan deploy sesuai workflow repo).
- **Docs resmi:** [Cloudflare Workers Secrets](https://developers.cloudflare.com/workers/configuration/secrets/)

---

## 5. GitHub Actions CI/CD Secrets & Variables

- **Jalur Dashboard:** Buka **GitHub Repository → Settings → Secrets and variables → Actions** (tab **Secrets** dan tab **Variables**).
- **Docs resmi:** [Using secrets in GitHub Actions](https://docs.github.com/en/actions/security-for-github-actions/security-guides/using-secrets-in-github-actions)

### Repository Secrets (Wajib untuk Production Deploy `main`)

| Secret                          | Cara Mendapatkan                                                                                                                                                                                                                                                                                                                                                                       |
| :------------------------------ | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `CLOUDFLARE_API_TOKEN`          | **Cloudflare Dashboard → Manage Account → Account API Tokens → Create Token** (template _Edit Cloudflare Workers_; deploy Worker baru pertama kali butuh scope account/product-level Admin, dan custom domain/route butuh `Zone → Workers Routes: Write`). Lihat [Cloudflare Account API Tokens](https://developers.cloudflare.com/fundamentals/api/get-started/account-owned-tokens/) |
| `CLOUDFLARE_ACCOUNT_ID`         | **Cloudflare Dashboard → Workers & Pages → Overview** (panel kanan **Account ID**)                                                                                                                                                                                                                                                                                                     |
| `PROD_SUPABASE_URL`             | **Supabase Production → Project Settings → API Keys → Project URL**                                                                                                                                                                                                                                                                                                                    |
| `PROD_SUPABASE_PUBLISHABLE_KEY` | **Supabase Production → Project Settings → API Keys → Publishable key (`sb_publishable_...`)**                                                                                                                                                                                                                                                                                         |
| `PROD_MIGRATE_DATABASE_URL`     | **Supabase Production → Connect → Session pooler (`:5432`)** (password sudah di-URL-encode)                                                                                                                                                                                                                                                                                            |

### Repository Secrets & Variables (Opsional untuk Staging Deploy `staging`)

| Nama                               | Jenis    | Keterangan                                                                                                 |
| :--------------------------------- | :------- | :--------------------------------------------------------------------------------------------------------- |
| `STAGING_SUPABASE_URL`             | Secret   | URL Supabase Staging — synced to **API** (JWKS) + **web BFF** via `wrangler secret put` (not `VITE_`)      |
| `STAGING_SUPABASE_PUBLISHABLE_KEY` | Secret   | Publishable key for **web BFF only** (`sb_publishable_...`; fallback `PREVIEW_SUPABASE_PUBLISHABLE_KEY`)   |
| `STAGING_MIGRATE_DATABASE_URL`     | Secret   | **Supabase Staging → Connect → Session pooler (`:5432`)** (wajib jika `ENABLE_DB_MIGRATE=true`)            |
| `STAGING_VITE_API_URL`             | Variable | URL API Staging (opsional, default `/api` via Service Binding)                                             |
| `ENABLE_DB_MIGRATE`                | Variable | Isi `'true'` untuk mewajibkan migrasi Drizzle pra-deploy di `deploy-staging.yml` dan `deploy.yml`          |

### Repository Secrets & Variables (Opsional untuk PR Preview)

| Nama                               | Jenis    | Keterangan                                              |
| :--------------------------------- | :------- | :------------------------------------------------------ |
| `PREVIEW_SUPABASE_PUBLISHABLE_KEY` | Secret   | Publishable key (`sb_publishable_...`) Supabase Staging |
| `PREVIEW_VITE_SUPABASE_URL`        | Variable | URL Supabase Staging                                    |
| `PREVIEW_VITE_API_URL`             | Variable | URL API Preview/Staging                                 |
| `PROD_VITE_API_URL`                | Variable | URL API Production (default `/api` via Service Binding) |
