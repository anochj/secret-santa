# Status

Last updated: 2026-12-03

Legend: ⬜ not started · 🟨 in progress · ✅ done · ✂️ cut

## Foundation

| Item | Status | Notes |
| --- | --- | --- |
| Bun workspaces monorepo, Biome, strict tsconfig | ✅ | Root `tsconfig.base.json`; Biome's Markdown formatter is off so table edits stay small |
| `apps/api/src` layout, Hono app, Zod env | ✅ | `createApp()`, `parseEnv()`, `GET /health` |
| Drizzle schema + migrations, `bun:sqlite` client with `foreign_keys = ON` | ✅ | All 13 tables in `0000_init`; `0001`–`0002` apply decisions [0011](decisions/0011-no-event-links.md)–[0013](decisions/0013-participant-language.md) (hand-edited, see [data-model.md](implementation/data-model.md)); constraints tested |
| Test utils: in-memory DB with migrations, integration fakes | ✅ | `createTestDb()`, `createFakeIntegrations()` |
| `apps/admin` scaffold (web dashboard for all roles) | ✅ | Vite + React, typed `hc` client ([0008](decisions/0008-vite-react-admin.md)); styled with shadcn/ui on Tailwind v4 ([0029](decisions/0029-shadcn-tailwind-dashboard.md), `apps/admin/DESIGN.md`); favicon, home-screen icon, link previews and per-page tab titles ([dashboard.md](implementation/dashboard.md)) |
| Integration interfaces: Twilio, ElevenLabs, LLM (OpenAI) | ✅ | [integrations.md](implementation/integrations.md); `createApp({ db, integrations })` |
| Sim mode: one real phone plus fake participants, played from a terminal UI (`bun run sim`) | ✅ | [sim.md](implementation/sim.md), [0025](decisions/0025-sim-mode.md); not tried with real keys yet |
| Deploy: Railway from a `Dockerfile`, CI on GitHub Actions, deploys after CI passes on `main` | 🟨 | [deploy.md](deploy.md), [0030](decisions/0030-railway-hosting.md); image built and run locally, not on Railway yet |

## P0 (usable MVP, due 2026-11-24)

All P0 code is built and tested with fakes. What's left is the real-phone rehearsal: see [rehearsal.md](rehearsal.md). Run it in sim mode first ([sim.md](implementation/sim.md)).

| Area | Requirement | Status | Notes |
| --- | --- | --- | --- |
| Calls | Inbound calls route to ElevenLabs agent; caller identified by phone; unknown numbers get a fixed line | 🟨 | Built and tested with fakes ([calls.md](implementation/calls.md)); not tried on a real phone |
| Calls | Call-start context (summary + last 20 entries) | ✅ | [0022](decisions/0022-agent-context-window.md) |
| Calls | Post-call: save transcript, LLM extraction, call summary, rolling summary | ✅ | Callback requests and relays come later |
| Calls | Voicemail: hang up silently (ElevenLabs end call) | 🟨 | In the prompt; agent config not set yet. [0015](decisions/0015-call-control-tools.md) |
| Calls | Prompt sent on every call; formal answer to call screeners | 🟨 | Tested with fakes; needs the System prompt override on and a real screened call. [0023](decisions/0023-prompt-override-and-screening.md) |
| Calls | Prompt built from sections in code (who called, why, welcome, screening); lighter tone; opening line per situation | 🟨 | Tested with fakes; tone not tried on a real call. Tamil lines pending. [0024](decisions/0024-prompt-sections-and-tone.md) |
| Onboarding | Welcome call: contact method + quiet hours, then reveal | 🟨 | Built and tested with fakes; not tried on a real phone. [0020](decisions/0020-welcome-and-contact-rules.md) |
| SMS | Inbound SMS LLM agent with sender-scoped tools | 🟨 | Built and tested with fakes ([sms.md](implementation/sms.md)); not tried on a real phone |
| Wishlist | Add/remove; URL optional; link-only gets generated description | ✅ | By call (extraction) and SMS (tools); link-only described from the URL; Santa mentions the budget before adding an item clearly over it ([0036](decisions/0036-budget-nudge.md)) |
| Pairing | One-loop random pairing with all constraints and clear failure | ✅ | Done ([0016](decisions/0016-pairing-one-loop-backtracking.md), [pairing.md](implementation/pairing.md)); run from the dashboard |
| Pairing | Start: unlock pairings, begin welcome calls | ✅ | [scheduler.md](implementation/scheduler.md); Start button on the event page. [0012](decisions/0012-event-lifecycle.md) |
| Relay | Anonymous giver ↔ receiver questions by SMS and call | 🟨 | Built and tested with fakes ([relays.md](implementation/relays.md)); not tried on a real phone. [0021](decisions/0021-relays-in-mvp.md) |
| Auth | SMS one-time code login for every role | ✅ | [auth.md](implementation/auth.md). [0018](decisions/0018-shared-instance-roles.md) |
| Dashboard | Superadmin: events, organizers, everything but pairings and message contents | ✅ | [dashboard.md](implementation/dashboard.md); cap hits not recorded yet |
| Dashboard | Organizer: own events, participants by phone, exclusions, pairing, Start, progress | ✅ | A participant's phone can be changed at any status ([dashboard.md](implementation/dashboard.md)) |
| Dashboard | Participant: event details, own preferences and wishlist, recipient once active | ✅ | [dashboard.md](implementation/dashboard.md) |
| Reliability | Raw webhooks saved first; dedupe by external ID | ✅ | ElevenLabs call-start and post-call, Twilio SMS; call status comes with outbound calls |
| Reliability | Limits from env (calls, SMS replies, login codes, call length) | ✅ | Call length is set on the ElevenLabs agent. [0020](decisions/0020-welcome-and-contact-rules.md) |
| Scheduler | Minute loop over per-person topics | ✅ | [scheduler.md](implementation/scheduler.md). [0014](decisions/0014-smart-scheduler-in-p0.md) |
| Scheduler | Two welcome calls a day apart, a "you didn't pick up" text after the first, the welcome by text after the second; quiet hours always | ✅ | [0034](decisions/0034-two-welcome-calls.md) |
| Scheduler | Callback requests from calls | ✅ | |
| Scheduler | Live-call cap: at most `LIVE_CALLS` (8) on the line at once, so a Start stays under ElevenLabs' concurrency | ✅ | [scheduler.md](implementation/scheduler.md). [0031](decisions/0031-live-call-cap.md) |

