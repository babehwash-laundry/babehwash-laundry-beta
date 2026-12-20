# Task 06: Apply Staging Migration, Verify E2E Flows, and Clean Up

- **Wave**: 3
- **Depends On**: Task 04, Task 05
- **Status**: Done

## Objective

Apply `0003_organization_invitations.sql` to staging via `supabase-babehwash-laundry-beta-stg` MCP, run the full quality gate, verify Owner, Member, and dual-role flows in a live browser, and clean up staging test records.

## Context & Constraints

- Run pre-flight API/DB readiness (`setup:check` and `GET http://localhost:3760/api/auth/session`) before opening the browser.
- Use the `browser` subagent (`flash` model) for real UI interactions across Desktop and Mobile viewports.
- Clean up any test organizations, memberships, and invitations created in staging after verification.

## Owned Files

Only create or modify files listed here to keep parallel execution conflict-free:

- None (verification and staging UAT task)

## Implementation Steps

1. Apply `apps/api/drizzle/0003_organization_invitations.sql` to staging using `supabase-babehwash-laundry-beta-stg` MCP (`apply_migration`).
2. Run the full quality gate locally: `format:check`, `lint`, `lint:tw`, `lint:docs`, `typecheck`, `test`, and `build`.
3. Verify pre-flight readiness (`bun run setup:check` and `curl -sSf http://localhost:3760/api/auth/session`).
4. Run live browser UAT via the `browser` subagent covering:
   - User A signs up -> creates Organization A (Owner) -> lands on dashboard.
   - User A invites User B -> User B signs up -> accepts invitation (Member) -> lands on Organization A dashboard.
   - User B creates Organization B via Org Switcher -> switches between Organization A (Member) and Organization B (Owner).
5. Remove test records from staging database.

## Acceptance Criteria

- [x] Staging database has `public.organization_invitations` applied with RLS enabled.
- [x] All quality gate checks pass with zero errors (`oxlint` passes with 0 errors and 32 pre-existing warnings).
- [x] Owner, Member, and dual-role switching flows succeed in live browser UAT and test data is cleaned up.

## Verification

```bash
bun run format:check && bun run lint && bun run lint:tw && bun run typecheck && bun run test && bun run build
```
