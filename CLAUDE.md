# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

Phone-based Secret Santa: participants talk to a voice Santa by call (Twilio + ElevenLabs Agents) and SMS; organizers, participants and the superadmin use one web dashboard. One instance hosts several groups' events ([decision 0018](docs/decisions/0018-shared-instance-roles.md)). Requirements live in [docs/prd.md](docs/prd.md). Build P0, then P1, then P2. Claude implements and Anoch reviews, so keep changes small and easy to review.

## Commands

Use Bun for everything, never Node, npm, npx or Jest. The one exception is Vite for `apps/admin` ([decision 0008](docs/decisions/0008-vite-react-admin.md)), always run under Bun with `bunx --bun vite`. Bun loads `.env` from the working directory itself, so don't add dotenv; under `bun run` that's the app's folder, so the API's file is `apps/api/.env`.

```bash
bun install                  # all workspaces, one root lockfile
bun run dev                  # dev mode for every app
bun run typecheck            # tsc in every app
bun run build                # build every app
bunx biome check --write .   # lint + format
bun test                     # all tests
bun test <path>              # one file or folder
bun test -t "<name>"         # tests matching a name
```

## Architecture

- **The API (`apps/api`, Hono) owns every rule and all data.** Twilio, ElevenLabs and the web dashboard (`apps/admin`, typed `hc` client, served by the API) reach it only over HTTP; only the API touches SQLite (Drizzle on `bun:sqlite`, file in `data/`).
- **Calls:** a call-start webhook injects context (the caller's own data, plus their recipient's wishlist once paired). Santa has no tools during the call. A post-call webhook stores the transcript, and an LLM extracts writes from it afterwards.
- **SMS:** an LLM agent whose tools are scoped to the sender.
- **Shared memory:** calls and SMS share one `messages` log and a rolling summary per participant.
- **Proactive contact:** a queue (`scheduled_contacts`), polled every minute by `setInterval`, with a pure channel router that picks call or SMS.
- **Webhooks:** raw payloads are saved before processing, and retries are deduped by external ID.

**Secrecy is enforced in code, not prompts** ([decision 0001](docs/decisions/0001-secrecy-by-architecture.md)). Identity comes only from the ElevenLabs conversation ID or the Twilio sender number, never from the LLM. Pairings are queried only as `WHERE giver_id = me`; nothing answers "who has me". The one exception is `findPairingAsReceiver` in `relay.queries.ts`, used only by `sendRelay` so a reply reaches your Secret Santa; it returns nothing about the giver ([decision 0021](docs/decisions/0021-relays-in-mvp.md)). No dashboard role sees pairings or message contents, and organizers see only their own events. Context and tool payloads hold only the caller's own data and never internal IDs. Any change near these rules needs tests, including prompt-injection attempts.

**Keep it simple (KISS, YAGNI).** Build the smallest thing that meets the PRD; don't add options, layers or tables for needs nobody has stated.

**Conventions:**

- Feature folders with layer suffixes: `*.routes.ts` (HTTP) → `*.service.ts` (rules) → `*.queries.ts` (SQLite).
- Services take `db` and integrations as parameters, never globals.
- Only `src/integrations/` imports the Twilio, ElevenLabs or LLM SDKs.
- Pure logic gets its own file.
- Env is validated with Zod at startup.
- Times are UTC ISO strings, money is in cents, and quiet hours are Toronto `HH:MM` that may wrap midnight.

## Testing

Colocated `*.test.ts` files cover services and pure logic, not routes. Use a real in-memory SQLite with migrations applied, fakes for the external services, and 1,000-run property tests for random logic such as pairing. The must-test list is in the PRD's testing section.

## Git

- **Never commit to `master` directly.** Branch per task: `feat/<name>`, `fix/<name>`, `chore/<name>`, `docs/<name>`. One branch covers one PRD requirement or one fix.
- **Commit often.** Make one commit per working, self-contained step, so each diff can be reviewed alone. Run `bun run typecheck`, `bunx biome check .` and the related tests before each commit.
- **Commit messages:** short and imperative, scoped by feature, e.g. `pairing: reject repeats from last event`. Explain *why* in the body when it isn't obvious.
- **Include docs in the same commit as the code they describe** (see below).
- **Stop and ask Anoch before** merging into `master`, pushing, rewriting history, or force-pushing. Never commit `.env` or `data/`.

## Project memory (`docs/`)

Read the relevant docs before starting, and update them in the same change as the code:

- [status.md](docs/status.md): what's built.
- [decisions/](docs/decisions/): one record per real choice or PRD deviation.
- [implementation/](docs/implementation/): per-feature notes, gotchas and payload quirks.
- [open-questions.md](docs/open-questions.md): ask Anoch about these; don't pick an answer silently.
