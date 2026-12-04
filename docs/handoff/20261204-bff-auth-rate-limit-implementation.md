# Handoff: BFF HttpOnly auth + rateLimit UX

**Issue:** [#26](https://github.com/babehwash-laundry/babehwash-laundry-beta/issues/26)  
**Branch:** `feat/bff-httponly-auth-rate-limit` (from `staging`)  
**Commits:** none yet (implementasi siap; commit dengan `Refs #26` saat diminta)

## What changed

- Ported template BFF (`apps/web/src/server/auth/**` + `/api/auth/*`); deleted `api.session` + client Supabase bridge.
- Cookies: `__Host-babehwash_access` / `babehwash_access`, refresh, PKCE; org `babehwash_laundry_beta_org`; legacy clear `babehwash_laundry_beta_session`.
- Browser HTTP via `getClientApiBaseUrl() = '/api'` + `credentials: 'same-origin'` (no Bearer in JS).
- `rateLimit` kind + copy _"Terlalu banyak percobaan. Coba lagi nanti."_; BFF `rateLimited()` returns `{ error: { code: 'rate_limited', message } }` + `Retry-After`.
- Login shows `?error=rate_limited` / `config`.
- ADR **0009** added; ADR **0002** superseded. Laundry ADR **0006** untouched.
- Dropped `@supabase/supabase-js` from `apps/web`. CI deploy syncs web Worker secrets.

## Evidence

- Server: `apps/web/src/server/auth/`, `apps/web/src/routes/api.auth.*.ts`
- Client: `lib/auth-client.ts`, `lib/login.ts`, `lib/session.ts`, `services/http.ts`
- Docs: `docs/adr/0009-bff-httponly-auth-session.md`, `apps/web/.dev.vars.example`
- Gates: `bun run test` (198), `bun run lint`, `bun run typecheck` — green

## Human checklist (still open)

1. Supabase Dashboard → Redirect URLs include `{WEB_ORIGIN}/api/auth/callback` (local `:3760` + staging/prod web origins).
2. Ensure web Worker secrets: `SUPABASE_URL` + `SUPABASE_PUBLISHABLE_KEY` (local: copy `apps/web/.dev.vars.example` → `.dev.vars`).
3. Optional: live smoke login/signup 429 copy after secrets + redirect URLs are set.
4. Commit / PR when ready (`Refs #26` in commits; `Closes #26` on staging PR).
