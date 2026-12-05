# Babehwash Laundry Beta

Fullstack web application built on **React 19 + TanStack Start + Hono + Drizzle ORM + Cloudflare Workers (Hyperdrive + R2) + Supabase (Auth & PostgreSQL) + Tailwind CSS v4 + shadcn/ui**.

## Getting Started (Local Development)

Choose one of two local modes:

### Mode A: Local + Remote Staging (Recommended)

Connects your local web (`http://localhost:3760`) and API (`http://localhost:3761`) servers directly to Supabase Staging so auth, CRUD, and RLS behave like production:

```bash
bun run setup:staging
bun run setup:check
bun run dev
```

### Mode B: Local + Docker (Offline)

Runs a local Supabase stack via Docker:

```bash
supabase start
bun run db:migrate
bun run dev
```

### Environment & Locale

- **Secrets live in `apps/api/.dev.vars`** locally and in `wrangler secret put` on `apps/api` for staging/production. Supabase keys are read server-side by the API BFF only; the browser and `apps/web` never receive them, so there are no `VITE_SUPABASE_*` variables or `apps/web/.dev.vars`.
- **`apps/web/.env.local`** holds only non-secret Vite variables such as `VITE_APP_LOCALE` (`id-ID` default) and `VITE_APP_TIMEZONE` (`Asia/Jakarta` default). `apps/api` uses `APP_LOCALE`, `APP_TIMEZONE`, and `OAUTH_GOOGLE_ENABLED`. User-facing copy and locale helpers live in `@babehwash-laundry-beta/shared`.

For manual environment variable details, production setup, and Cloudflare/GitHub CLI configuration, see [docs/ENVIRONMENT_SETUP.md](./docs/ENVIRONMENT_SETUP.md).

## Available Commands

| Command                    | Purpose                                                                                    |
| :------------------------- | :----------------------------------------------------------------------------------------- |
| `bun run dev`              | Start web (`:3760`) and API (`:3761`) servers in parallel                                  |
| `bun run dev:web`          | Start only the TanStack Start web app                                                      |
| `bun run dev:api`          | Start only the Hono Cloudflare Worker API                                                  |
| `bun run build`            | Build all workspaces (`web` + `api` dry-run)                                               |
| `bun run lint`             | Run `oxlint` across the repository                                                         |
| `bun run lint:tw`          | Run Tailwind utility class checks                                                          |
| `bun run lint:docs`        | Validate documentation links, ADR index, and style rules                                   |
| `bun run format:check`     | Verify Prettier formatting                                                                 |
| `bun install`              | Install dependencies and enable `.githooks/pre-commit` (Prettier on staged files)          |
| `bun run typecheck`        | Generate TanStack routes and run `tsc --noEmit`                                            |
| `bun run test`             | Run Vitest unit tests (isolated via in-memory repository)                                  |
| `bun run test:e2e`         | Run Playwright smoke E2E tests (run `bunx playwright install chromium` once first)         |
| `bun run db:generate`      | Generate Drizzle SQL migrations from schema changes                                        |
| `bun run db:migrate`       | Apply pending Drizzle migrations to the configured database                                |
| `bun run db:seed`          | Run the database seed script                                                               |
| `bun run setup:staging`    | Interactive setup for local env, `env.staging` Hyperdrive/R2, and optional staging secrets |
| `bun run setup:prod`       | Configure Cloudflare Worker and GitHub Actions production secrets                          |
| `bun run setup:check`      | Read-only check of local environment readiness                                             |
| `bun run setup:github`     | Configure GitHub SSH, remote, and `main`/`staging` branch protection                       |
| `bun run setup:cloudflare` | Configure Wrangler multi-account auth profile                                              |

## Included Features & Patterns

- **Authentication & Recovery:** `/login`, `/signup`, `/forgot-password`, and `/reset-password` backed by Supabase Auth (`ES256` JWKS) and a same-origin BFF on `apps/api` with `HttpOnly` cookies (`babehwash_access`, `babehwash_refresh`, `babehwash_laundry_beta_org`); the client keeps only non-secret session metadata.
- **Multi-Tenant Organizations & RBAC:** Six operational roles (`owner`, `admin`, `cashier`, `washer`, `courier`, `viewer`) enforced with PostgreSQL Row-Level Security (RLS).
- **User & Profile Management:** Owner-only user CRUD (`/settings/users`), profile editing with 15 WebP preset avatars + custom R2 avatar uploads (`/profile`), and paginated audit logs (`/settings/audit-logs`).
- **Global Error Boundary & Feedback:** Root `errorComponent`, Legend State `Toaster`, and centralized locale/timezone configuration (`packages/shared/src/locale.ts`).
- **API Production Hardening:** `secureHeaders()`, `requestId()`, structured JSON logging, optional Cloudflare rate limiting, `/health` + `/health/ready` readiness probe, provider-agnostic `Mailer`, and Cloudflare Cron `scheduled()` entry point.
- **R2 Storage & WebP Compression:** Client-side and server-side (`@cf-wasm/photon`) lossy WebP compression.

## Documentation

- [Environment Setup SOP](./docs/ENVIRONMENT_SETUP.md) — Local, Staging, Cloudflare, GitHub, and Production configuration
- [Architecture Overview](./docs/ARCHITECTURE.md) — Runtime boundaries, API-owned Auth BFF, and shared contracts
- [Troubleshooting Guide](./docs/TROUBLESHOOTING.md) — Common fixes for CORS, localhost cookies, Hyperdrive caching, and RLS
- [Architecture Decision Records (ADR)](./docs/adr/README.md) — Baseline decisions and template for recording new architectural choices
