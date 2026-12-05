# Handoff Overview: Auth Proxy Stabilization and 2-Path Owner/Member Tenant Onboarding

- **Date**: 2026-12-05
- **Goal**: Finalize the local auth proxy and signup error copy fixes on a clean feature branch and implement the 2-path Owner/Member tenant onboarding architecture (`POST /organizations`, `public.organization_invitations`, invitation acceptance, and onboarding UI replacing the dead-end `NoOrganizationAccess` screen) so a single account can act as Owner and/or Member across organizations.

## Architecture & Shared Contracts

- **Neutral user registration:** All users register and sign in through the same `/signup` and `/login` routes (`auth.users` + `public.users`). No global "Owner" or "Member" account type exists on the user record.
- **Role per membership (`public.memberships`):** Tenant roles (`owner`, `admin`, and operational roles) live on `public.memberships` with `UNIQUE(organization_id, user_id)`, allowing one account to be `owner` in Organization A and `member` in Organization B simultaneously.
- **No silent auto-provision on `GET /me`:** Newly registered users start with zero rows in `memberships` and `active_organization_id = NULL`, and are routed to a 2-path onboarding screen (Create Organization as Owner vs Join Organization via pending invitation or invite token as Member) instead of the dead-end `NoOrganizationAccess` screen.
- **Invitations (`public.organization_invitations`):** Stores `id`, `organization_id`, `email`, `token_hash`, `role`, `invited_by`, `expires_at`, `accepted_at`, and `created_at` with tenant RLS policies.
- **Endpoints:** `POST /organizations`, `POST /organizations/:orgId/invitations`, `GET /me/invitations`, and `POST /invitations/accept`.
- **Auth proxy & copy:** `fetchApiUpstream()` falls back to `API_ORIGIN` / `http://localhost:3761` only when local Miniflare Service Binding returns `503 text/plain` (`Worker "..." not found.`); `503` classification requires JSON `code: 'config'` or a configuration message, and `/signup` + `/forgot-password` use context-appropriate error copy.

## ADR Impact Assessment

- `docs/adr/0011-owner-member-tenant-onboarding.md` scheduled in Wave 1 Task 02 (documents the 2-path Owner/Member onboarding model and `organization_invitations` contract; updates `docs/adr/README.md`).

## Official Docs Verified

- `https://supabase.com/docs/guides/auth/rate-limits` (verified `2026-12-05`): Built-in Supabase mailer is capped at 2 emails/hour (`429 over_email_send_rate_limit`) and restricted to team members.
- `https://supabase.com/docs/guides/auth/auth-smtp` (verified `2026-12-05`): Custom SMTP lifts built-in hourly limits and is required for production email confirmation.
- `https://developers.cloudflare.com/workers/vite-plugin/` (verified `2026-12-05`): `@cloudflare/vite-plugin` runs single-worker local Miniflare; sibling Worker Service Bindings fail locally with `503 text/plain` (`Worker "..." not found.`) when the API Worker runs in a separate `wrangler dev` process.

## Parallel Execution Plan

### Wave 1 (Start Immediately in Parallel)

- [ ] [01-finalize-auth-proxy-and-signup-copy.md](./01-finalize-auth-proxy-and-signup-copy.md) - Consolidate local Service Binding `503` fallback, `503` classification, and signup/forgot copy on a feature branch
- [ ] [02-adr-and-shared-onboarding-contracts.md](./02-adr-and-shared-onboarding-contracts.md) - Record ADR 0011 and freeze shared `zod/v4-mini` DTOs for organization creation and invitations
- [ ] [03-organization-invitations-migration.md](./03-organization-invitations-migration.md) - Add idempotent `0003_organization_invitations.sql` migration, RLS policies, Drizzle journal, and schema

### Wave 2 (After Wave 1)

- [ ] [04-api-organizations-and-invitations.md](./04-api-organizations-and-invitations.md) - Implement modular Drizzle repositories, Hono routes, and API tests for organizations and invitations (Depends on: `02`, `03`)
- [ ] [05-web-two-path-onboarding-and-org-switcher.md](./05-web-two-path-onboarding-and-org-switcher.md) - Replace `NoOrganizationAccess` with 2-path onboarding UI, `/invite/$token` flow, and Org Switcher creation action (Depends on: `01`, `02`)

### Wave 3 (After Wave 2)

- [ ] [06-staging-migration-uat-and-cleanup.md](./06-staging-migration-uat-and-cleanup.md) - Apply staging migration, run quality gate, verify Owner/Member/Dual-role flows in browser, and clean up test records (Depends on: `04`, `05`)

## Cross-Task Conflict & Semantic Audit

- **File Ownership:** Zero overlapping `Owned Files` within Wave 1 (Tasks 01, 02, 03), Wave 2 (Tasks 04, 05), and Wave 3 (Task 06), with zero circular dependencies.
- **Semantic & Shared-Contract Impact:** Wave 1 Task 02 freezes shared DTOs (`packages/shared/src/contracts.ts`) and ADR 0011 before Wave 2 API (Task 04) and Web (Task 05) depend on them. Wave 1 Task 03 defines `0003_organization_invitations.sql` and Drizzle schema before Task 04 implements repositories.
- **Validator & Intermediate-CI Safety:** Existing uncommitted edits in `apps/web/src/lib/{api,auth-client,login}*.ts` are cleanly owned by Task 01 on a dedicated feature branch; `0003_organization_invitations.sql` uses `IF NOT EXISTS` and `pg_policies` guards for idempotency.
- **Downstream Coverage:** Task 06 applies the migration to staging, runs the full quality gate, verifies Owner + Member + dual-role flows across Desktop, Tablet, and Mobile viewports, and removes test records.
