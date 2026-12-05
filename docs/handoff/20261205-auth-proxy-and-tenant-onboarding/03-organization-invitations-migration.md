# Task 03: Add `organization_invitations` Migration and Drizzle Schema

- **Wave**: 1
- **Depends On**: None
- **Status**: Todo

## Objective

Create the idempotent SQL migration `apps/api/drizzle/0003_organization_invitations.sql` with RLS policies, register it in `apps/api/drizzle/meta/_journal.json`, and define the corresponding Drizzle table in `apps/api/src/db/schema.ts`.

## Context & Constraints

- Highest existing migration in `apps/api/drizzle/` is `0002_laundry_mvp.sql`, so the next migration is `0003_organization_invitations.sql`.
- Make DDL idempotent (`CREATE TABLE IF NOT EXISTS`, `CREATE INDEX IF NOT EXISTS`, `pg_policies` guards) so re-runs and fresh-DB `db:migrate` both succeed.
- Store only `token_hash` (never plaintext invite tokens) in `public.organization_invitations`.

## Owned Files

Only create or modify files listed here to keep parallel execution conflict-free:

- `apps/api/drizzle/0003_organization_invitations.sql`
- `apps/api/drizzle/meta/_journal.json`
- `apps/api/src/db/schema.ts`

## Implementation Steps

1. Write `apps/api/drizzle/0003_organization_invitations.sql` creating `public.organization_invitations` (`id`, `organization_id`, `email`, `token_hash`, `role`, `invited_by`, `expires_at`, `accepted_at`, `created_at`), unique/lookup indexes on `token_hash`, `(organization_id, email)`, and `email`, plus RLS policies allowing org owners/admins to manage org invitations and authenticated invitees to read their own pending invitations by email.
2. Register `0003_organization_invitations` in `apps/api/drizzle/meta/_journal.json`.
3. Add the `organizationInvitations` Drizzle table definition and relations to `apps/api/src/db/schema.ts`.

## Acceptance Criteria

- [ ] `0003_organization_invitations.sql` is idempotent and enforces RLS on `public.organization_invitations`.
- [ ] `meta/_journal.json` includes `0003_organization_invitations` in sequence.
- [ ] `apps/api/src/db/schema.ts` matches the SQL columns and passes API typecheck.

## Verification

```bash
bun run --filter '@babehwash-laundry-beta/api' typecheck
```
