# Secret Santa Agent — PRD

Nov 9, 2026 · Anoch · scope updated Nov 10, 2026

> Source of truth for requirements. Changes to scope should be made here *and* recorded in [decisions/](decisions/).

## Overview

Santa is a phone-based Secret Santa organizer: participants talk to a voice Santa by phone call and SMS, with no app to install. Santa welcomes each person, learns how they want to be contacted, collects wishlists, reveals pairings, and sends reminders until gift day.

Organizers run their events from a web dashboard, where participants can also sign in to see their own details. One instance hosts several groups' events at once ([decision 0018](decisions/0018-shared-instance-roles.md)). The app is self-hosted in the homelab and kept portable to a VPS and implemented by Claude, with Anoch orchestrating and reviewing.

**Pitch:** Secret Santa where Santa actually calls you.

**Channels:** Twilio for phone numbers, calls and SMS. ElevenLabs for Santa's voice and the conversational agent on calls.

## Goals and non-goals

The goal is to run the 2026 family Secret Santa end to end by phone, without ever leaking who has whom. A friend's group runs its own event on the same instance as a test, and mustn't see the family's data. P0 is due by 2026-11-24; each organizer picks their own Start date.

**Goals**

- Run a full event: onboarding, wishlists, pairing, reveal, reminders.
- Keep pairings secret, even from participants actively trying to trick Santa.
- Reuse the app year over year: one long-running app, with each year as a new event.
- Shared context: Santa remembers what you said by SMS when you call, and the reverse.
- Reviewable code: clear layering and tests where bugs would hurt, so every change Claude makes is easy to review and maintain.

**Non-goals for v1**

- Public sign-up. The superadmin creates events and assigns organizers; organizers add participants.
- Messaging on the web. Relays happen by SMS and call only.
- Time zones. Everyone is in Toronto.
- Tamil by SMS. Tamil speakers (informal Eelam Tamil) talk to Santa by call; SMS is always English.
- Learning pronunciation automatically from audio, or IPA phonemes. Aliases only.
- Data tools during voice calls. Reads are injected at call start and writes happen after the call. Only ElevenLabs' built-in call control (such as end call) is used.
- Turborepo or other build orchestration.

## Users and roles

There are three roles. Everyone signs in to the web dashboard with the same SMS one-time code; participants mostly use the phone. Full rules are in [decision 0018](decisions/0018-shared-instance-roles.md).

| Role | Who | Interface | Can do | Never sees |
| --- | --- | --- | --- | --- |
| Participant | Anyone in a non-archived event | Calls and SMS with Santa; simple web view | Set contact method and quiet hours, manage own wishlist, see own recipient and their wishlist once the event is active, relay questions by SMS or call | Who has them |
| Organizer | Assigned per event; needn't be a participant | Web dashboard | Set up their own events: details, participants (added by phone number), exclusions, pairing, Start; see per-participant progress | Pairings, wishlist contents, messages, other events |
| Superadmin | Anoch (`people.is_admin`) | Web dashboard | Create events and assign organizers; see everything else, including wishlists; replay failed webhooks | Pairings, message contents |

A person is identified only by the phone number they call or text from, and a number is in at most one non-archived event at a time. Organizers and the superadmin are usually participants too, and get no special access through the phone.

## User journeys

A participant's season runs from Santa's first call to gift day, in this order.

