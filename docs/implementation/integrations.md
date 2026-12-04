# Integrations

`apps/api/src/integrations/` is the only place that imports an SDK. `types.ts` holds the interfaces (no SDK types), `index.ts` builds the real ones from `Env`, and `fakes/` has recording fakes for tests. `createApp({ db, integrations })` receives them; services take what they need as parameters ([decision 0005](../decisions/0005-layered-feature-folders.md)).

| Interface | Real implementation | Fake |
| --- | --- | --- |
| `Sms.send({ to, body })` → `{ sid }` | `twilio` SDK, from `TWILIO_PHONE_NUMBER` | `FakeSms`: `sent[]`, `failNext` |
| `Voice.startCall({ to, dynamicVariables })` → `{ conversationId, callSid }` | Plain `fetch` to ElevenLabs | `FakeVoice`: `calls[]`, `failNext` |
| `Voice.setPronunciations(rules)` | Plain `fetch` to ElevenLabs | `FakeVoice`: `pronunciations[]`, `failNext` |
| `Llm.generateObject` / `Llm.runTools` | `openai` SDK, Responses API | `FakeLlm`: scripted `objects[]` and `turns[]`, recorded requests |
| `WebhookVerifier` (`verify`) | Below | `fakeVerifier("valid" \| "invalid")` |

Verified 2026-11-10 against the ElevenLabs docs and the source of `@elevenlabs/elevenlabs-js` 2.77.0.

## Twilio

- **Signatures** use the legacy scheme: base64 HMAC-SHA1 of the full URL plus the sorted form params, keyed by the auth token. `verify.twilio` takes the path and query and joins it to `PUBLIC_BASE_URL`, because behind the Cloudflare Tunnel the request's own URL isn't the one Twilio signed ([decision 0019](../decisions/0019-cloudflare-tunnel-single-origin.md)). The test uses the worked example from Twilio's docs (`0/KCTR6DLpKmkAf8muzZqo1nDgQ=`).
- **STOP** is left to Twilio ([decision 0020](../decisions/0020-welcome-and-contact-rules.md)). A send to an opted-out number throws like any other failure.

## ElevenLabs

**Outbound calls.** `POST https://api.elevenlabs.io/v1/convai/twilio/outbound-call` with header `xi-api-key` and body `agent_id`, `agent_phone_number_id` (`ELEVENLABS_PHONE_NUMBER_ID`, the Twilio number as imported into ElevenLabs), `to_number` and `conversation_initiation_client_data` (`dynamic_variables` plus `conversation_config_override.agent.prompt.prompt`, `agent.language` for Tamil, and `asr.keywords` for the names, [decision 0027](../decisions/0027-pronunciation-dictionary-and-keywords.md)). The response is `{ success, message, conversation_id, callSid }`. Note the camelCase `callSid`. Both IDs are optional in their schema, so `startCall` throws if either is missing.

**Dynamic variables must be complete.** The call-start response "must contain all dynamic variables defined for the agent", and the agent's placeholder defaults are only used in testing, not in production calls. So every call (outbound start and inbound call-start) sends the full set, with explicit "not decided yet" values for empty event details ([decision 0012](../decisions/0012-event-lifecycle.md)). Built-in `system__*` variables (`system__caller_id`, `system__called_number`, `system__call_sid`, `system__conversation_id`, time variables) are filled by ElevenLabs.

**Call-start webhook (inbound calls).** ElevenLabs POSTs JSON `{ caller_id, called_number, agent_id, call_sid, conversation_id }` and expects `{ "type": "conversation_initiation_client_data", "dynamic_variables": {…}, "conversation_config_override": {…} }` (max 256 KB). Overrides are per field: anything left out keeps the agent's setting, but an override whose Security toggle is off makes ElevenLabs throw. The docs don't say whether `{{variables}}` are filled in inside an overridden prompt, so we send it already filled. A failed or slow response can stop the call from starting, so keep it fast. It isn't HMAC-signed. Authentication is a custom header configured in the ElevenLabs agents settings: set a header there carrying `ELEVENLABS_CALL_START_SECRET`, and `verify.elevenLabsCallStart` compares it in constant time. The header is `x-santa-secret` (see [calls.md](calls.md)).

**Post-call webhook.** Header `ElevenLabs-Signature: t=<unix seconds>,v0=<hex>`, where hex is HMAC-SHA256 of `` `${t}.${rawBody}` `` keyed by `ELEVENLABS_WEBHOOK_SECRET`. Signatures older than 30 minutes are rejected (the SDK's window). Verify on the raw body before parsing. Payload: `{ type, event_timestamp, data }`, with `type` one of `post_call_transcription`, `post_call_audio`, `call_initiation_failure`; `data` has `agent_id`, `conversation_id`, `status`, `transcript`, `metadata`, `analysis` and `conversation_initiation_client_data` (whose `dynamic_variables` include the `system__` ones). A `call_initiation_failure` has `conversation_id`, `failure_reason` (`busy`, `no-answer` or `unknown`; Twilio's `failed` arrives as `unknown`) and the telephony provider's `metadata`, and no transcript. It isn't sent for voicemail or a screener, since those calls connected. Retries are off by default; if enabled, they resend the identical payload up to 5 times, and only on 5xx, 429, 408 or timeouts. Return 200 quickly: ten failures in a row can auto-disable the webhook.

**Pronunciation dictionary** ([decision 0027](../decisions/0027-pronunciation-dictionary-and-keywords.md)). `setPronunciations` sends `POST /v1/pronunciation-dictionaries/{ELEVENLABS_PRONUNCIATION_DICTIONARY_ID}/set-rules` with `{ rules: [{ string_to_replace, type: "alias", alias }] }`, which replaces every rule and returns the new `version_id`. Then `GET /v1/convai/agents/{agent_id}`, and `PATCH` the same path with the whole `conversation_config` sent back and only `tts.pronunciation_dictionary_locators` changed: our `{ pronunciation_dictionary_id, version_id }` swapped in, other dictionaries kept. The docs don't say whether PATCH merges, hence the full config; nor whether a locator follows newer versions, hence the re-point every time. An empty rule list skips `set-rules` and only removes our locator. Rules default to case-sensitive and whole-word.

**Agent config (in the ElevenLabs dashboard, not code):**
- System tools `end_call` and `voicemail_detection` ([decision 0015](../decisions/0015-call-control-tools.md)). `voicemail_detection` is its own tool; leave its `voicemail_message` empty so Santa hangs up without a message.
- Maximum conversation duration: 15 minutes ([decision 0020](../decisions/0020-welcome-and-contact-rules.md)). The API exposes it as `conversation.max_duration_seconds` (900); set it on the agent.
- Twilio's own answering machine detection (`telephony_call_config.twilio_machine_detection`) is billed separately and not used.

## OpenAI

- One model per job, from `LLM_MODEL_SMS` and `LLM_MODEL_EXTRACTION` ([decision 0017](../decisions/0017-openai-only.md)). To run the extraction test set against a real model, set the env vars and pass `createIntegrations(env).llm` instead of the fake.
- `generateObject` uses `responses.parse` with `zodTextFormat`, which needs strict-compatible schemas: use `.nullable()`, not `.optional()`. The result is parsed again with the caller's schema.
- `runTools` makes one Responses call with tools from `zodResponsesFunction`; the caller runs the tools and loops, passing `tool_call` and `tool_result` items back.
- Every request sets `store: false`, so family conversations aren't kept by OpenAI.
