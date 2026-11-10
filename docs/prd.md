# Secret Santa Agent — PRD

Nov 9, 2026 · Anoch

> Source of truth for requirements. Changes to scope should be made here *and* recorded in [decisions/](decisions/).

## Overview

Santa is a phone-based Secret Santa organizer: participants talk to a voice Santa by phone call and SMS, with no app to install. Santa welcomes each person, learns how they want to be contacted, collects wishlists, reveals pairings, and sends reminders until gift day.

The organizer runs everything from an admin dashboard. The app is self-hosted in the homelab and kept portable to a VPS and implemented by Claude, with Anoch orchestrating and reviewing.

**Pitch:** Secret Santa where Santa actually calls you.

**Channels:** Twilio for phone numbers, calls and SMS. ElevenLabs for Santa's voice and the conversational agent on calls.

## Goals and non-goals

The goal is to run the 2026 family Secret Santa end to end by phone, without ever leaking who has whom.

**Goals**

- Run a full event: onboarding, wishlists, pairing, reveal, reminders.
- Keep pairings secret, even from participants actively trying to trick Santa.
- Reuse the app year over year: one long-running app, with each year as a new event.
- Shared context: Santa remembers what you said by SMS when you call, and the reverse.
- Reviewable code: clear layering and tests where bugs would hurt, so every change Claude makes is easy to review and maintain.

**Non-goals for v1**

- Public sign-up or a hosted product for other groups.
- A participant-facing dashboard (possible later).
- Time zones. Everyone is in Toronto.
- Tamil by SMS. Tamil speakers (informal Eelam Tamil) talk to Santa by call; SMS is always English.
- Learning pronunciation automatically from audio, or IPA phonemes. Aliases only.
- Data tools during voice calls. Reads are injected at call start and writes happen after the call. Only ElevenLabs' built-in call control (such as end call) is used.
- Turborepo or other build orchestration.

## Users and roles

There are two roles: participants, who only ever use a phone, and the organizer, who uses the admin dashboard.

| Role | Who | Interface | Can do |
| --- | --- | --- | --- |
| Participant | Family members | Phone calls and SMS with Santa | Set contact preference and quiet hours, manage own wishlist, hear own recipient and their wishlist |
| Organizer | Anoch | Admin dashboard (SMS one-time code login) | Manage people, events, participants and exclusions, run pairing, view logs, replay failed webhooks |

A person is identified only by the phone number they call or text from. The organizer is also a participant, but gets no special access through the phone.

## User journeys

A participant's season runs from Santa's first call to gift day, in this order.

1. **Setup (organizer).** Create the event, add participants, and add exclusions. Every detail (date, deadline, location, budget, theme, notes) is optional and can change up to the last minute.
2. **Pairing.** The organizer runs pairing. It makes one loop through everyone, respects exclusions, and never pairs someone with themselves. It can be re-run until Start, and nobody can hear a pairing before then.
3. **Start.** The organizer presses Start, and Santa begins calling everyone.
4. **Welcome call.** Santa greets each participant by name with the right pronunciation, in their language, and explains the event using whatever details are set. Santa then asks:
   - How they want to be contacted: calls only, SMS only, or calls only when it's important.
   - Their quiet hours, defaulting to 9pm to 9am.

   Once they've answered, and after checking they're somewhere private, Santa tells them who they have. A missed call is retried later without pestering them.
5. **Wishlist.** Participants tell Santa what they want, by call or SMS. Each item is a spoken description plus an optional link. After a call, an SMS confirms what was added.
6. **Shopping.** Givers ask Santa what their person wants, by call or SMS. Either side can send an anonymous question or reply through Santa, like asking for a clothing size. Santa reminds people with empty wishlists and anyone close to the gift deadline.
7. **Gift day.** The event ends, and the organizer archives it.

## Functional requirements

P0 is the usable MVP, P1 completes the proactive Santa, and P2 is stretch. Build in that order. Progress is tracked in [status.md](status.md).

