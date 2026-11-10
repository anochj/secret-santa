# secret_santa

Phone-based Secret Santa: participants talk to a voice Santa by call and SMS, and the organizer runs the event from an admin dashboard. Requirements are in [docs/prd.md](docs/prd.md); progress is in [docs/status.md](docs/status.md).

A [Bun workspaces](https://bun.com/docs/pm/workspaces) monorepo:

- `apps/api`: Hono API that owns every rule and the SQLite database (Drizzle on `bun:sqlite`).
- `apps/admin`: Vite + React dashboard that talks to the API through a typed `hc` client.

## Getting started

```bash
bun install
cp apps/api/.env.example apps/api/.env
bun run dev
```

The API listens on http://localhost:3000 and the dashboard on http://localhost:5173 (it proxies API paths to the API).

## Checks

```bash
bun run typecheck
bunx biome check .
bun test
bun run build
```
