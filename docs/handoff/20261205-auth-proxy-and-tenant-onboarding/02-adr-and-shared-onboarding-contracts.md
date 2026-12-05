# Task 02: Record ADR 0011 and Freeze Shared Onboarding Contracts

- **Wave**: 1
- **Depends On**: None
- **Status**: Todo

## Objective

Record `docs/adr/0011-owner-member-tenant-onboarding.md` for the 2-path Owner/Member tenant onboarding architecture and freeze shared `zod/v4-mini` DTOs for organization creation and organization invitations in `packages/shared/src/contracts.ts`.

## Context & Constraints

- Highest existing ADR in `docs/adr/` is `0010-api-worker-auth-bff.md`, so this ADR is `0011`.
- Use `zod/v4-mini` (never `zod` v3 APIs) and follow existing contract naming conventions in `packages/shared/src/contracts.ts`.
- Freeze these DTOs in Wave 1 so Wave 2 API (Task 04) and Web (Task 05) can implement against them in parallel.

## Owned Files

Only create or modify files listed here to keep parallel execution conflict-free:

- `docs/adr/0011-owner-member-tenant-onboarding.md`
- `docs/adr/README.md`
- `packages/shared/src/contracts.ts`

## Implementation Steps

1. Create `docs/adr/0011-owner-member-tenant-onboarding.md` documenting neutral user signup, per-membership roles (`owner` in Org A + `member` in Org B on one account), `public.organization_invitations`, and the 2-path onboarding UI replacing `NoOrganizationAccess`.
2. Register ADR 0011 in `docs/adr/README.md`.
3. Add frozen `zod/v4-mini` schemas and DTO types to `packages/shared/src/contracts.ts` for:
   - `CreateOrganizationInputSchema` / `CreateOrganizationResponseSchema`
   - `CreateInvitationInputSchema` / `InvitationSummarySchema`
   - `AcceptInvitationInputSchema` / `AcceptInvitationResponseSchema`

## Acceptance Criteria

- [ ] `docs/adr/0011-owner-member-tenant-onboarding.md` and `docs/adr/README.md` are complete.
- [ ] All new onboarding and invitation DTOs use `zod/v4-mini` and export inferred TypeScript types.
- [ ] Shared package typecheck and tests pass.

## Verification

```bash
bun run --filter '@babehwash-laundry-beta/shared' typecheck && bun run test packages/shared/
```