| Area | Requirement | Priority |
| --- | --- | --- |
| Calls | Inbound calls: the Twilio number routes to the ElevenLabs Santa agent, and the caller is identified by phone number | P0 |
| Calls | Call-start context: the server injects the caller's name and pronunciation, event details and notes, their own wishlist, their recipient and that wishlist (once paired), and the rolling summary | P0 |
| Calls | Post-call processing: save the transcript, extract writes (wishlist items, preferences) with an LLM, update the summary | P0 |
| Onboarding | Welcome flow collects contact preference (call, sms, important\_only) and quiet hours | P0 |
| SMS | Inbound SMS handled by an LLM agent whose tools are scoped to the sender | P0 |
| Wishlist | Add and remove items. Description required, URL optional; a link-only item gets a generated description | P0 |
| Pairing | Random pairing as one loop through everyone: at least 3 people, no self, exclusions respected, a clear error when no valid pairing exists. Re-runnable until Start; never shown on the dashboard | P0 |
| Pairing | Start: unlock pairings and begin the welcome calls, which reveal each giver's recipient after onboarding | P0 |
| Admin | Dashboard for people (including language), events, participants, exclusions, triggering pairing, and Start | P0 |
| Auth | SMS one-time code login: enter a phone number, receive a 6-digit code by SMS, exchange it for a session cookie. Only people flagged admin can sign in | P0 |
| Reliability | Save raw webhooks before processing; dedupe retries by external ID | P0 |
| Scheduler | Loop every minute over a queue of topics per person; one contact covers every pending topic ([decision 0014](decisions/0014-smart-scheduler-in-p0.md)) | P0 |
| Scheduler | Smart retry: urgency, backoff after misses, quiet hours, daily caps; a welcome is done only once the person is onboarded; after the third missed welcome, an SMS asks them to call Santa | P0 |
| Scheduler | Callback requests from calls ("call me at 7", "between 5 and 8", "in a couple of days") override backoff and quiet hours | P0 |
| Calls | Voicemail: Santa recognises the greeting and hangs up silently, using ElevenLabs' built-in end-call tool ([decision 0015](decisions/0015-call-control-tools.md)) | P0 |
| Calls | Confirmation SMS after extraction, listing what changed | P1 |
| Scheduler | Channel router for every topic: preference and urgency decide call or SMS | P1 |
| Reminders | Topics: empty-wishlist nudges, new items from your recipient, gift deadline reminders, changed event details | P1 |
| Voice | Per-person pronunciation alias applied to Santa's voice | P1 |
| Admin | View conversation logs and replay failed webhooks | P1 |
| Relay | Anonymous messages between giver and receiver, relayed by Santa | P1 |
| Gifts | Track gift status (bought, delivered) | P2 |
| Dashboard | Participant-facing dashboard, using the same SMS code login | P2 |

## Architecture

One API owns every rule and all data; phones, ElevenLabs and the dashboard only reach it through routes.

```
 Phone ──► Twilio ──(call audio)──► ElevenLabs agent ──(call-start / post-call webhooks)──┐
   │          │                                                                           ▼
   │          └──────────────(SMS webhook, call status)──────────────────────────────►  API (Hono) ──► SQLite
   │                                                                                     ▲
 Organizer ──► Admin dashboard ──(admin routes, typed hc client)─────────────────────────┘
```

Twilio carries call audio to the ElevenLabs agent and posts texts to the API. The agent reaches the API only through webhooks, and only the API reads or writes SQLite.

**Call flow (inbound or outbound)**

1. The call connects through Twilio to the ElevenLabs agent.
2. ElevenLabs calls the call-start webhook. The API resolves the participant from the phone number, records the call, and returns context variables.
3. Santa talks with no tools, using only the injected context.
4. The post-call webhook delivers the transcript. The API saves the raw payload, stores each turn in `messages`, runs extraction, updates the summary, and queues a confirmation SMS.

**SMS flow**

1. Twilio posts the text to the SMS webhook. The signature is checked and the raw payload saved.
2. The sender is resolved by phone number and the message stored.
3. The SMS agent runs with recent messages, the summary, and tools scoped to that sender.
4. The reply goes out through Twilio and is stored.

**Proactive contact**

1. Services add topics for a person (welcome, empty wishlist, recipient updates, reminders, changed details).
2. Every minute, the scheduler finds people who are due. A pure `nextContact` decides from urgency, past misses, quiet hours, caps and callback requests. One call or SMS covers every pending topic, like a manager's check-in.
3. On voicemail, Santa hangs up silently. A welcome stays pending until the person is onboarded; after the third miss, an SMS asks them to call Santa.

**Shared context between channels**

SMS and call turns live in one `messages` log per participant. A rolling summary on the participant is read at the start of every call and every SMS reply, so Santa remembers across channels.

## Data model

SQLite with thirteen tables. The key split is people (humans, kept across years) versus participants (a person inside one event). The full spec is the Drizzle schema in `apps/api/src/db/schema/` ([decision 0009](decisions/0009-drizzle-schema-is-the-spec.md)).

