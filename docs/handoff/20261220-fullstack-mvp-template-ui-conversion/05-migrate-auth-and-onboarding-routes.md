# Task 05: Migrate Auth, Root, and Onboarding Routes

- **Wave**: 2
- **Depends On**: Task 01, Task 02, Task 03 (contract)
- **Status**: Todo

## Objective

Replace every `asChild` usage with `render={<... />}` and replace hardcoded `rounded-[...]` corner radii with `base-lyra` theme radius tokens across the root, `_app`, dashboard index, auth, onboarding, and invitation routes without altering auth or redirect logic.

## Context & Constraints

- Contract from Task 03: `Button` (and other migrated primitives) accept `render={<Link ... />}` instead of `asChild`.
- Do NOT change any `beforeLoad` redirect guard, session restore, login/signup validation, or invitation acceptance logic.
- Leave `apps/web/src/routes/_app/settings.users.tsx` and other domain routes untouched unless they fail typecheck (they contain no `asChild` or hardcoded `rounded-[...]`).

## Owned Files

Only create or modify files listed here to keep parallel execution conflict-free:

- `apps/web/src/routes/__root.tsx`
- `apps/web/src/routes/_app.tsx`
- `apps/web/src/routes/_app/index.tsx`
- `apps/web/src/routes/login.tsx`
- `apps/web/src/routes/signup.tsx`
- `apps/web/src/routes/forgot-password.tsx`
- `apps/web/src/routes/reset-password.tsx`
- `apps/web/src/routes/onboarding.tsx`
- `apps/web/src/routes/invite.$token.tsx`

## Implementation Steps

1. Replace all `asChild` call sites in `_app/index.tsx`, `onboarding.tsx`, and `invite.$token.tsx` with `render={<Link ... />}`.
2. Replace hardcoded arbitrary radius utilities (for example, `rounded-[28px]`) in all 9 owned route files with `base-lyra` radius tokens (`rounded-xl`, `rounded-2xl`, `rounded-lg`) so `--radius: 0rem` takes effect uniformly.
3. Verify auth page cards, standalone `/onboarding` top bar, and `/invite/$token` card maintain clean spacing and readability in both Light and Dark modes.

## Acceptance Criteria

- [ ] Zero occurrences of `asChild` remain in the 9 owned route files.
- [ ] Zero hardcoded `rounded-[...]` arbitrary radii remain in the 9 owned route files.
- [ ] All auth, `/onboarding`, and `/invite/$token` redirect and session guards remain functionally identical.

## Verification

```bash
grep -n "asChild\|rounded-\[" apps/web/src/routes/__root.tsx apps/web/src/routes/_app.tsx apps/web/src/routes/_app/index.tsx apps/web/src/routes/login.tsx apps/web/src/routes/signup.tsx apps/web/src/routes/forgot-password.tsx apps/web/src/routes/reset-password.tsx apps/web/src/routes/onboarding.tsx apps/web/src/routes/invite.\$token.tsx || echo "clean"
```