## P1 (proactive Santa)

| Area | Requirement | Status | Notes |
| --- | --- | --- | --- |
| Calls | Confirmation SMS after extraction | ✅ | Built and tested with fakes: a `confirmation` topic sent on the next tick, held for quiet hours ([calls.md](implementation/calls.md)) |
| Scheduler | Contact rules: call gap, router, texts only after an exhausted welcome, welcome stops at the deadline, a text covers waiting topics | ✅ | Call gap, texts-only after an exhausted welcome, welcome stops at the deadline, a text covers waiting relay calls, recipient updates and the heads-up. Every topic routes through `channel.ts`, relays included: checked when queued and again when the call is due ([relays.md](implementation/relays.md)). [0026](decisions/0026-proactive-topics-and-contact-rules.md) |
| Onboarding | Welcome by SMS | 🟨 | Built and tested with fakes ([sms.md](implementation/sms.md)); not tried on a real phone |
| Reminders | Topics: wishlist nudges, recipient updates, deadline heads-up, goodbye call | ✅ | [scheduler.md](implementation/scheduler.md). The goodbye is off unless `GOODBYE_ENABLED` is set ([0032](decisions/0032-goodbye-off-by-default.md)) |
| Announcements | Organizer text to everyone or one person | ✅ | [announcements.md](implementation/announcements.md) |
| Dashboard | Organizer: "Needs attention" label | 🟨 | Built ([dashboard.md](implementation/dashboard.md)); not looked at in a browser. "Not answering" relies on ElevenLabs sending post-call for missed calls |
| Voice | Per-person pronunciation alias | 🟨 | Built and tested with fakes: one ElevenLabs dictionary synced on every person change, and Santa gets real names ([0027](decisions/0027-pronunciation-dictionary-and-keywords.md)). Names also go out as ASR keywords on every call. Not tried against the real agent |
| Dashboard | Superadmin: replay failed webhooks | ⬜ | Conversation logs ✂️ ([0018](decisions/0018-shared-instance-roles.md)) |
| Dashboard | Organizer: bulk-paste participants | ✅ | All or nothing, the failing line named ([dashboard.md](implementation/dashboard.md)); not clicked through in a browser yet |

## P2 (stretch)

| Area | Requirement | Status | Notes |
| --- | --- | --- | --- |
| Gifts | Gift status tracking | ⬜ | |