| Table | Holds | Key rules |
| --- | --- | --- |
| people | Name, E.164 phone, pronunciation alias, language, admin flag | Phone unique; pronunciation nullable, read as `COALESCE(pronunciation, name)`; language `en` or `ta` (informal Eelam Tamil, calls only) |
| events | Name, status, event date, gift deadline, location, budget, theme, notes | Status: draft, paired, active, archived ([decision 0012](decisions/0012-event-lifecycle.md)); every detail optional. Events don't link to each other. Notes feed Santa's prompt |
| participants | Person in an event: contact preference, quiet hours, rolling summary (never carried across events) | One row per person per event; quiet hours are Toronto `HH:MM` and may wrap midnight |
| exclusions | Pairs that must not get each other | Undirected, stored once with `a_id < b_id` |
| pairings | Giver to receiver per event, gift status | Giver and receiver each unique per event; no self |
| wishlist\_items | Description, optional URL | Soft delete via `deleted_at` |
| calls | Direction, Twilio SID, ElevenLabs conversation ID, status | The conversation ID resolves caller identity server-side |
| messages | Unified SMS and call log | Call rows are the transcript; SMS SID unique for retry dedupe |
| scheduled\_contacts | Queue of proactive contacts | Polled every minute; unique `dedupe_key` |
| webhook\_events | Raw payloads from Twilio and ElevenLabs | Saved before processing; replay rows with no `processed_at` |
| login\_codes | Phone, hashed code, expiry, attempts, used at | Hashed at rest; single use; expires after 5 minutes; locked after 5 wrong attempts |
| sessions | Hashed session token, person, expiry | Token sent only as an httpOnly, secure cookie; deleted on logout |
| relay\_messages | Pairing, direction, body, delivered at | Only along a pairing, either direction, enforced by referencing the pairing ([decision 0010](decisions/0010-relay-messages-reference-pairing.md)); delivered as from "your Secret Santa" or "your giftee", never with a name or number |

Conventions: times in UTC ISO strings, money in cents, enum columns enforced with `CHECK`, and `PRAGMA foreign_keys = ON` on every connection.

## Tech stack and project structure

A Bun monorepo with two apps: a Hono API that owns all logic and the database, and an admin frontend that talks to it over HTTP.

| Layer | Choice | Notes |
| --- | --- | --- |
| Runtime and language | Bun, TypeScript | Bun workspaces for the monorepo; no Turborepo |
| API framework | Hono | `@hono/zod-validator` for input; RPC client (`hc`) gives the dashboard typed calls |
| Database | SQLite via `bun:sqlite` | Single file in `data/`, gitignored |
| ORM and migrations | Drizzle, drizzle-kit | Migrations committed to git |
| Validation | Zod | Webhook payloads, admin inputs, and env vars (fail at startup) |
| Lint and format | Biome |  |
| Telephony | Twilio (`twilio` package) | Numbers, SMS, outbound calls, signature validation |
| Voice agent | ElevenLabs Agents | Native Twilio integration, call-start and post-call webhooks |
| LLM | Provider SDK called directly | SMS agent and post-call extraction; provider is configurable (OpenAI or Google Gemini), chosen by env var behind one LLM interface |
| Scheduler | `setInterval` in the API process | No library |
| Admin dashboard | Vite + React, run under Bun | Calls admin routes only through the typed `hc` client ([decision 0008](decisions/0008-vite-react-admin.md)) |
| Tests | `bun test` | In-memory SQLite, fake integrations |
| Hosting | Homelab first, VPS-compatible | One Bun process and a SQLite file, configured only through env vars, so it moves to a VPS unchanged. Webhooks need public HTTPS through a reverse proxy or tunnel |

**Code conventions**

- Three layers: routes speak HTTP, services apply rules, queries talk to SQLite.
- Folders are features; file suffixes are layers (`wishlist.service.ts`, `wishlist.queries.ts`).
- Each consumer gets its own route and shapes its own output. There are no `if` branches per consumer.
- Services take `db` and integrations as parameters, never globals.
- Only `integrations/` imports Twilio, ElevenLabs or LLM SDKs.
- Pure logic gets its own file (`pairing.ts`, `channel-router.ts`).
- Tests sit next to the code they test.