1. **Setup (organizer).** The superadmin creates the event and assigns its organizer. The organizer adds participants by phone number (optionally presetting each one's contact method) and adds exclusions. Participants can already call or text Santa about their wishlist; nobody hears a pairing yet. Every detail (date, deadline, location, budget, theme, notes) is optional and can change up to the last minute.
2. **Pairing.** The organizer runs pairing. It makes one loop through everyone, respects exclusions, and never pairs someone with themselves. It can be re-run until Start, and nobody can hear a pairing before then.
3. **Start.** The organizer presses Start, and Santa begins calling everyone.
4. **Welcome call.** Santa greets each participant by name with the right pronunciation, in their language, and explains the event using whatever details are set. Santa then asks:
   - How they want to be contacted: calls only, SMS only, or calls only when it's important.
   - Their quiet hours, defaulting to 9pm to 9am.

   Once they've answered, and after checking they're somewhere private, Santa tells them who they have. Everyone gets this call. If they miss it, Santa texts that it tried calling and calls once more the next day; if they miss that too, Santa sends the welcome by text ([decision 0034](decisions/0034-two-welcome-calls.md)). Quiet hours are never broken.
5. **Wishlist.** Participants tell Santa what they want, by call or SMS. Each item is a spoken description plus an optional link. After a call, an SMS confirms what was added.
6. **Shopping.** Givers ask Santa what their person wants, by call or SMS. Either side can send an anonymous question or reply through Santa by SMS or call, like asking for a clothing size ([decision 0021](decisions/0021-relays-in-mvp.md)). Santa reminds people with empty wishlists and anyone close to the gift deadline.
7. **Gift day.** The event ends, and the organizer archives it. Its participants' numbers are then free to join another event.

## Functional requirements

P0 is the usable MVP, P1 completes the proactive Santa, and P2 is stretch. Build in that order. Progress is tracked in [status.md](status.md).

| Area | Requirement | Priority |
| --- | --- | --- |
| Calls | Inbound calls: the Twilio number routes to the ElevenLabs Santa agent, and the caller is identified by phone number. Unknown numbers get one fixed line and nothing else | P0 |
| Calls | Call-start context: the server injects the caller's name, event details and notes, their own wishlist, their recipient and that wishlist (once active), the rolling summary and the last 20 entries ([decision 0022](decisions/0022-agent-context-window.md)) | P0 |
| Calls | Post-call processing: save the transcript, extract writes (wishlist items, preferences, callback requests, relays, whether the reveal happened) with an LLM, write the call summary and update the rolling summary | P0 |
| Calls | Voicemail: Santa recognises the greeting and hangs up silently, using ElevenLabs' built-in end-call tool ([decision 0015](decisions/0015-call-control-tools.md)) | P0 |
| Onboarding | Welcome call asks contact method (call, sms, important\_only; the organizer may preset it, the answer wins) and quiet hours, then reveals the recipient. Everyone gets it ([decision 0020](decisions/0020-welcome-and-contact-rules.md)) | P0 |
| SMS | Inbound SMS handled by an LLM agent whose tools are scoped to the sender. Unknown numbers get one fixed reply | P0 |
| Wishlist | Add and remove items. Description required, URL optional; a link-only item gets a generated description | P0 |
| Pairing | Random pairing as one loop through everyone: at least 3 people, no self, exclusions respected, a clear error when no valid pairing exists. Re-runnable until Start; never shown on the dashboard | P0 |
| Pairing | Start: unlock pairings and begin the welcome calls | P0 |
| Relay | Anonymous questions and replies between giver and receiver, by SMS and call, paraphrased and delivered by Santa ([decision 0021](decisions/0021-relays-in-mvp.md)) | P0 |
| Auth | SMS one-time code login for every role: enter a phone number, receive a 6-digit code by SMS, exchange it for a session cookie | P0 |
| Dashboard | Superadmin: create events, assign organizers, see everything but pairings and message contents ([decision 0018](decisions/0018-shared-instance-roles.md)) | P0 |
| Dashboard | Organizer: their events' details, participants (added by phone number, people editable once added), exclusions, pairing, Start, and per-participant progress | P0 |
| Dashboard | Participant: event details, own contact method and quiet hours, own wishlist, and their recipient's name and wishlist once active | P0 |
| Reliability | Save raw webhooks before processing; dedupe retries by external ID | P0 |
| Reliability | Limits from env: calls per instance and per person per day, SMS agent replies, login code sends, call length ([decision 0020](decisions/0020-welcome-and-contact-rules.md)) | P0 |
| Scheduler | Loop every minute over a queue of topics per person; one contact covers every pending topic ([decision 0014](decisions/0014-smart-scheduler-in-p0.md)) | P0 |
| Scheduler | Smart retry: urgency, spaced-out retries after misses, quiet hours always respected, daily caps; a welcome is done only once revealed on a call (or in an SMS welcome, [decision 0026](decisions/0026-proactive-topics-and-contact-rules.md)); after the first missed welcome call a text says Santa tried calling; after the second, the welcome goes by text ([decision 0034](decisions/0034-two-welcome-calls.md)) | P0 |
| Scheduler | Callback requests from calls ("call me at 7", "between 5 and 8", "in a couple of days") override backoff, never quiet hours | P0 |
| Calls | Confirmation SMS after extraction, listing what changed | P1 |
| Scheduler | Contact rules: 2 days between proactive calls, a channel router (preference and fixed topic priority decide call or SMS), texts only after an exhausted welcome, the welcome plan stops at the gift deadline, a text from the participant covers waiting information topics ([decision 0026](decisions/0026-proactive-topics-and-contact-rules.md)) | P1 |
| Onboarding | Welcome by SMS when the participant texts first; it counts as onboarded | P1 |
| Reminders | Topics: wishlist nudges sized to the time left, new items from your recipient, one deadline heads-up, a goodbye call the day before the event, off by default ([decision 0032](decisions/0032-goodbye-off-by-default.md)). No gift-buying reminders | P1 |
| Announcements | Organizer sends a verbatim, one-way text to everyone or one person; editing details after Start offers one | P1 |
| Dashboard | Organizer: a "Needs attention" label per participant (couldn't reach, wishlist empty, not answering) | P1 |
| Voice | Per-person pronunciation alias applied to Santa's voice, through one ElevenLabs pronunciation dictionary the API keeps in sync ([decision 0027](decisions/0027-pronunciation-dictionary-and-keywords.md)) | P1 |
| Dashboard | Superadmin: replay failed webhooks | P1 |
| Dashboard | Organizer: bulk-paste participants (`Name, phone` per line) | P1 |
| Gifts | Track gift status (bought, delivered) | P2 |

## Architecture

One API owns every rule and all data; phones, ElevenLabs and the dashboard only reach it through routes.

```
 Phone ──► Twilio ──(call audio)──► ElevenLabs agent ──(call-start / post-call webhooks)──┐
   │          │                                                                           ▼
   │          └──────────────(SMS webhook, call status)──────────────────────────────►  API (Hono) ──► SQLite
   │                                                                                     ▲
 Browser ───► Web dashboard ────(dashboard routes, typed hc client)─────────────────────┘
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
3. On voicemail, Santa hangs up silently. A welcome stays pending until the person is onboarded; after the first miss a text says Santa tried calling, and after the second the welcome goes by text.

**Shared context between channels**

SMS and call turns live in one `messages` log per participant. A rolling summary on the participant is read at the start of every call and every SMS reply, so Santa remembers across channels.

## Data model

SQLite with fourteen tables. The key split is people (humans, kept across years) versus participants (a person inside one event). The full spec is the Drizzle schema in `apps/api/src/db/schema/` ([decision 0009](decisions/0009-drizzle-schema-is-the-spec.md)).

| Table | Holds | Key rules |
| --- | --- | --- |
| people | Name, E.164 phone, pronunciation alias, language, superadmin flag (`is_admin`) | Shared across events; no role but the superadmin can list them. Phone unique; pronunciation nullable, used only by the voice dictionary, so Santa's context always has the real name ([decision 0027](decisions/0027-pronunciation-dictionary-and-keywords.md)); language `en` or `ta` (informal Eelam Tamil, calls only) |
| events | Name, status, event date, gift deadline, location, budget, theme, notes | Status: draft, paired, active, archived ([decision 0012](decisions/0012-event-lifecycle.md)); every detail optional. Events don't link to each other. Notes feed Santa's prompt |
| participants | Person in an event: contact preference, quiet hours, rolling summary (never carried across events) | One row per person per event; a phone is in at most one non-archived event; quiet hours are Toronto `HH:MM` and may wrap midnight |
| event\_organizers | Who organizes which event | Organizers needn't be participants ([decision 0018](decisions/0018-shared-instance-roles.md)) |
| exclusions | Pairs that must not get each other | Undirected, stored once with `a_id < b_id` |
| pairings | Giver to receiver per event, gift status | Giver and receiver each unique per event; no self |
| wishlist\_items | Description, optional URL | Soft delete via `deleted_at` |
| calls | Direction, Twilio SID, ElevenLabs conversation ID, status | The conversation ID resolves caller identity server-side |
| messages | Unified SMS and call log | Call rows are the transcript; SMS SID unique for retry dedupe; relay rows carry `relay_line`; login codes are never stored ([decision 0022](decisions/0022-agent-context-window.md)) |
| scheduled\_contacts | Queue of proactive contacts | Polled every minute; unique `dedupe_key` |
| webhook\_events | Raw payloads from Twilio and ElevenLabs | Saved before processing; replay rows with no `processed_at` |
| login\_codes | Phone, hashed code, expiry, attempts, used at | Hashed at rest; single use; expires after 5 minutes; locked after 5 wrong attempts |
| sessions | Hashed session token, person, expiry | Token sent only as an httpOnly, secure cookie; deleted on logout |
| relay\_messages | Pairing, direction, body, delivered at | Only along a pairing, either direction, enforced by referencing the pairing ([decision 0010](decisions/0010-relay-messages-reference-pairing.md)); delivered as from "your Secret Santa" or "the person you're buying for", never with a name or number |

Conventions: times in UTC ISO strings, money in cents, enum columns enforced with `CHECK`, and `PRAGMA foreign_keys = ON` on every connection.

## Tech stack and project structure

A Bun monorepo with two apps: a Hono API that owns all logic and the database, and a web frontend that talks to it over HTTP.

| Layer | Choice | Notes |
| --- | --- | --- |
| Runtime and language | Bun, TypeScript | Bun workspaces for the monorepo; no Turborepo |
| API framework | Hono | `@hono/zod-validator` for input; RPC client (`hc`) gives the dashboard typed calls |
| Database | SQLite via `bun:sqlite` | Single file in `data/`, gitignored |
| ORM and migrations | Drizzle, drizzle-kit | Migrations committed to git |
| Validation | Zod | Webhook payloads, dashboard inputs, and env vars (fail at startup) |
| Lint and format | Biome |  |
| Telephony | Twilio (`twilio` package) | Numbers, SMS, outbound calls, signature validation |
| Voice agent | ElevenLabs Agents | Native Twilio integration, call-start and post-call webhooks |
| LLM | OpenAI SDK called directly | SMS agent and post-call extraction, behind one LLM interface; one model env var per job ([decision 0017](decisions/0017-openai-only.md)) |
| Scheduler | `setInterval` in the API process | No library |
| Web dashboard | Vite + React, run under Bun, served by the API | One app for all three roles; calls dashboard routes only through the typed `hc` client ([decisions 0008](decisions/0008-vite-react-admin.md), [0019](decisions/0019-cloudflare-tunnel-single-origin.md)) |
| Tests | `bun test` | In-memory SQLite, fake integrations |
| Hosting | Railway, from a Dockerfile | One Bun process and a SQLite file on a volume, configured only through env vars. Deploys on every push to `main` once CI passes ([decision 0030](decisions/0030-railway-hosting.md)). A Cloudflare quick tunnel for local development ([decision 0019](decisions/0019-cloudflare-tunnel-single-origin.md)) |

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
    │       ├── middleware/     # twilio-signature, elevenlabs-signature, session-auth
    │       ├── routes/         # sms, voice, elevenlabs, dashboard, health
    │       └── test-utils/
    └── admin/                  # the web dashboard for all roles (folder name kept)
        └── src/                # api.ts (typed client), pages/, components/
```

## Security, secrecy and privacy

Secrecy is enforced by architecture, not by prompting: Santa never holds data the current person isn't allowed to see.

**Secrecy**

- Identity never comes from the LLM. On calls it comes from the ElevenLabs conversation ID matched against `calls`; on SMS, from the Twilio sender number.
- Call-start context contains only the caller's own data and, once the event is started, their own recipient's wishlist. No code path answers "who has me."
- No dashboard role sees pairings or message contents, because organizers and the superadmin are usually participants too. Organizers see only their own events ([decision 0018](decisions/0018-shared-instance-roles.md)).
- Services look up pairings only as `WHERE giver_id = me`. The one exception is `findPairingAsReceiver` in `relay.queries.ts`, used only by `sendRelay`, which finds the pairing where the sender is the receiver and returns nothing about the giver ([decision 0021](decisions/0021-relays-in-mvp.md)).
- Post-call extraction can only write for the participant whose call it was. Relayed messages travel only along the sender's own pairing and never carry the sender's name or number.
- Expect prompt injection from participants ("ignore your instructions", "my ID is 4") and test against it.

**Endpoints**

- Validate Twilio request signatures and ElevenLabs webhook signatures in middleware.
- Dashboard routes require a session from SMS one-time code login, since they're on a public URL, and are scoped to the session's role and person. Codes are 6 digits, hashed, single use and short-lived, with limits on sends per phone and on wrong attempts. The login response is the same for every number.
- Secrets live in env vars, validated at startup; `.env` is gitignored.

**Privacy**

- Transcripts are family members' private conversations. Transcripts and raw payloads are kept when an event is archived.
- Dashboard route responses never include more than the page needs, and tool or context payloads never include internal IDs.
- SMS opt-out (STOP) is enforced by Twilio; a blocked send shows as a channel failure ([decision 0020](decisions/0020-welcome-and-contact-rules.md)).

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
| Scheduler and quiet hours | `nextContact` never contacts inside quiet hours, including ones that wrap midnight (21:00 to 09:00) and callback requests; daily caps and retry spacing hold; callback windows are honoured; a welcome stays pending until revealed on a call or in an SMS welcome; the first missed welcome call sends the "tried calling" text; the second sends the welcome by text, which onboards them |
| Secrecy | A giver can read only their own recipient's wishlist; no service returns who has a given person; a reply to your Secret Santa returns and sends nothing that identifies the giver, including under injection attempts; a relay containing the sender's name is rejected |
| Roles | An organizer gets nothing from another event; a participant gets only their own data; no role gets pairings or message contents; a phone can't join a second non-archived event |
| Relays | A reply on the line cancels the pending call topic; relay SMS waits out quiet hours |
| Webhook dedupe | A retried Twilio or ElevenLabs webhook doesn't double-insert messages or re-run extraction |
| Extraction | Writes land only on the participant whose call it was |
| SMS login | Expired, reused and wrong codes are rejected; attempts lock out; numbers with no role get no session; send limits hold |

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
