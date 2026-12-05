# Task 05: Build 2-Path Onboarding UI, Invite Route, and Org Switcher Action

- **Wave**: 2
- **Depends On**: Task 01, Task 02
- **Status**: Todo

## Objective

Replace the dead-end `NoOrganizationAccess` screen in `apps/web/src/components/auth/access.tsx` with a 2-path onboarding flow (Create Organization as Owner vs Accept Pending Invitation / Enter Invite Token as Member), add `/invite/$token` redirect/acceptance handling, and add "+ Buat Organisasi" to the Organization Switcher.

## Context & Constraints

- Unauthenticated visitors hitting `/invite/$token` must be redirected to `/login?redirect=/invite/$token` (or `/signup`) and returned to `/invite/$token` after signing in.
- Follow `tactile-design` and `ui-ux-standards` (14px minimum text, Zero CLS, honest loading/error states, Indonesian product copy matching the existing UI).
- After creating an organization or accepting an invitation, invalidate `/me` / profile queries so the dashboard loads immediately with the active organization.

## Owned Files

Only create or modify files listed here to keep parallel execution conflict-free:

- `apps/web/src/components/auth/access.tsx`
- `apps/web/src/components/layout/org-switcher.tsx`
- `apps/web/src/routes/invite.$token.tsx`
- `apps/web/src/lib/organizations.ts`

## Implementation Steps

1. Add API client helpers in `apps/web/src/lib/organizations.ts` for `createOrganization`, `listMyInvitations`, `createInvitation`, and `acceptInvitation`.
2. Replace `NoOrganizationAccess` in `apps/web/src/components/auth/access.tsx` with a 2-path onboarding view:
   - Path 1 (Owner): Form to create a new organization (`POST /organizations`).
   - Path 2 (Member): List of pending invitations for the signed-in email (`GET /me/invitations`) with one-click accept, plus an input to paste an invite token/code (`POST /invitations/accept`), alongside a secondary Sign Out action.
3. Add `apps/web/src/routes/invite.$token.tsx` to handle invite links for both unauthenticated (redirect to `/login` or `/signup` with `redirect`) and authenticated users (confirm & accept invitation).
4. Add a "+ Buat Organisasi" action/dialog in `apps/web/src/components/layout/org-switcher.tsx` so an existing Member can also create their own organization without leaving the app.

## Acceptance Criteria

- [ ] Users with zero memberships see the 2-path onboarding UI instead of a dead-end "Keluar" screen.
- [ ] Existing Members can create their own organization from the Organization Switcher and switch between organizations.
- [ ] Web typecheck, lint, and Tailwind class lint pass.

## Verification

```bash
bun run --filter '@babehwash-laundry-beta/web' typecheck && bun run lint && bun run lint:tw
```
