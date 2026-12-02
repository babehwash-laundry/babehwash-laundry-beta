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

**Symptoms:** SSR renders an unauthenticated state or redirects to `/login` even though the browser is signed in, or `POST /api/auth/session` appears to succeed without persisting the cookie.

**Causes & Fixes:**

- **Host mismatch (`localhost` vs `127.0.0.1`):** Browsers treat `localhost` and `127.0.0.1` as different cookie hosts. Open both the web app and `VITE_API_URL` consistently on `localhost` (recommended: `http://localhost:3760` and `http://localhost:3761`).
- **`Secure` cookie flag on HTTP:** Production Workers set `Secure` cookies over HTTPS. Ensure `ENVIRONMENT=development` or `ENVIRONMENT=staging` in `apps/api/.dev.vars` when running locally over HTTP.
- **Stale session snapshot:** After switching Supabase projects or user accounts, clear browser cookies and `sessionStorage` for `localhost:3760`.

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

1. **Token validity & JWKS:** Verify `SUPABASE_URL` in `apps/api/.dev.vars` matches `VITE_SUPABASE_URL` in `apps/web/.env.local` so the `ES256` JWKS endpoint matches the issued JWT.
2. **Organization context:** Multi-tenant endpoints require an active organization membership (`owner`, `admin`, or `viewer`) and a matching `organizationId` / `x-organization-id` header.
3. **Scoped transaction helper:** Ensure repository methods run inside the API's RLS-aware transaction wrapper so `request.jwt.claims` and `role` are set before queries execute.
