# Task 01: Theme Tokens, Variable Fonts, and DESIGN.md

- **Wave**: 1
- **Depends On**: None
- **Status**: Todo

## Objective

Install the `fullstack-mvp-template` variable fonts and `shadcn` stylesheet dependency, switch `apps/web/components.json` and `apps/web/src/styles/app.css` to the `base-lyra` Stone + Cobalt Blue OKLCH theme (`--radius: 0rem`), and update `DESIGN.md`.

## Context & Constraints

- Reference template files:
  - `/Users/kangabbad/Documents/MyProject/fullstack-workspace/fullstack-mvp-template/template/apps/web/components.json`
  - `/Users/kangabbad/Documents/MyProject/fullstack-workspace/fullstack-mvp-template/template/apps/web/src/styles/app.css`
- Keep `@radix-ui/react-slot`, `@fontsource/inter`, and `@fontsource/plus-jakarta-sans` installed in this wave so existing components and CI keep passing until Wave 3 Task 07 cleans them up.
- Do NOT modify any file under `apps/api/**`, `packages/shared/**`, `apps/web/src/services/**`, `apps/web/src/hooks/**`, `apps/web/src/stores/**`, or `apps/web/src/lib/**`.

## Owned Files

Only create or modify files listed here to keep parallel execution conflict-free:

- `apps/web/package.json`
- `bun.lock`
- `apps/web/components.json`
- `apps/web/src/styles/app.css`
- `DESIGN.md`

## Implementation Steps

1. Add `@fontsource-variable/dm-sans` and `@fontsource-variable/nunito-sans` as dependencies and `shadcn` as a devDependency in `apps/web` (`bun add` / `bun add -D` matching the template versions).
2. Update `apps/web/components.json` to `style: "base-lyra"` and `baseColor: "stone"` (keeping Babehwash aliases and CSS path `src/styles/app.css`).
3. Update `apps/web/src/styles/app.css` to import `shadcn/tailwind.css`, `@fontsource-variable/nunito-sans`, and `@fontsource-variable/dm-sans`, apply the template's `:root` and `.dark` OKLCH Stone + Cobalt Blue tokens, set `--radius: 0rem`, and map `--font-heading`, `--font-display`, `--font-sans`, and the `--radius-*` scale inside `@theme inline`. Keep existing Babehwash base rules (`cursor: pointer`, `:focus-visible`, `tbody tr`, `dialog-content`, `shimmer`, and `tabular-nums`).
4. Update `DESIGN.md` to document the new `base-lyra` preset, Stone + Cobalt Blue OKLCH palette (Light & Dark), sharp `0rem` radius scale, and `DM Sans Variable` + `Nunito Sans Variable` typography.

## Acceptance Criteria

- [ ] `apps/web/components.json` uses `style: "base-lyra"` and `baseColor: "stone"`.
- [ ] `apps/web/src/styles/app.css` defines the template OKLCH light/dark tokens, `--radius: 0rem`, variable fonts, and `@import 'shadcn/tailwind.css'`.
- [ ] `@radix-ui/react-slot` remains installed so Wave 1 compiles without breaking `asChild` callers.
- [ ] `DESIGN.md` reflects the updated theme tokens, fonts, and sharp corner geometry.

## Verification

```bash
bun run format:check && bun run lint && bun run lint:tw && bun run lint:docs && bun run typecheck && bun run build
```
