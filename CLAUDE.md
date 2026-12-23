# Stack: notes

- Monorepo: pnpm workspaces. `packages/core` (rules), `packages/db` (SQLite), `apps/api`, `apps/web`, `apps/worker`.
- Wins, losses, streaks and stats come from `packages/core` only. AI summaries are words only and never decide a result.
- Run `pnpm check` before committing.
- Schema changes: edit `packages/db/src/schema.ts`, then `pnpm --filter @stack/db generate`. Never edit generated SQL.
- Back up the database (`pnpm backup`) before any data change.
- Look: minimal, soft warm paper light mode (#f4f3ee) and pure black dark mode, green = won, red = lost, Lucide icons, Geist font.
- Copy is short and plain.
