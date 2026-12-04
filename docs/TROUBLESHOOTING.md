# Troubleshooting

Common issues across local development, staging, and production deployments. For initial setup steps, see [Environment Setup](./ENVIRONMENT_SETUP.md) and [Architecture](./ARCHITECTURE.md).

## 1. CORS Errors (`Access-Control-Allow-Origin` / Preflight Failures)

**Symptoms:** Browser requests to `apps/api` fail with CORS errors or blocked `OPTIONS` preflight responses.

**Cause:** Because authenticated requests use `credentials: 'include'` and `Authorization` headers, the API cannot use a wildcard `*` origin. `WEB_ORIGIN` must list the exact origin(s).

**Fix:**

1. Check `WEB_ORIGIN` in `apps/api/.dev.vars` (local) or Cloudflare Worker variables (staging/production).
2. Include all active frontend origins as a comma-separated list without trailing slashes, for example:
   `WEB_ORIGIN=http://localhost:3760,http://127.0.0.1:3760`
3. Restart `wrangler dev` after editing `apps/api/.dev.vars`.

## 2. Session Cookie Issues on `localhost`

**Symptoms:** SSR renders an unauthenticated state or redirects to `/login` even though login appeared to succeed, or `POST /api/auth/login` / `GET /api/auth/session` does not show HttpOnly cookies in DevTools.

**Causes & Fixes:**

- **Wrong auth surface:** Login must go through same-origin `/api/auth/*` on the web worker. The browser must not call `*.supabase.co/auth` or hold tokens in `localStorage`.
- **Missing BFF secrets:** `apps/web/.dev.vars` (local) or wrangler secrets must include `SUPABASE_URL` + `SUPABASE_PUBLISHABLE_KEY` (not `VITE_SUPABASE_*`).
- **Host mismatch (`localhost` vs `127.0.0.1`):** Open the app consistently on `http://localhost:3760`.
- **OAuth / email callback:** Confirm Supabase Redirect URLs include `http://localhost:3760/api/auth/callback`.
- **Stale session snapshot:** Clear browser cookies and `sessionStorage` for `localhost:3760` after switching projects.
- **Email rate limit (429):** Supabase default email quota (~2/hour). UI should show _"Terlalu banyak percobaan. Coba lagi nanti."_ — not a generic login failure.

## 3. Cloudflare Hyperdrive Cache & Connection Errors

**Symptoms:**

- Queries return stale rows right after a write or RLS policy change.
- Drizzle or `postgres-js` fails with prepared-statement errors (`prepared statement "..." already exists` or `does not exist`).
- Local API fails to connect to Supabase.

**Fixes:**

- **Disable query caching for RLS-scoped reads:** Hyperdrive caching is unsafe for per-user RLS queries unless explicitly partitioned. Keep Hyperdrive query caching disabled on the Hyperdrive config.
- **Use Session Pooler port `5432` (not `6543`):** Supabase Transaction Pooler (`:6543`) breaks prepared statements used by Drizzle. Use Session Pooler (`:5432`) in both `DATABASE_URL` and `CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE`.
- **URL-encode special characters in DB passwords:** Characters like `@`, `#`, `/`, or `?` in the database password break URI parsing. Re-run `setup:staging` or encode the password with `encodeURIComponent(...)`.

## 4. PostgreSQL RLS Denials (`403` or Empty Query Results)

**Symptoms:** Authenticated API calls return `403 Forbidden`, empty arrays, or `new row violates row-level security policy`.

**Checks:**

1. **Token validity & JWKS:** Verify `SUPABASE_URL` on the **API** worker matches `SUPABASE_URL` on the **web** BFF (server-only / wrangler secrets). There must be **no** client `VITE_SUPABASE_*`.
2. **Organization context:** Multi-tenant endpoints require an active organization membership (`owner`, `admin`, or `viewer`) and a matching `organizationId` / `x-organization-id` header.
3. **Scoped transaction helper:** Ensure repository methods run inside the API's RLS-aware transaction wrapper so `request.jwt.claims` and `role` are set before queries execute.
