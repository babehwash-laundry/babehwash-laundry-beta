# Task 03: Migrate 7 `asChild` UI Primitives to `@base-ui/react` `render` Prop

- **Wave**: 2
- **Depends On**: Task 01, Task 02
- **Status**: Todo

## Objective

Replace `@radix-ui/react-slot` (`asChild`) in the 7 remaining UI primitives with `@base-ui/react` `render` prop composition (`useRender` + `mergeProps` / native Base UI `render`), align their visual classes with `fullstack-mvp-template` `base-lyra`, and update `ui.test.tsx`.

## Context & Constraints

- Reference template directory: `/Users/kangabbad/Documents/MyProject/fullstack-workspace/fullstack-mvp-template/template/apps/web/src/components/ui/`.
- Official pattern: `https://base-ui.com/react/handbook/composition` (verified `2026-12-20`) — replace `asChild?: boolean` with `render?: useRender.RenderProp` (or Base UI's native `render` prop on triggers).
- **Preserve Babehwash UI fixes in `sidebar.tsx`:**
  - `SidebarHeader` MUST keep `isMobile && 'pr-16'` so the mobile drawer close button (`×`) never overlaps `OrgSwitcher`.
  - `sidebarMenuButtonVariants` MUST keep `group-data-[collapsible=icon]:gap-0` so collapsed icon buttons stay centered.
- This task ships in the same Wave 2 PR as Tasks 04, 05, and 06 so all 45 `asChild` call sites switch to `render` atomically.

## Owned Files

Only create or modify files listed here to keep parallel execution conflict-free:

- `apps/web/src/components/ui/button.tsx`
- `apps/web/src/components/ui/breadcrumb.tsx`
- `apps/web/src/components/ui/popover.tsx`
- `apps/web/src/components/ui/sidebar.tsx`
- `apps/web/src/components/ui/pagination.tsx`
- `apps/web/src/components/ui/date-picker.tsx`
- `apps/web/src/components/ui/date-range-picker.tsx`
- `apps/web/src/components/ui/ui.test.tsx`

## Implementation Steps

1. Diff each of the 7 primitives against `fullstack-mvp-template/template/apps/web/src/components/ui/<file>`.
2. Remove `@radix-ui/react-slot` imports and replace `Slot` / `asChild` with `@base-ui/react/use-render` + `@base-ui/react/merge-props` (for custom components like `Button`, `BreadcrumbLink`, `SidebarMenuButton`, `SidebarMenuSubButton`) and native Base UI `render` prop (for `PopoverTrigger`, `DatePicker`, `DateRangePicker`, `Pagination`).
3. Apply `base-lyra` radius, border, padding, and shadow classes while keeping `SidebarHeader` mobile `pr-16` and `sidebarMenuButtonVariants` `group-data-[collapsible=icon]:gap-0`.
4. Update `apps/web/src/components/ui/ui.test.tsx` to match the template's `render` prop tests (including `PopoverTrigger` + `SidebarMenuButton` collapsed tooltip composition).

## Acceptance Criteria

- [ ] Zero imports of `@radix-ui/react-slot` and zero `asChild` props remain in these 8 files.
- [ ] `SidebarHeader` preserves mobile `pr-16` and `sidebarMenuButtonVariants` preserves `group-data-[collapsible=icon]:gap-0`.
- [ ] `ui.test.tsx` covers `render` prop composition and passes.

## Verification

```bash
bun run --filter '@babehwash-laundry-beta/web' test && bun run format:check && bun run lint:tw
```
