# Task 02: Sync Non-`asChild` UI Components to `base-lyra`

- **Wave**: 1
- **Depends On**: None
- **Status**: Todo

## Objective

Synchronize styling and `base-lyra` visual conventions across the 16 UI component files in `apps/web/src/components/ui/` that do not depend on `@radix-ui/react-slot` (`asChild`), preserving every exported prop signature and business behavior.

## Context & Constraints

- Reference template directory: `/Users/kangabbad/Documents/MyProject/fullstack-workspace/fullstack-mvp-template/template/apps/web/src/components/ui/`.
- Do NOT touch the 7 `asChild` primitives owned by Wave 2 Task 03 (`button`, `breadcrumb`, `popover`, `sidebar`, `pagination`, `date-picker`, `date-range-picker`, or `ui.test.tsx`).
- Keep every exported component name, prop type, and event behavior compatible with existing Babehwash callers.
- Follow `tactile-design` and `antislop` rules: preserve contrast, focus states, keyboard handling, and minimum touch target sizes on mobile.

## Owned Files

Only create or modify files listed here to keep parallel execution conflict-free:

- `apps/web/src/components/ui/badge.tsx`
- `apps/web/src/components/ui/card.tsx`
- `apps/web/src/components/ui/carousel.tsx`
- `apps/web/src/components/ui/combobox.tsx`
- `apps/web/src/components/ui/currency-input.tsx`
- `apps/web/src/components/ui/currency-input.test.tsx`
- `apps/web/src/components/ui/dialog.tsx`
- `apps/web/src/components/ui/input.tsx`
- `apps/web/src/components/ui/password-input.tsx`
- `apps/web/src/components/ui/radio-card-group.tsx`
- `apps/web/src/components/ui/segmented-control.tsx`
- `apps/web/src/components/ui/select.tsx`
- `apps/web/src/components/ui/states.tsx`
- `apps/web/src/components/ui/toast.tsx`
- `apps/web/src/components/ui/tooltip.tsx`
- `apps/web/src/components/ui/user-avatar.tsx`

## Implementation Steps

1. Diff each listed file against `/Users/kangabbad/Documents/MyProject/fullstack-workspace/fullstack-mvp-template/template/apps/web/src/components/ui/<file>`.
2. Port `base-lyra` styling updates (radius tokens replacing hardcoded `rounded-full` / `rounded-[28px]` on containers and controls, border/padding/shadow/spacing alignment) into each file while keeping Babehwash-specific props intact.
3. Update `apps/web/src/components/ui/currency-input.test.tsx` if any class or rendering assertion changed.
4. Keep avatar and circular badge icons readable and crisp; only replace container/control radii that belong to the `--radius` scale.

## Acceptance Criteria

- [ ] All 16 UI component files align visually with `fullstack-mvp-template` `base-lyra` styling.
- [ ] Zero breaking changes to exported component props or event contracts.
- [ ] `dialog.tsx` uses theme radius tokens instead of hardcoded `rounded-[...]`.
- [ ] `currency-input.test.tsx`, `segmented-control.test.tsx`, and `toast.test.tsx` all pass.

## Verification

```bash
bun run format:check && bun run lint && bun run lint:tw && bun run typecheck && bun run test
```
