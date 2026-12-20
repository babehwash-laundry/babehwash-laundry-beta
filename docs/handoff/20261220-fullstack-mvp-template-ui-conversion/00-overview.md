# Handoff Overview: Fullstack MVP Template UI Conversion (`base-lyra` + `@base-ui/react`)

- **Date**: 2026-12-20
- **Goal**: Convert the `babehwash-laundry-beta` web UI to `fullstack-mvp-template`'s `base-lyra` theme (Stone + Cobalt Blue OKLCH, `--radius: 0rem`, DM Sans Variable + Nunito Sans Variable) and migrate all 7 UI primitives and 45 `asChild` call sites from `@radix-ui/react-slot` to `@base-ui/react` (`render` prop) without altering any business logic, API contracts, stores, or hooks.

## Architecture & Shared Contracts

- **Reference template source:** `/Users/kangabbad/Documents/MyProject/fullstack-workspace/fullstack-mvp-template/template/apps/web/`.
- **Business-logic preservation invariant:** NEVER modify `apps/api/**`, `packages/shared/**`, `apps/web/src/services/**`, `apps/web/src/hooks/**`, `apps/web/src/stores/**`, or `apps/web/src/lib/**`.
- **Composition contract (frozen in Task 03):** Every primitive moving off `@radix-ui/react-slot` uses `@base-ui/react` `render` prop composition (`useRender` + `mergeProps` on custom components, native `render` prop on Base UI parts). Callers pass `render={<Link to="..." />}` or `render={<button ... />}` instead of `asChild`.
- **Preserve existing Babehwash UI fixes during sync:**
  - `SidebarHeader` mobile `pr-16` clearance so the close button (`×`) never overlaps `OrgSwitcher`.
  - `sidebarMenuButtonVariants` `group-data-[collapsible=icon]:gap-0` for centered icon-only buttons.
  - Collapsed sidebar nav label `truncate group-data-[collapsible=icon]:hidden` in `app-sidebar.tsx`.
  - Standalone `/onboarding` route (`apps/web/src/routes/onboarding.tsx`) outside `_app`.
  - `InviteMemberDialog` (`Undang anggota`) on `/settings/users`.
  - `OrgSwitcher` and `mobile-bottom-nav`.
- **Package removal sequencing:** Keep `@radix-ui/react-slot`, `@fontsource/inter`, and `@fontsource/plus-jakarta-sans` installed through Waves 1 and 2 so intermediate builds stay green; remove them only in Wave 3 Task 07 after all 45 `asChild` call sites are migrated.

## ADR Impact Assessment

No ADR required: this initiative updates only frontend visual tokens, fonts, and shadcn/`@base-ui/react` UI composition primitives in `apps/web` without changing auth, RLS, database schemas, runtime boundaries, or shared API contracts.

## Official Docs Verified

- `https://base-ui.com/react/handbook/composition` (verified `2026-12-20`): Base UI uses the `render` prop and `useRender` + `mergeProps` for element composition instead of Radix `asChild` / `Slot`.
- `https://ui.shadcn.com/docs/components-json` (verified `2026-12-20`): `components.json` configures `style: "base-lyra"`, `baseColor: "stone"`, and Tailwind v4 CSS variables with `@import 'shadcn/tailwind.css'`.

## Parallel Execution Plan

### Wave 1 (Start Immediately in Parallel)

- [ ] [01-theme-tokens-fonts-and-design-doc.md](./01-theme-tokens-fonts-and-design-doc.md) - Add variable fonts and `shadcn`, update `components.json`, `app.css` OKLCH Stone + Cobalt Blue tokens (`--radius: 0rem`), and `DESIGN.md`
- [ ] [02-ui-non-aschild-components-lyra-sync.md](./02-ui-non-aschild-components-lyra-sync.md) - Sync styling of the 16 non-`asChild` UI components and `currency-input.test.tsx` with `base-lyra`

### Wave 2 (After Wave 1)

- [ ] [03-ui-aschild-primitives-to-base-ui-render.md](./03-ui-aschild-primitives-to-base-ui-render.md) - Migrate 7 `asChild` primitives (`button`, `breadcrumb`, `popover`, `sidebar`, `pagination`, `date-picker`, `date-range-picker`) and `ui.test.tsx` to `@base-ui/react` `render` prop (Depends on: `01`, `02`)
- [ ] [04-migrate-layout-and-auth-shell-callers.md](./04-migrate-layout-and-auth-shell-callers.md) - Replace `asChild` with `render` and align `base-lyra` classes across layout and auth shell components (Depends on: `01`, `02`, `03` contract)
- [ ] [05-migrate-auth-and-onboarding-routes.md](./05-migrate-auth-and-onboarding-routes.md) - Replace `asChild` with `render` and replace arbitrary `rounded-[...]` classes across root, `_app`, auth, and onboarding routes (Depends on: `01`, `02`, `03` contract)
- [ ] [06-migrate-domain-feature-components-and-sheets.md](./06-migrate-domain-feature-components-and-sheets.md) - Replace `asChild` and arbitrary `rounded-[...]` classes across delivery, order, POS, and production components (Depends on: `01`, `02`, `03` contract)

### Wave 3 (After Wave 2)

- [ ] [07-cleanup-radix-slot-quality-gate-and-visual-qa.md](./07-cleanup-radix-slot-quality-gate-and-visual-qa.md) - Remove `@radix-ui/react-slot` and obsolete static font packages, verify zero `asChild` references remain, run full quality gate, and verify Light/Dark + Desktop/Mobile UI in live browser (Depends on: `03`, `04`, `05`, `06`)

## Cross-Task Conflict & Semantic Audit

- **File Ownership:** Zero overlapping `Owned Files` within Wave 1 (Tasks `01`, `02`), Wave 2 (Tasks `03`, `04`, `05`, `06`), and Wave 3 (Task `07`), and zero circular dependencies.
- **Semantic & Shared-Contract Impact:** Wave 1 leaves `@radix-ui/react-slot` and the old static font packages in place so Wave 1 stays green on its own. Wave 2 lands Tasks `03`, `04`, `05`, and `06` in a single integrated wave PR so TypeScript stays consistent when `asChild` is replaced by `render` across both primitive definitions and all 45 callers. Wave 3 Task `07` removes obsolete packages only after Wave 2 merges.
- **Validator & Intermediate-CI Safety:** Every wave preserves all existing business logic, API calls, hooks, and tests; `ui.test.tsx` is updated alongside the primitive migration in Task `03`, and `currency-input.test.tsx` is updated alongside `currency-input.tsx` in Task `02`.
- **Downstream Coverage:** Wave 3 Task `07` covers repository-wide `grep` verification for zero `asChild` / `@radix-ui/react-slot` references, dependency cleanup, full quality gate (`format:check`, `lint`, `lint:tw`, `lint:docs`, `typecheck`, `test`, `build`), and live browser visual QA across Light/Dark modes and Desktop/Mobile viewports.