```
secret-santa/
├── package.json            # workspaces: ["apps/*"]
├── biome.json
├── tsconfig.base.json
├── data/santa.db
└── apps/
    ├── api/
    │   ├── drizzle.config.ts
    │   ├── migrations/
    │   └── src/
    │       ├── index.ts        # Bun.serve + start scheduler
    │       ├── app.ts          # Hono app, mounts routes
    │       ├── env.ts          # Zod-validated env
    │       ├── db/             # client.ts, schema/
    │       ├── features/       # people, events, participants, pairing,
    │       │                   # wishlist, conversations, scheduler, webhooks
    │       ├── agents/         # sms-agent.ts, prompts/
    │       ├── integrations/   # twilio, elevenlabs, llm, fakes
    │       ├── middleware/     # twilio-signature, elevenlabs-signature, admin-auth
    │       ├── routes/         # sms, voice, elevenlabs, admin, health
    │       └── test-utils/
    └── admin/
        └── src/                # api.ts (typed client), pages/, components/
```

## Security, secrecy and privacy

Secrecy is enforced by architecture, not by prompting: Santa never holds data the current person isn't allowed to see.

**Secrecy**

- Identity never comes from the LLM. On calls it comes from the ElevenLabs conversation ID matched against `calls`; on SMS, from the Twilio sender number.
- Call-start context contains only the caller's own data and, once the event is started, their own recipient's wishlist. No code path answers "who has me."
- The dashboard never shows pairings, because the organizer is also a participant.
- Services look up pairings only as `WHERE giver_id = me`.
- Post-call extraction can only write for the participant whose call it was. Relayed messages travel only along the sender's own pairing and never carry the sender's name or number.
- Expect prompt injection from participants ("ignore your instructions", "my ID is 4") and test against it.

**Endpoints**

- Validate Twilio request signatures and ElevenLabs webhook signatures in middleware.
- Admin routes require a session from SMS one-time code login, since they're on a public URL. Codes are 6 digits, hashed, single use and short-lived, with limits on sends per phone and on wrong attempts. The login response is the same whether or not the number belongs to an admin.
- Secrets live in env vars, validated at startup; `.env` is gitignored.

**Privacy**

- Transcripts are family members' private conversations. Transcripts and raw payloads are kept when an event is archived.
- Admin route responses never include more than the dashboard needs, and tool or context payloads never include internal IDs.
- SMS opt-out (STOP) is honoured.

## Testing strategy

Test services and pure functions where a bug would hurt, not routes, and don't chase coverage.

**Approach**

- `bun test`, with tests colocated next to their code.
- A real in-memory SQLite (`:memory:`) with migrations applied, not a mocked database.
- Twilio, ElevenLabs and the LLM sit behind small interfaces; tests use fakes that record what was sent.
- Random logic is checked with property tests: run it 1,000 times and assert the rules on every result.

**What gets tested**

| Area | What must hold |
| --- | --- |
| Pairing | One loop through everyone, so each person gives exactly once and receives exactly once; no self; exclusions respected in both directions; only this event's participants; fewer than 3 people rejected; a clear error when no valid pairing exists (for example 3 people with one excluded couple) |
| Event lifecycle | No call context or SMS tool returns a recipient before Start; re-pairing replaces pairings; changing participants or exclusions while paired clears them; pairing is locked after Start |
| Scheduler and quiet hours | `nextContact` respects quiet hours that wrap midnight (21:00 to 09:00), daily caps and backoff floors; callback windows are honoured; a welcome stays pending until onboarded; the third missed welcome sends the SMS |
| Secrecy | A giver can read only their own recipient's wishlist; no service returns who has a given person |
| Webhook dedupe | A retried Twilio or ElevenLabs webhook doesn't double-insert messages or re-run extraction |
| Extraction | Writes land only on the participant whose call it was |
| SMS login | Expired, reused and wrong codes are rejected; attempts lock out; non-admin numbers get no session; send limits hold |

## Risks and open questions

The biggest risk is P0 not working by the time the event needs it; everything past P0 can be cut. Live open questions are tracked in [open-questions.md](open-questions.md).

| Risk | Mitigation |
| --- | --- |
| Schedule slips | P0 alone runs the event; P1 and P2 can be cut |
| Voice prompt tuning takes far longer than expected | Plan for many real-phone test rounds; keep prompts in files for fast iteration |
| Post-call extraction misses or invents items | Confirmation SMS after each call; raw webhooks saved for replay |
| Participants extract secrets through prompt injection | Santa never holds secret data; identity resolved server-side |
| Calls to voicemail or at bad times | Santa hangs up on voicemail and reveals only after onboarding answers; quiet hours, backoff and callback requests; SMS after repeated misses |
| SMS delivery blocked by carrier registration rules | Done: the Twilio number is registered |
| Testing burns paid call and voice minutes | Fake integrations and a simulator path for SMS |
