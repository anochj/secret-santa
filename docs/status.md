# Status

Last updated: 2026-11-10

Legend: ⬜ not started · 🟨 in progress · ✅ done · ✂️ cut

## Foundation

| Item | Status | Notes |
| --- | --- | --- |
| Bun workspaces monorepo, Biome, strict tsconfig | ✅ | Root `tsconfig.base.json`; Biome's Markdown formatter is off so table edits stay small |
| `apps/api/src` layout, Hono app, Zod env | ✅ | `createApp()`, `parseEnv()`, `GET /health` |
| Drizzle schema + migrations, `bun:sqlite` client with `foreign_keys = ON` | ✅ | All 13 tables in `0000_init`; `0001`–`0002` apply decisions [0011](decisions/0011-no-event-links.md)–[0013](decisions/0013-participant-language.md) (hand-edited, see [data-model.md](implementation/data-model.md)); constraints tested |
| Test utils: in-memory DB with migrations, integration fakes | 🟨 | `createTestDb()` done; fakes come with the integration interfaces |
| `apps/admin` scaffold | ✅ | Vite + React, typed `hc` client ([0008](decisions/0008-vite-react-admin.md)) |
| Integration interfaces: Twilio, ElevenLabs, LLM (OpenAI/Gemini) | ⬜ | |

## P0 (usable MVP)

| Area | Requirement | Status | Notes |
| --- | --- | --- | --- |
| Calls | Inbound calls route to ElevenLabs agent; caller identified by phone | ⬜ | |
| Calls | Call-start context injection | ⬜ | |
| Calls | Post-call: save transcript, LLM extraction, update summary | ⬜ | |
| Onboarding | Welcome flow: contact preference + quiet hours | ⬜ | |
| SMS | Inbound SMS LLM agent with sender-scoped tools | ⬜ | |
| Wishlist | Add/remove; URL optional; link-only gets generated description | ⬜ | |
| Pairing | One-loop random pairing with all constraints and clear failure | 🟨 | Algorithm and service done ([0016](decisions/0016-pairing-one-loop-backtracking.md), [pairing.md](implementation/pairing.md)); admin route waits on auth |
| Pairing | Start: unlock pairings; welcome calls reveal after onboarding | ⬜ | [0012](decisions/0012-event-lifecycle.md) |
| Admin | Dashboard: people (+language), events, participants, exclusions, pairing, Start | ⬜ | Never shows pairings |
| Auth | SMS one-time code login | ⬜ | |
| Reliability | Raw webhooks saved first; dedupe by external ID | ⬜ | |
| Scheduler | Minute loop over per-person topics | ⬜ | [0014](decisions/0014-smart-scheduler-in-p0.md) |
| Scheduler | Smart retry (`nextContact`), missed-welcome SMS | ⬜ | |
| Scheduler | Callback requests from calls | ⬜ | |
| Calls | Voicemail: hang up silently (ElevenLabs end call) | ⬜ | [0015](decisions/0015-call-control-tools.md) |

## P1 (proactive Santa)

| Area | Requirement | Status | Notes |
| --- | --- | --- | --- |
| Calls | Confirmation SMS after extraction | ⬜ | |
| Scheduler | Channel router for every topic | ⬜ | |
| Reminders | Topics: wishlist nudges, recipient updates, deadline reminders, changed details | ⬜ | |
| Voice | Per-person pronunciation alias | ⬜ | |
| Admin | Conversation logs, replay failed webhooks | ⬜ | |
| Relay | Anonymous giver ↔ receiver messages | ⬜ | |

## P2 (stretch)

| Area | Requirement | Status | Notes |
| --- | --- | --- | --- |
| Gifts | Gift status tracking | ⬜ | |
| Dashboard | Participant-facing dashboard | ⬜ | |
