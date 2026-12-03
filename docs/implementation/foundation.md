# Foundation

Notes on the monorepo scaffold that aren't obvious from the code.

## Env and `.env`

- Bun loads `.env` from the working directory. `bun run` runs each app's scripts in its own folder, so the API reads `apps/api/.env`, not a root `.env`. Copy `apps/api/.env.example` to start.
- `DATABASE_PATH` is relative to that working directory; the example points at `../../data/santa.db` (the repo root's gitignored `data/`). `createDb()` creates the folder if needed.

## Migrations

- The migrations folder is passed to `migrateDb()` by its callers (`src/index.ts` and `scripts/add-superadmin.ts`), each resolving it from its own folder.
- The API runs from source and isn't bundled. A `bun build` bundle broke `hono/bun`'s `serveStatic`: in the bundle it called itself instead of Hono's base `serveStatic`, and the first dashboard request crashed the process (found 2026-12-03, [decision 0030](../decisions/0030-railway-hosting.md)).
- `migrations/meta/_journal.json` is committed with no entries so the migrator works before the first table exists. drizzle-kit appends to it.

## Admin ↔ API typing

- `@secret-santa/api`'s `exports` points at `src/app.ts` and is only ever imported with `import type`. Nothing from the API is bundled into the dashboard except through `hono/client`.
- Hono only infers routes that are chained (`new Hono().get(...).route(...)`). A route added with a separate `app.get(...)` statement compiles but disappears from `AppType`.
