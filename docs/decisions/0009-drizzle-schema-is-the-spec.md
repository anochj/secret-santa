# 0009. The Drizzle schema is the data spec; no `schema.sql`

- Date: 2026-11-09
- Status: Accepted

## Context
The PRD said the full data spec lives in `schema.sql`, but there is no such file. Anoch chose to write the schema from the PRD's data model table.

## Decision
The Drizzle table definitions in `apps/api/src/db/schema/` are the single source of truth for the data model, written from the PRD table (columns, `CHECK`ed enums, uniqueness rules). Generated migrations in `apps/api/migrations/` are committed.

## Alternatives considered
- Hand-write `schema.sql` and keep it in sync with Drizzle: two sources that would drift.

## Consequences
Schema changes go through `bun run --filter @secret-santa/api db:generate` and land with their migration in the same commit. Rules the PRD table states but Drizzle can't express (such as `a_id < b_id` on exclusions) need explicit `check()` constraints.
