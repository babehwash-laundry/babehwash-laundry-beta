# Architecture

This project runs a split Cloudflare Workers architecture backed by Supabase Auth, Supabase PostgreSQL with Row-Level Security (RLS), and Cloudflare R2 for private media storage.

## Request & Data Flow

```mermaid
flowchart LR
  Browser["Browser (React 19)"] -->|"SSR + HttpOnly Cookie"| Web["TanStack Start SSR / Cookie Bridge"]
  Browser -->|"Bearer JWT + API calls"| Api["Hono API Worker"]
  Web -->|"Forwarded Cookie / Session"| Api
  Api -->|"ES256 JWKS Verify"| Auth["Supabase Auth"]
  Api -->|"Pooled SQL (Drizzle)"| Hyperdrive["Cloudflare Hyperdrive"]
  Hyperdrive -->|"Session Pooler :5432"| Pg["Supabase Postgres (RLS)"]
  Api -->|"Private WebP Objects"| R2["Cloudflare R2"]
```

## Runtime Layers

- **Web (`apps/web`):** React 19 and TanStack Start deployed as a Cloudflare Worker (local dev on `:3760`). Auth BFF holds access/refresh in HttpOnly cookies; browser calls same-origin `/api/...` and the proxy injects Bearer to the API worker.
- **API (`apps/api`):** Hono on Cloudflare Workers (local dev on `:3761`). Validates inputs with `zod/v4-mini`, verifies Supabase JWTs via `ES256` JWKS (never `service_role`), and delegates data access to modular Drizzle repositories with in-memory implementations for unit tests.
- **Shared (`packages/shared`):** Shared Zod schemas, laundry RBAC (six roles), and environment-driven locale/timezone helpers (`@babehwash-laundry-beta/shared/locale`).

## Auth BFF (HttpOnly Session)

1. The browser signs in through same-origin `/api/auth/*` (web BFF). Tokens never enter JavaScript; only public session metadata is returned.
2. Access/refresh live in HttpOnly cookies (`babehwash_access` / `__Host-babehwash_access`, refresh, PKCE). Legacy `babehwash_laundry_beta_session` is cleared on logout.
3. Same-origin `/api/$` proxy reads the access cookie (refreshing when near expiry or on upstream 401), injects `Authorization: Bearer`, and strips `Cookie` before the API worker.
4. Every database query executes inside a scoped PostgreSQL transaction that sets `request.jwt.claims` and `role`, enforcing RLS policies per user and organization. See [ADR 0009](./adr/0009-bff-httponly-auth-session.md).

## Database & Storage

- **Hyperdrive + Drizzle:** Production and staging API workers connect to Supabase Session Pooler (`:5432`) through Cloudflare Hyperdrive. Local development uses `CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE`.
- **Cloudflare R2:** Uploads are compressed to lossy WebP on the client and validated/stored in a private R2 bucket.

## Related Docs & ADRs

- [Environment Setup](./ENVIRONMENT_SETUP.md)
- [Troubleshooting Guide](./TROUBLESHOOTING.md)
- [ADR Index](./adr/README.md)
- [ADR 0001 — ES256 JWKS & PostgreSQL RLS](./adr/0001-auth-es256-jwks-and-rls.md)
- [ADR 0002 — SSR HttpOnly Cookie Bridge](./adr/0002-ssr-httponly-cookie-bridge.md) (superseded by 0009)
- [ADR 0003 — Hyperdrive & Drizzle Modular Repositories](./adr/0003-hyperdrive-drizzle-modular-repos.md)
- [ADR 0004 — R2 WebP Compression Pipeline](./adr/0004-r2-webp-compression-pipeline.md)
- [ADR 0009 — BFF HttpOnly Auth Session](./adr/0009-bff-httponly-auth-session.md)
