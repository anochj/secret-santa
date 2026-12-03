# secret_santa

Phone-based Secret Santa: participants talk to a voice Santa by call and SMS, and organizers run their events from a web dashboard. Requirements are in [docs/prd.md](docs/prd.md); progress is in [docs/status.md](docs/status.md).

A [Bun workspaces](https://bun.com/docs/pm/workspaces) monorepo:

- `apps/api`: Hono API that owns every rule and the SQLite database (Drizzle on `bun:sqlite`).
- `apps/admin`: Vite + React dashboard (organizers, superadmin and participants) that talks to the API through a typed `hc` client.

## Getting started

[docs/local-setup.md](docs/local-setup.md) covers getting the Twilio, ElevenLabs and OpenAI keys, filling in `apps/api/.env`, and running it locally. In short:

```bash
bun install
cp apps/api/.env.example apps/api/.env   # then fill it in
bun run dev
```

The API listens on http://localhost:3000 and the dashboard on http://localhost:5173 (it proxies API paths to the API). `bun test` needs no keys.

## Checks

CI runs these on every PR and push to `main`, and Railway deploys `main` once they pass ([docs/deploy.md](docs/deploy.md)).

```bash
bun run typecheck
bunx biome check .
bun test
bun run build
```
