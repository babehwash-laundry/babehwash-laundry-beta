# Environment Setup SOP — Babehwash Laundry Beta

Panduan ini menjelaskan cara menyiapkan environment variable dan secret untuk **Local + Docker**, **Local + Remote Staging**, **Cloudflare Preview/Staging**, dan **Production** tanpa pernah memasukkan kredensial ke Git.

> **Penting (Supabase API Keys 2027 Ready):**
> Gunakan **Publishable Key (`sb_publishable_...`)** dari **Supabase Dashboard -> Project Settings -> API Keys -> tab Publishable and secret API keys**. Legacy JWT keys (`anon` dan `service_role`) mulai dihentikan pada awal 2027 ([Migrating to new API keys](https://supabase.com/docs/guides/getting-started/migrating-to-new-api-keys)).
> Backend `apps/api` sudah bebas `service_role` key karena memakai **ES256 JWKS** (`SUPABASE_URL`) + PostgreSQL RLS (`withRlsContext`).
> **BFF auth (ADR 0010):** `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `APP_LOCALE`, dan `OAUTH_GOOGLE_ENABLED` hanya disimpan di **server API worker (`apps/api`)** — bukan di `apps/web` maupun `VITE_*`. Frontend tidak pernah membundle kunci Supabase ke client bundle.

---

## 0. Jalur Cepat (Direkomendasikan): CLI Setup Mandiri

Daripada mengedit file `.env` dan `wrangler.jsonc` satu per satu secara manual, jalankan CLI interaktif bawaan langsung di terminal Anda sendiri (password & token di-_mask_ dan tidak pernah masuk ke chat AI):

> **Catatan Password Database:** Saat diminta password oleh `setup:staging` atau `setup:prod`, masukkan **password mentah** (belum di-URL-encode). Anda bisa menempel URI Session Pooler dari Supabase apa adanya beserta `[YOUR-PASSWORD]` atau `[YOUR-DATABASE-PASSWORD]`. CLI akan men-URL-encode karakter khusus secara otomatis.

```bash
# Gate #1: Setup lokal + Staging (env lokal, auto URL-encode DB password, Hyperdrive + wrangler.jsonc env.staging, R2 staging/prod, serta opsi push GitHub Actions & Worker staging secrets)
bun run setup:staging

# Gate #2: Setup Production (Cloudflare Worker runtime secrets + GitHub Actions secrets/variables, termasuk PROD_MIGRATE_DATABASE_URL)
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

## 1. Matriks Penempatan `.dev.vars` vs `.env.local`

File lokal berikut sudah masuk `.gitignore` dan **tidak boleh di-commit**. Pisahkan secret runtime Worker (`.dev.vars`) dari variabel build/CLI (`.env.local`) sesuai tabel berikut:

| File                  | Dipakai Oleh                                                 | Variabel yang Ditempatkan di Sini                                                                                                                                                                                                                                                 | Sumber Template         |
| :-------------------- | :----------------------------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :---------------------- |
| `apps/web/.env.local` | Vite client build / browser-safe env                         | `VITE_APP_LOCALE` (`id-ID` default), `VITE_APP_TIMEZONE` (`Asia/Jakarta` default), opsional `VITE_API_URL` fallback lintas-origin. **Jangan** taruh `SUPABASE_PUBLISHABLE_KEY` atau secret di sini                                                                                | `apps/web/.env.example` |
| `apps/api/.dev.vars`  | API Worker runtime (`wrangler dev`) & integrasi pihak ketiga | `ENVIRONMENT`, `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `DATABASE_URL`, `CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE`, `WEB_ORIGIN`, `APP_LOCALE`, `APP_TIMEZONE`, `OAUTH_GOOGLE_ENABLED`, serta secret API pihak ketiga (`RESEND_API_KEY`, `FONNTE_TOKEN`, dll.) | `apps/api/.env.example` |
| `apps/api/.env.local` | CLI `drizzle-kit`, `db:migrate`, `db:seed`, dan E2E runner   | `DATABASE_URL`, `SUPABASE_URL`, `ENVIRONMENT`, `CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE` (tidak perlu secret API pihak ketiga kecuali dipakai saat seed/E2E)                                                                                                     | `apps/api/.env.example` |

> **Aturan Cepat:** Semua secret runtime Worker (kunci Supabase Auth BFF & JWKS, URL database Hyperdrive lokal, dan API key pihak ketiga) masuk ke **`apps/api/.dev.vars`** untuk lokal dan `wrangler secret put --cwd apps/api` untuk staging/production. `apps/web` tidak memakai `.dev.vars` ataupun secret Supabase. `.env.local` di `apps/api` hanya dibaca oleh skrip CLI (`drizzle-kit`, seed, E2E), sedangkan `.env.local` di `apps/web` hanya untuk variabel Vite non-secret (`VITE_APP_LOCALE`, `VITE_APP_TIMEZONE`).

---

## 2. Mode A — Local + Remote Staging (Direkomendasikan)

Mode ini menjalankan frontend (`localhost:3760`) dan API (`localhost:3761`) di laptop sambil terhubung ke Supabase Staging agar verifikasi CRUD, Auth, dan RLS langsung nyata.

### Langkah 1: Salin template environment

```bash
cp apps/web/.env.example apps/web/.env.local
cp apps/api/.env.example apps/api/.dev.vars
cp apps/api/.env.example apps/api/.env.local
```

### Langkah 2: Isi `apps/web/.env.local` (client non-secret only)

- **Client (`apps/web/.env.local`):** Jangan taruh kunci Supabase di file ini. Browser memakai same-origin `/api` (proxy ke `apps/api`). Atur `VITE_APP_LOCALE=id-ID` dan `VITE_APP_TIMEZONE=Asia/Jakarta`, serta `VITE_API_URL` hanya bila butuh fallback lintas-origin.

```env
# apps/web/.env.local (client non-secret only)
VITE_APP_LOCALE=id-ID
VITE_APP_TIMEZONE=Asia/Jakarta
# Prefer same-origin /api; optional fallback:
# VITE_API_URL=http://localhost:3761
```

### Langkah 3: Isi `apps/api/.dev.vars` dan `apps/api/.env.local`

- **Auth BFF & JWKS (`apps/api/.dev.vars`):** Buka proyek Staging di Supabase -> **Project Settings -> API Keys** -> salin **Project URL** (`SUPABASE_URL`) dan **Publishable key (`sb_publishable_...`)** (`SUPABASE_PUBLISHABLE_KEY`) ke `apps/api/.dev.vars` (bukan ke `apps/web` atau bundle Vite). Set `OAUTH_GOOGLE_ENABLED=true` hanya jika tombol login Google di `/login` ingin diaktifkan.
  _(Agent juga dapat mengisi otomatis via MCP `supabase-babehwash-laundry-beta-stg` -> `get_project_url` & `get_publishable_keys`.)_
- **Docs resmi:** [Supabase API Keys](https://supabase.com/docs/guides/api/api-keys)
- **Database Session Pooler (`apps/api/.dev.vars` & `.env.local`):** Buka proyek Staging di Supabase -> klik tombol **Connect** (bar atas) -> tab **Connection String** -> pilih **Method: Session pooler** (port `5432`, kompatibel IPv4 untuk lokal & Hyperdrive).
- **Penting (Region Host):** Salin **seluruh URI** dari tombol **Connect** karena host region (misalnya `aws-0-ap-southeast-1.pooler.supabase.com` vs `aws-1-ap-southeast-1.pooler.supabase.com`) dapat berbeda per proyek.
- **Penting (URL-Encode Password):** Jika password database mengandung karakter khusus (`@`, `#`, `%`, `?`, `/`, `:`, `&`), encode dulu lewat terminal agar URI valid (jangan kirim password ke chat):
  ```bash
  node -e 'console.log(encodeURIComponent("PASTE_PASSWORD_DISINI"))'
  ```
  Jika lupa password database, reset lewat **Project Settings -> Database -> Reset database password**.
- **Docs resmi:** [Connecting to your Supabase Postgres database](https://supabase.com/docs/guides/database/connecting-to-postgres)

Pastikan konfigurasi dasar di `apps/api/.dev.vars` dan `apps/api/.env.local` selaras (tambahkan secret pihak ketiga hanya di `apps/api/.dev.vars`):

```env
ENVIRONMENT=staging
SUPABASE_URL=https://hplixysclbyrqltilplo.supabase.co
SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
DATABASE_URL=postgresql://postgres.hplixysclbyrqltilplo:<URL_ENCODED_PASSWORD>@<POOLER_HOST>:5432/postgres
CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE=postgresql://postgres.hplixysclbyrqltilplo:<URL_ENCODED_PASSWORD>@<POOLER_HOST>:5432/postgres
WEB_ORIGIN=http://localhost:3760,http://127.0.0.1:3760
APP_LOCALE=id-ID
APP_TIMEZONE=Asia/Jakarta
# Opt-in Google OAuth button on /login (default hidden):
# OAUTH_GOOGLE_ENABLED=true
```

### Langkah 4: Atur Supabase Auth URL Configuration (Staging)

- **Jalur Dashboard:** Buka proyek Staging di Supabase -> **Authentication -> URL Configuration**, lalu atur sesuai port web lokal di `apps/web/vite.config.ts` (`3760`, bukan `:5173`):
  - **Site URL:** `http://localhost:3760`
  - **Redirect URLs:** wajib sertakan callback BFF `http://localhost:3760/api/auth/callback` (plus wildcard `http://localhost:3760/**` bila dipakai; tambahkan `http://127.0.0.1:3760/api/auth/callback` atau URL Cloudflare Preview/Staging dengan pola `/api/auth/callback`)
- Pastikan provider **Email** aktif di **Authentication -> Sign In / Providers**. Untuk OAuth Google, aktifkan provider di Supabase, daftarkan redirect BFF yang sama, dan set `OAUTH_GOOGLE_ENABLED=true` pada API worker (`apps/api/.dev.vars` atau secret Worker).
- **Docs resmi:** [Supabase Auth Redirect URLs](https://supabase.com/docs/guides/auth/redirect-urls)

### Langkah 5: Jalankan lokal

```bash
bun run dev
```

---

## 3. Mode B — Local + Docker (Supabase CLI)

Cocok untuk eksperimen offline atau testing terisolasi:

1. Jalankan Supabase lokal (`supabase start`, port default di template `:3762` API / `:3763` DB).
2. Jalankan `supabase status` untuk melihat **Publishable key** lokal, lalu pasang ke **`apps/api/.dev.vars`** (`SUPABASE_URL` + `SUPABASE_PUBLISHABLE_KEY`).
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

- **Via Dashboard:** Buka **Cloudflare Dashboard -> Storage & Databases -> Hyperdrive -> Create configuration** -> tempel connection string **Session Pooler (`:5432`)** Supabase -> simpan -> salin **Configuration ID** ke `apps/api/wrangler.jsonc` (`REPLACE_WITH_HYPERDRIVE_ID`).
- **Via CLI (alternatif):**
  ```bash
  wrangler --profile <profile> hyperdrive create babehwash-laundry-beta-db \
    --connection-string="postgresql://postgres.<PROJECT_REF>:<URL_ENCODED_PASSWORD>@<POOLER_HOST>:5432/postgres" \
    --caching-disabled
  ```
- **Langkah lanjutan & verifikasi:** Setelah ID ditempel di `apps/api/wrangler.jsonc`, commit perubahan `wrangler.jsonc` dan jalankan `bun run build` untuk memastikan konfigurasi valid sebelum deploy.
- **Docs resmi:** [Cloudflare Hyperdrive: Get Started](https://developers.cloudflare.com/hyperdrive/get-started/)

### B. Menambahkan Runtime Secrets pada Worker API

- **Via Dashboard:** **Cloudflare Dashboard -> Workers & Pages -> `babehwash-laundry-beta-api` -> Settings -> Variables and Secrets -> Add (Type: Secret)**.
- **Via CLI (API: Auth BFF + JWKS + DB):**
  ```bash
  wrangler --profile <profile> secret put SUPABASE_URL --cwd apps/api
  wrangler --profile <profile> secret put SUPABASE_PUBLISHABLE_KEY --cwd apps/api
  wrangler --profile <profile> secret put DATABASE_URL --cwd apps/api
  ```
  _(`apps/web` tidak memerlukan secret Supabase ataupun `apps/web/.dev.vars`. Jangan membundle kunci Supabase ke build Vite. Tambahkan secret integrasi pihak ketiga seperti `RESEND_API_KEY` atau `FONNTE_TOKEN` pada `apps/api` dengan pola yang sama.)_
- **Langkah lanjutan & verifikasi:** Pastikan semua secret tercatat dengan:
  ```bash
  wrangler --profile <profile> secret list --cwd apps/api
  ```
  Setelah seluruh secret terpasang dan CI hijau, buka/merge PR `staging` -> `main` untuk memicu production deploy otomatis (atau jalankan deploy sesuai workflow repo).
- **Docs resmi:** [Cloudflare Workers Secrets](https://developers.cloudflare.com/workers/configuration/secrets/)

---

## 5. GitHub Actions CI/CD Secrets & Variables

- **Jalur Dashboard:** Buka **GitHub Repository -> Settings -> Secrets and variables -> Actions** (tab **Secrets** dan tab **Variables**).
- **Docs resmi:** [Using secrets in GitHub Actions](https://docs.github.com/en/actions/security-for-github-actions/security-guides/using-secrets-in-github-actions)

### Repository Secrets (Wajib untuk Production Deploy `main`)

| Secret                          | Cara Mendapatkan                                                                                                                                                                                                                                                                                                                                                                                            |
| :------------------------------ | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `CLOUDFLARE_API_TOKEN`          | **Cloudflare Dashboard -> Manage Account -> Account API Tokens -> Create Token** (template _Edit Cloudflare Workers_, [docs resmi](https://developers.cloudflare.com/fundamentals/api/get-started/account-owned-tokens/)). Untuk deploy Worker baru pertama kali, gunakan scope account atau product-level Admin. Jika deploy mengubah route/custom domain, tambahkan izin `Zone -> Workers Routes: Write`. |
| `CLOUDFLARE_ACCOUNT_ID`         | **Cloudflare Dashboard -> Workers & Pages -> Overview** (panel kanan **Account ID**)                                                                                                                                                                                                                                                                                                                        |
| `PROD_SUPABASE_URL`             | **Supabase Production -> Project Settings -> API Keys -> Project URL** (diinjeksikan ke **API Worker `apps/api`**, bukan `apps/web` atau `VITE_` build)                                                                                                                                                                                                                                                     |
| `PROD_SUPABASE_PUBLISHABLE_KEY` | **Supabase Production -> Project Settings -> API Keys -> Publishable key (`sb_publishable_...`)** sebagai **API Worker secret only** (`apps/api`); jangan dimasukkan ke `apps/web` atau bundle Vite client                                                                                                                                                                                                  |
| `PROD_MIGRATE_DATABASE_URL`     | **Supabase Production -> Connect -> Session pooler (`:5432`)** (password sudah di-URL-encode)                                                                                                                                                                                                                                                                                                               |

### Repository Secrets & Variables (Opsional untuk Staging Deploy `staging`)

| Nama                               | Jenis    | Keterangan                                                                                                       |
| :--------------------------------- | :------- | :--------------------------------------------------------------------------------------------------------------- |
| `STAGING_SUPABASE_URL`             | Secret   | URL Supabase Staging untuk API Worker (`apps/api` Auth BFF + JWKS, khusus runtime server Worker)                 |
| `STAGING_SUPABASE_PUBLISHABLE_KEY` | Secret   | Publishable key (`sb_publishable_...`) untuk **API Worker (`apps/api`)** (fallback preview secrets bila dipakai) |
| `STAGING_MIGRATE_DATABASE_URL`     | Secret   | URI Session Pooler (`:5432`) Supabase Staging (wajib jika `ENABLE_DB_MIGRATE` bernilai `'true'`)                 |
| `STAGING_VITE_API_URL`             | Variable | URL API Staging (opsional; browser default `/api` via Service Binding)                                           |
| `ENABLE_DB_MIGRATE`                | Variable | Isi `'true'` untuk mewajibkan migrasi Drizzle pra-deploy pada workflow staging/production                        |

### Repository Secrets & Variables (Opsional untuk PR Preview)

| Nama                               | Jenis           | Keterangan                                                                                                                                               |
| :--------------------------------- | :-------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `PREVIEW_SUPABASE_PUBLISHABLE_KEY` | Secret          | Publishable key Staging untuk **API Worker (`apps/api`)** runtime                                                                                        |
| `PREVIEW_SUPABASE_URL`             | Secret/Variable | URL Supabase Staging untuk **API Worker (`apps/api`)**                                                                                                   |
| `PREVIEW_VITE_API_URL`             | Variable        | URL API Preview/Staging (opsional; prefer same-origin `/api`)                                                                                            |
| `PROD_VITE_API_URL`                | Variable        | URL API Production (default `/api` via Service Binding)                                                                                                  |
| `RELEASE_PLEASE_TOKEN`             | Secret          | Fine-grained PAT (`Contents` & `Pull requests` R/W) agar PR `release-please` dan `sync-main-to-staging` langsung memicu `CI` tanpa blokir `GITHUB_TOKEN` |

> **CI invariant (ADR 0010):** Jangan pernah menyuntikkan kunci Supabase ke `apps/web` atau variabel build Vite client. Workflow `deploy-staging.yml` / `deploy.yml` menyuntikkan `SUPABASE_URL` + `SUPABASE_PUBLISHABLE_KEY` hanya ke **API Worker (`apps/api`)** lewat `wrangler secret bulk` **setelah** `wrangler deploy`. Preview PR memakai secret runtime staging Worker yang sama tanpa masuk ke bundle Vite.

---

## 6. Integrasi Pihak Ketiga (Third-Party APIs)

`setup:staging` hanya mengurus konfigurasi Supabase, Cloudflare Hyperdrive, dan R2. Jika aplikasi Anda menambahkan layanan pihak ketiga (email, WhatsApp, pembayaran, atau webhook), ikuti pola berikut:

- **Lokal / Staging (`apps/api/.dev.vars`):** Jalankan `bun run setup:staging` terlebih dahulu agar `apps/api/.dev.vars` terbentuk, lalu tambahkan secret pihak ketiga secara manual di bagian bawah file tersebut. File `apps/api/.env.local` hanya dipakai Drizzle CLI sehingga tidak perlu diisi token pihak ketiga kecuali dibutuhkan saat migrasi/seed.
- **Konvensi `.env.example` & `setup:check`:**
  - Baris aktif (`NAMA_VAR=`) berarti **wajib** dan otomatis diperiksa oleh `bun run setup:check` (tanpa mencetak nilainya).
  - Baris komentar (`# NAMA_VAR=`) berarti **opsional** karena layanan memakai fallback aman (misalnya console/dry-run pada `RESEND_API_KEY` dan `FONNTE_TOKEN`).
- **Production Worker:** Pasang setiap secret pihak ketiga langsung ke Cloudflare Worker melalui `wrangler --profile <profile> secret put <NAMA_VAR> --cwd apps/api`. Ikuti dokumentasi resmi masing-masing provider untuk pemisahan kunci sandbox/live, verifikasi domain, atau validasi signature webhook.
