---
trigger: always_on
---

# Babehwash Laundry Beta Project Context

- **Runtime and tooling:** Use `bun` for package management, scripts, and tests, and bind local development servers to `localhost`. Use the repository's existing quality stack (`prettier`, `oxlint`, `lint:tw`, `typecheck`, `test`, `build`).
- **Shadcn preset & UI craft:** Active baseline preset is `b3Z4MR346a` (apply custom presets with `shadcn@latest apply <CODE> --only theme`). Whenever building, styling, or reviewing UI (components, layouts, forms, tables, modals/sheets, buttons, or motion), silently follow the `tactile-design` skill (from the `fullstack-mvp-kit` plugin) alongside `antislop` in `during` mode: remap color and font roles to the active `shadcn/ui` CSS variables/preset (keeping body text >= `14px`) while applying tactile layering, hierarchy, press feedback, calm spacing, and mobile touch targets.
- **Radius tokens:** Default `:root { --radius: 0rem; }` keeps non-tactile elements sharp; tactile controls and surfaces use `rounded-tactile` backed by `--radius-tactile: max(var(--radius), 0.25rem)` (4px default floor that scales up automatically if a shadcn preset defines a larger `--radius`).
- **UI capture:** Only run `ui:capture` when the user explicitly requests capture or screenshot evidence (never automatically on routine UI edits). When requested, capture every page (public, onboarding, protected, 404, dark mode) without waiting for page-by-page instructions. Note: `scripts/capture-ui.mjs` is not currently present in this repository.
- **Infrastructure bindings (template in `.agents/mcp_config.example.json`, registered in `~/.gemini/config/mcp_config.json`):**
  - **Cloudflare:** Use `cloudflare-babehwash-laundry-beta` MCP server first; CLI fallback requires an explicit `--profile` (never run unprofiled mutating `wrangler` commands).
  - **Supabase:** Use `supabase-babehwash-laundry-beta-stg` by default for development and staging; use `supabase-babehwash-laundry-beta-prod` strictly for production operations.
- **Database migrations:** Register every new migration in the Drizzle journal (`apps/api/drizzle/meta/_journal.json`) and keep schema/migration tests in sync.
- **MVP Bootstrap & Phase Transitions:**
  - When the user starts brainstorming a new app idea (e.g. `"Ide aplikasi: ..."`), read and follow the `mvp-bootstrap` skill (from the `fullstack-mvp-kit` plugin).
  - After brainstorming and spec alignment are finalized, always conclude by recommending `/strategy-handoff-breakdown` to break the plan into conflict-free parallel task files before coding.
  - After task breakdown under `docs/handoff/` is complete and verified, always conclude by recommending `/swarm` to execute the waves in parallel.
- **Starter preset:** `type=dashboard`, `locale=id` (`id-ID`, `Asia/Jakarta`)
