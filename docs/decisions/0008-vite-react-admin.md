# 0008. Admin dashboard on Vite + React, run under Bun

- Date: 2026-11-09
- Status: Accepted; amended by 0029

## Context
The PRD suggested "for example Vite + React" for `apps/admin`, while the project's Bun guidance says to use `Bun.serve()` HTML imports instead of Vite. Anoch chose Vite + React.

## Decision
- `apps/admin` is a Vite + React (TypeScript) app. Its scripts run Vite under Bun's runtime (`bunx --bun vite`), never Node.
- The dashboard calls the API only through Hono's typed `hc` client, typed by `AppType` from `@secret-santa/api` (a type-only workspace import; `apps/api`'s `exports` points at `src/app.ts`).
- In dev, Vite proxies API paths to the Hono server (`API_URL`, default `http://localhost:3000`), so the dashboard is same-origin and session cookies work without CORS.

## Alternatives considered
- `Bun.serve()` HTML imports: one less dependency and in line with the Bun guidance, but not what Anoch picked.

## Consequences
- Each new top-level API prefix the dashboard calls needs an entry in `apps/admin/vite.config.ts`'s proxy.
- `apps/admin`'s tsconfig includes Bun types because `AppType` pulls in the API's source.
- How the built dashboard is served in production is still open (see [open-questions.md](../open-questions.md)).
