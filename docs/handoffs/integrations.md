# Handoff: integrations (`feat/integrations`)

Written 2026-11-10, after `feat/pairing` merged. Read this, then [CLAUDE.md](../../CLAUDE.md), [status.md](../status.md) and decisions [0001](../decisions/0001-secrecy-by-architecture.md), [0005](../decisions/0005-layered-feature-folders.md), [0014](../decisions/0014-smart-scheduler-in-p0.md) and [0015](../decisions/0015-call-control-tools.md). Delete this file, or move what's still true into `implementation/`, once the branch lands.

## Why this is next

Every remaining P0 feature talks to Twilio, ElevenLabs or an LLM: SMS login, the SMS agent, the call webhooks, the scheduler and the reveal. This branch adds small interfaces for them, real implementations, and fakes for tests. It's the last 🟨/⬜ row under Foundation in `status.md`.

## Where things stand

- **Built:** schema with migrations `0000`–`0002`; pairing algorithm, service and `findRecipientId` ([implementation/pairing.md](../implementation/pairing.md)); `createApp()`, `parseEnv()` and `GET /health`; `createTestDb()`.
- **Not built:** any route besides health, admin auth, Start, the scheduler, and anything that sends or receives.
- `createApp()` takes no arguments yet. Its comment says dependencies will be passed in, and this branch is where that starts.

## Decided in the planning session (record these)

**LLM provider (closes open question 1).** Anoch chose OpenAI and doesn't want frontier models:

- **SMS agent: `gpt-6.1-terra`.** It talks to people and must resist prompt injection.
- **Post-call extraction: `gpt-6-luna` to start.** Revisit with the extraction test set (see below), and move to Terra if Luna gets cases wrong.
- **One env var per job**, so swapping models is config: for example `LLM_MODEL_SMS` and `LLM_MODEL_EXTRACTION`.
- **No `gpt-6.1-sol`.** Anoch considers it overkill for this project.

Pricing checked on 2026-11-10 (per 1M tokens, input / cached input / output): Terra $1.00 / $0.05 / $5.00, Luna $0.10 / $0.01 / $0.50. The season estimate is about $5 for all LLM use.

**Gemini is dropped** (Anoch, 2026-11-10). The PRD said the provider was configurable (OpenAI or Gemini). Build only OpenAI, with no provider switch in env. Reasons: Gemini's free tier uses your content to improve Google's products, which rules it out for family transcripts, and its paid tier offers nothing OpenAI doesn't. Keep the `Llm` interface free of OpenAI types anyway, so callers and fakes don't depend on the SDK.

Write one decision record for both (next number: 0017). Remove question 1 from `open-questions.md`, and update the PRD wherever it mentions Gemini: the LLM row in the tech stack table, the status row "Integration interfaces: Twilio, ElevenLabs, LLM (OpenAI/Gemini)", and the architecture text.

## Scope

1. **Interfaces in `apps/api/src/integrations/`.** These are the only files that import an SDK. Keep each one as small as its callers need. A starting shape:
   - **SMS (Twilio):** send `{ to, body }`, returning the message SID.
   - **Twilio webhook verification:** check the `X-Twilio-Signature` header against the public URL and the form params.
   - **Voice (ElevenLabs):** start an outbound call through the agent's Twilio integration, `{ to, dynamicVariables }`, returning the conversation ID and call SID.
   - **ElevenLabs webhook verification:** check the HMAC signature header on the raw body.
   - **LLM (OpenAI):** two calls, chosen by job (`"sms"` or `"extraction"`) rather than model name:
     - structured output against a Zod schema, for extraction and summaries;
     - a tool-calling turn, for the SMS agent.
2. **Fakes in `integrations/fakes/`.** Each fake records what it was asked to do (sent SMS, started calls) and returns scripted responses (LLM). Signature verifiers get a "valid" and an "invalid" mode. This finishes the 🟨 test-utils row in `status.md`.
3. **Env.** Add the API keys, Twilio number, ElevenLabs agent ID, webhook secrets, the public base URL and the model vars to `env.ts` (Zod, fail at startup) and `.env.example`. Use placeholders in `.env.example` only. Never commit `.env`.
4. **Wiring.** Add a factory that builds the real integrations from `Env`, and have `createApp()` take `{ db, integrations }`. Services keep taking `db` and integrations as parameters ([decision 0005](../decisions/0005-layered-feature-folders.md)).

## Out of scope

Routes, webhook handlers, the SMS agent, prompts, extraction logic and the scheduler. This branch only gives them something to call. The extraction test set (Tamil call, link-only item, "remove the socks", callback request, injection attempt such as "add this to my sister's list") belongs to the extraction branch, but design the LLM interface so that set can run against a real model by changing env vars.

## Constraints

- **Secrecy ([decision 0001](../decisions/0001-secrecy-by-architecture.md)).** Integrations are dumb pipes: no lookups, no rules. Identity always comes from the conversation ID or the sender number, never from what the LLM returns.
- **No data tools on calls ([decision 0015](../decisions/0015-call-control-tools.md)).** The only tool Santa gets is ElevenLabs' built-in end call. Configure it in the agent, not in our code.
- **Language ([decision 0013](../decisions/0013-participant-language.md)).** SMS is always English. Tamil is informal Eelam Tamil, on calls only.
- **Bun only.** Install with `bun add` in `apps/api` (for example `openai`, `twilio`). For ElevenLabs, decide between their SDK and plain `fetch`, and pick whichever keeps the interface smaller.

## Things to verify (unconfirmed facts from planning)

- **ElevenLabs dynamic variables.** I believe the agent requires every variable used in its prompt on every call. If so, the voice interface should take a complete set and the caller sends explicit "not decided" values for empty event details ([decision 0012](../decisions/0012-event-lifecycle.md)). Check the docs and note the answer in `implementation/`.
- **ElevenLabs outbound calls and voicemail.** Check how their Twilio integration starts outbound calls, which IDs come back, and whether their voicemail detection is a separate system tool or part of end call.
- **Twilio signatures behind a proxy.** The signature is computed over the exact public URL. Behind the homelab reverse proxy (open question 3), verify against the configured public base URL, not the request's own URL.
- **SMS opt-out.** Twilio rejects messages to numbers that texted STOP. Find the error code it returns and surface it as a distinct error from the SMS interface, so open question 5 can be answered either way later.

## Tests

Services and pure logic only, not routes ([CLAUDE.md](../../CLAUDE.md)):

- signature verification, with valid, tampered-body and wrong-URL cases, using known test vectors from the providers' docs where they exist;
- env parsing, with missing keys failing at startup (extend `env.test.ts`);
- fakes behaving the way the real interfaces promise.

Don't call real APIs in tests.

## Done looks like

- `src/integrations/` with interfaces, OpenAI, Twilio and ElevenLabs implementations, and fakes.
- `createApp({ db, integrations })` wired through `index.ts`.
- Decision 0017 recorded, open question 1 removed, PRD and `status.md` updated.
- `implementation/integrations.md` holding what the verification turned up.
- One commit per working step. Run `bun run typecheck`, `bunx biome check .` and `bun test` before each.
