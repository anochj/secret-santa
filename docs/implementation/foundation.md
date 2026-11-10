# Foundation

Notes on the monorepo scaffold that aren't obvious from the code.

## Env and `.env`

- Bun loads `.env` from the working directory. `bun run` runs each app's scripts in its own folder, so the API reads `apps/api/.env`, not a root `.env`. Copy `apps/api/.env.example` to start.
- `DATABASE_PATH` is relative to that working directory; the example points at `../../data/santa.db` (the repo root's gitignored `data/`). `createDb()` creates the folder if needed.

## Migrations

- The migrations folder is resolved in `src/index.ts` rather than in `db/client.ts`. Bun's bundler rewrites `import.meta.dir` to `dist/` for every module, so only the entry (one level below `apps/api` in both `src/` and `dist/`) gives the same answer in dev and in the build.
- `migrations/meta/_journal.json` is committed with no entries so the migrator works before the first table exists. drizzle-kit appends to it.

## Admin ↔ API typing

- `@secret-santa/api`'s `exports` points at `src/app.ts` and is only ever imported with `import type`. Nothing from the API is bundled into the dashboard except through `hono/client`.
- Hono only infers routes that are chained (`new Hono().get(...).route(...)`). A route added with a separate `app.get(...)` statement compiles but disappears from `AppType`.
