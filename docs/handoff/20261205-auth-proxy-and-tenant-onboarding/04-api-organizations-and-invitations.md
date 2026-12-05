# Task 04: Implement API Routes and Repositories for Organizations and Invitations

- **Wave**: 2
- **Depends On**: Task 02, Task 03
- **Status**: Todo

## Objective

Implement modular Drizzle repositories, Hono routes, memory repository support, and unit tests for `POST /organizations`, `POST /organizations/:orgId/invitations`, `GET /me/invitations`, and `POST /invitations/accept`.

## Context & Constraints

- Follow the repository's modular Drizzle pattern (`apps/api/src/repositories/<domain>/`) and `AppRepository` interface in `apps/api/src/db/types.ts`.
- Invalidate principal cache (`invalidatePrincipalCache`) after creating an organization or accepting an invitation so `GET /me` and subsequent requests immediately reflect the new membership and `active_organization_id`.
- Hash invitation tokens before querying or storing `token_hash`, and reject expired or already-accepted invitations with explicit 4xx errors.

## Owned Files

Only create or modify files listed here to keep parallel execution conflict-free:

- `apps/api/src/repositories/organizations/`
- `apps/api/src/repositories/invitations/`
- `apps/api/src/routes/organizations.ts`
- `apps/api/src/routes/invitations.ts`
- `apps/api/src/routes/onboarding.test.ts`
- `apps/api/src/app.ts`
- `apps/api/src/db/types.ts`
- `apps/api/src/db/drizzle-repository.ts`
- `apps/api/src/db/memory-repository.ts`

## Implementation Steps

1. Implement `createOrganization` (inserts organization, `owner` membership, sets `active_organization_id`, logs audit entry) under `apps/api/src/repositories/organizations/`.
2. Implement invitation repository functions (`createInvitation`, `listPendingInvitationsByEmail`, `acceptInvitation`) under `apps/api/src/repositories/invitations/`.
3. Wire `AppRepository` methods in `types.ts`, `drizzle-repository.ts`, and `memory-repository.ts`.
4. Implement Hono routes in `organizations.ts` (`POST /organizations`), `invitations.ts` (`POST /organizations/:orgId/invitations`, `GET /me/invitations`, `POST /invitations/accept`), and mount them in `apps/api/src/app.ts`.
5. Add unit tests in `apps/api/src/routes/onboarding.test.ts` covering: Owner creating a new org, Owner inviting a Member, Member accepting an invite, and one account holding Owner in Org A and Member in Org B.

## Acceptance Criteria

- [ ] All four endpoints validate inputs against Task 02 DTOs and enforce RBAC/RLS boundaries.
- [ ] Accepting an invitation or creating an organization invalidates principal cache and updates `active_organization_id` cleanly.
- [ ] `onboarding.test.ts` and `@babehwash-laundry-beta/api` typecheck pass.

## Verification

```bash
bun run test apps/api/src/routes/onboarding.test.ts && bun run --filter '@babehwash-laundry-beta/api' typecheck
```
