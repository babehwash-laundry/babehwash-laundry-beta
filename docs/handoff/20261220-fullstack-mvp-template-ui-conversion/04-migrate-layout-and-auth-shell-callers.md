# Task 04: Migrate Layout and Auth Shell Callers to `render` Prop

- **Wave**: 2
- **Depends On**: Task 01, Task 02, Task 03 (contract)
- **Status**: Todo

## Objective

Replace every `asChild` usage with `@base-ui/react` `render={<... />}` and align `base-lyra` visual classes across the app shell, sidebar, logo, organization switcher, mobile bottom navigation, navigation island, and `NoOrganizationAccess` onboarding component.

## Context & Constraints

- Contract from Task 03: `Button`, `SidebarMenuButton`, `PopoverTrigger`, and `BreadcrumbLink` accept `render={<Element />}` instead of `asChild`.
- **Preserve Babehwash behavior:**
  - Keep `truncate group-data-[collapsible=icon]:hidden` on main and settings nav labels in `app-sidebar.tsx`.
  - Keep `OrgSwitcher` create/switch flows, `mobile-bottom-nav.tsx`, and `NoOrganizationAccess` `standalone` mode (helper copy, **Periksa lagi** refresh button, dashed empty state).
  - Do NOT alter any auth/session/organization API calls or store writes.

## Owned Files

Only create or modify files listed here to keep parallel execution conflict-free:

- `apps/web/src/components/layout/app-shell.tsx`
- `apps/web/src/components/layout/app-sidebar.tsx`
- `apps/web/src/components/layout/app-logo.tsx`
- `apps/web/src/components/layout/org-switcher.tsx`
- `apps/web/src/components/layout/mobile-bottom-nav.tsx`
- `apps/web/src/components/layout/page-navigation-island.tsx`
- `apps/web/src/components/auth/access.tsx`

## Implementation Steps

1. Replace all `asChild` call sites in `app-shell.tsx`, `app-sidebar.tsx`, `org-switcher.tsx`, and `access.tsx` with `render={<Link ... />}` or `render={<SidebarMenuButton ... />}` matching the Task 03 API.
2. Align visual classes (radius tokens, borders, spacing, logo mark geometry) in all 7 files with `fullstack-mvp-template` `base-lyra` (`--radius: 0rem`).
3. Verify collapsed sidebar icon mode, `OrgSwitcher` popover, `NavUser` popover, and `NoOrganizationAccess` retain exact functional behavior and accessibility attributes.

## Acceptance Criteria

- [ ] Zero occurrences of `asChild` remain in the 7 owned files.
- [ ] `app-sidebar.tsx` preserves `truncate group-data-[collapsible=icon]:hidden` on nav labels.
- [ ] `org-switcher.tsx`, `mobile-bottom-nav.tsx`, and `access.tsx` preserve all existing navigation, invite-refresh, and org-switch behavior.

## Verification

```bash
grep -n "asChild" apps/web/src/components/layout/*.tsx apps/web/src/components/auth/access.tsx || echo "clean"
```
