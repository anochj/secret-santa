# 0006. One Bun process and SQLite, configured only by env

- Date: 2026-11-09
- Status: Accepted; amended by [0030](0030-railway-hosting.md)

## Context
The app is self-hosted in a homelab for one family, and should move to a VPS without code changes.

## Decision
A single Bun process runs the Hono API and the scheduler (`setInterval`, no job library). Data lives in one SQLite file under `data/` (gitignored), accessed through Drizzle on `bun:sqlite`, with migrations committed. All configuration comes from env vars validated by Zod at startup. Webhooks reach the process through a reverse proxy or tunnel over public HTTPS.

## Alternatives considered
- Postgres, Redis, or a separate worker process. Rejected: unnecessary operational weight at this scale.

## Consequences
Scheduler state lives entirely in `scheduled_contacts` and must survive restarts (dedupe keys, retries). There's no horizontal scaling, and that's fine.
