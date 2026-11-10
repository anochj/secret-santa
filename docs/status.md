# Status

Last updated: 2026-11-09

Legend: ⬜ not started · 🟨 in progress · ✅ done · ✂️ cut

## Foundation

| Item | Status | Notes |
| --- | --- | --- |
| Bun workspaces monorepo, Biome, strict tsconfig | ✅ | Root `tsconfig.base.json`; Biome's Markdown formatter is off so table edits stay small |
| `apps/api/src` layout, Hono app, Zod env | ✅ | `createApp()`, `parseEnv()`, `GET /health` |
| Drizzle schema + migrations, `bun:sqlite` client with `foreign_keys = ON` | ✅ | All 13 tables in `0000_init`; constraints tested. See [implementation/data-model.md](implementation/data-model.md) |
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
| Pairing | Random pairing with all constraints and clear failure | ⬜ | |
| Pairing | Reveal via preferred channel | ⬜ | |
| Admin | Dashboard: people, events (+clone), participants, exclusions, trigger pairing | ⬜ | |
| Auth | SMS one-time code login | ⬜ | |
| Reliability | Raw webhooks saved first; dedupe by external ID | ⬜ | |

## P1 (proactive Santa)

| Area | Requirement | Status | Notes |
| --- | --- | --- | --- |
| Calls | Confirmation SMS after extraction | ⬜ | |
| Scheduler | Minute loop over contact queue, dedupe keys, retries | ⬜ | |
| Scheduler | Channel router (preference, priority, quiet hours; missed call → SMS) | ⬜ | |
| Scheduler | Answering machine detection | ⬜ | |
| Reminders | Wishlist nudges, gift deadline reminders | ⬜ | |
| Voice | Per-person pronunciation alias | ⬜ | |
| Admin | Conversation logs, replay failed webhooks | ⬜ | |
| Relay | Anonymous giver ↔ receiver messages | ⬜ | |

## P2 (stretch)

| Area | Requirement | Status | Notes |
| --- | --- | --- | --- |
| Gifts | Gift status tracking | ⬜ | |
| Dashboard | Participant-facing dashboard | ⬜ | |
