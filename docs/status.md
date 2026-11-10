# Status

Last updated: 2026-11-09

Legend: ⬜ not started · 🟨 in progress · ✅ done · ✂️ cut

## Foundation

| Item | Status | Notes |
| --- | --- | --- |
| Bun workspaces monorepo, Biome, strict tsconfig | ✅ | `apps/api` is a placeholder `index.ts` only |
| `apps/api/src` layout, Hono app, Zod env | ⬜ | |
| Drizzle schema + migrations, `bun:sqlite` client with `foreign_keys = ON` | ⬜ | |
| Test utils: in-memory DB with migrations, integration fakes | ⬜ | |
| `apps/admin` scaffold | ⬜ | Tooling choice is an open question |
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
