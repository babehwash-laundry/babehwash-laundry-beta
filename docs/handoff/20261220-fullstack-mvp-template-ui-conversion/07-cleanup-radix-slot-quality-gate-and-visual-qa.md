# Task 07: Dependency Cleanup, Full Quality Gate, and Visual QA

- **Wave**: 3
- **Depends On**: Task 03, Task 04, Task 05, Task 06
- **Status**: Todo

## Objective

Confirm zero remaining `asChild` or `@radix-ui/react-slot` references, remove obsolete dependencies (`@radix-ui/react-slot`, `@fontsource/inter`, `@fontsource/plus-jakarta-sans`), run the full quality gate, and verify key flows visually in both Light and Dark modes across Desktop and Mobile viewports.

## Context & Constraints

- Only run after Wave 2 (Tasks 03–06) is merged and green.
- Verify against the live staging environment or local dev server backed by staging (`localhost:3760`), cleaning up any temporary test records created during visual QA.
- Do NOT modify `apps/api/**` or `packages/shared/**`.

## Owned Files

Only create or modify files listed here to keep parallel execution conflict-free:

- `apps/web/package.json`
- `bun.lock`

## Implementation Steps

1. Confirm zero remaining `asChild`, `@radix-ui/react-slot`, `@fontsource/inter`, and `@fontsource/plus-jakarta-sans` references across `apps/web/src/`.
2. Remove `@radix-ui/react-slot`, `@fontsource/inter`, and `@fontsource/plus-jakarta-sans` from `apps/web/package.json` and update `bun.lock`.
3. Run the full quality gate: `format:check`, `lint`, `lint:tw`, `lint:docs`, `typecheck`, `test`, and `build`.
4. Run live browser visual QA via the `browser` subagent (`flash` model) on Desktop (`1280×800`) and Mobile (`390×844`) across **Light and Dark modes**, inspecting:
   - `/login` and `/signup` (sharp `base-lyra` cards, DM Sans / Nunito Sans fonts, Stone + Cobalt Blue contrast)
   - `/onboarding` (minimal top bar, left helper copy, right **Periksa lagi** dashed state)
   - Dashboard `/` (expanded and collapsed icon sidebar, `OrgSwitcher`, KPI cards)
   - `/pos`, `/orders`, and `/settings/users` (**Undang anggota** dialog and `render` prop links)
   - Mobile drawer (`390×844`) ensuring zero overlap between `OrgSwitcher` and close button (`×`).
5. Confirm zero console errors, zero hydration mismatches, and zero broken popovers/dialogs/links; clean up any staging test records created during QA.

## Acceptance Criteria

- [ ] Zero references to `asChild`, `@radix-ui/react-slot`, `@fontsource/inter`, or `@fontsource/plus-jakarta-sans` remain in `apps/web/src/` or `apps/web/package.json`.
- [ ] Full quality gate (`format:check`, `lint`, `lint:tw`, `lint:docs`, `typecheck`, `test`, `build`) exits 0 with zero errors.
- [ ] Live browser visual QA passes on Desktop and Mobile in both Light and Dark modes with zero broken interactions or regressions.

## Verification

```bash
! grep -rn "asChild\|@radix-ui/react-slot\|@fontsource/inter\|@fontsource/plus-jakarta-sans" apps/web/src/ apps/web/package.json && bun run format:check && bun run lint && bun run lint:tw && bun run lint:docs && bun run typecheck && bun run test && bun run build
```
