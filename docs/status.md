# Status

Last updated: 2026-11-10

Legend: ⬜ not started · 🟨 in progress · ✅ done · ✂️ cut

## Foundation

| Item | Status | Notes |
| --- | --- | --- |
| Bun workspaces monorepo, Biome, strict tsconfig | ✅ | Root `tsconfig.base.json`; Biome's Markdown formatter is off so table edits stay small |
| `apps/api/src` layout, Hono app, Zod env | ✅ | `createApp()`, `parseEnv()`, `GET /health` |
| Drizzle schema + migrations, `bun:sqlite` client with `foreign_keys = ON` | ✅ | All 13 tables in `0000_init`; `0001`–`0002` apply decisions [0011](decisions/0011-no-event-links.md)–[0013](decisions/0013-participant-language.md) (hand-edited, see [data-model.md](implementation/data-model.md)); constraints tested |
| Test utils: in-memory DB with migrations, integration fakes | ✅ | `createTestDb()`, `createFakeIntegrations()` |
| `apps/admin` scaffold (web dashboard for all roles) | ✅ | Vite + React, typed `hc` client ([0008](decisions/0008-vite-react-admin.md)) |
| Integration interfaces: Twilio, ElevenLabs, LLM (OpenAI) | ✅ | [integrations.md](implementation/integrations.md); `createApp({ db, integrations })` |

## P0 (usable MVP, due 2026-11-24)

Build order: integrations → inbound calls (English and Tamil) → SMS agent → Start, outbound calls and scheduler → relays → SMS login and roles → organizer and superadmin views → participant view.

| Area | Requirement | Status | Notes |
| --- | --- | --- | --- |
| Calls | Inbound calls route to ElevenLabs agent; caller identified by phone; unknown numbers get a fixed line | 🟨 | Built and tested with fakes ([calls.md](implementation/calls.md)); not tried on a real phone |
| Calls | Call-start context (summary + last 20 entries) | ✅ | [0022](decisions/0022-agent-context-window.md) |
| Calls | Post-call: save transcript, LLM extraction, call summary, rolling summary | ✅ | Callback requests and relays come later |
| Calls | Voicemail: hang up silently (ElevenLabs end call) | 🟨 | In the prompt; agent config not set yet. [0015](decisions/0015-call-control-tools.md) |
| Onboarding | Welcome call: contact method + quiet hours, then reveal | 🟨 | Built and tested with fakes; not tried on a real phone. [0020](decisions/0020-welcome-and-contact-rules.md) |
| SMS | Inbound SMS LLM agent with sender-scoped tools | 🟨 | Built and tested with fakes ([sms.md](implementation/sms.md)); not tried on a real phone |
| Wishlist | Add/remove; URL optional; link-only gets generated description | ✅ | By call (extraction) and SMS (tools); link-only described from the URL |
| Pairing | One-loop random pairing with all constraints and clear failure | 🟨 | Algorithm and service done ([0016](decisions/0016-pairing-one-loop-backtracking.md), [pairing.md](implementation/pairing.md)); route waits on auth |
| Pairing | Start: unlock pairings, begin welcome calls | 🟨 | `startEvent` done ([scheduler.md](implementation/scheduler.md)); route waits on auth. [0012](decisions/0012-event-lifecycle.md) |
| Relay | Anonymous giver ↔ receiver questions by SMS and call | 🟨 | Built and tested with fakes ([relays.md](implementation/relays.md)); not tried on a real phone. [0021](decisions/0021-relays-in-mvp.md) |
| Auth | SMS one-time code login for every role | 🟨 | API and sessions done ([auth.md](implementation/auth.md)); login page with the dashboard. [0018](decisions/0018-shared-instance-roles.md) |
| Dashboard | Superadmin: events, organizers, everything but pairings and message contents | ⬜ | |
| Dashboard | Organizer: own events, participants by phone, exclusions, pairing, Start, progress | ⬜ | |
| Dashboard | Participant: event details, own preferences and wishlist, recipient once active | ⬜ | |
| Reliability | Raw webhooks saved first; dedupe by external ID | ✅ | ElevenLabs call-start and post-call, Twilio SMS; call status comes with outbound calls |
| Reliability | Limits from env (calls, SMS replies, login codes, call length) | ✅ | Call length is set on the ElevenLabs agent. [0020](decisions/0020-welcome-and-contact-rules.md) |
| Scheduler | Minute loop over per-person topics | ✅ | [scheduler.md](implementation/scheduler.md). [0014](decisions/0014-smart-scheduler-in-p0.md) |
| Scheduler | Spaced retries, quiet hours always, missed-welcome SMS, exhaustion at 6 | ✅ | |
| Scheduler | Callback requests from calls | ✅ | |

## P1 (proactive Santa)

| Area | Requirement | Status | Notes |
| --- | --- | --- | --- |
| Calls | Confirmation SMS after extraction | ⬜ | |
| Scheduler | Channel router for every topic | ⬜ | |
| Reminders | Topics: wishlist nudges, recipient updates, deadline reminders, changed details | ⬜ | |
| Voice | Per-person pronunciation alias | ⬜ | |
| Dashboard | Superadmin: replay failed webhooks | ⬜ | Conversation logs ✂️ ([0018](decisions/0018-shared-instance-roles.md)) |
| Dashboard | Organizer: bulk-paste participants | ⬜ | |

## P2 (stretch)

| Area | Requirement | Status | Notes |
| --- | --- | --- | --- |
| Gifts | Gift status tracking | ⬜ | |
