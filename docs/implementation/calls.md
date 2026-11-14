# Calls

Calls end to end, as of 2026-11-10. Outbound calls from the scheduler ([scheduler.md](scheduler.md)) reuse `buildCallContext` and the same post-call path. Payload details are in [integrations.md](integrations.md).

## Flow

1. **Call start** (`POST /webhooks/elevenlabs/call-start`, header `x-santa-secret`). `receiveCallStart` saves the raw payload, looks up the caller's participant from `caller_id` (their row in a non-archived event), inserts an inbound `calls` row keyed by the conversation ID, and returns the variables from `buildCallContext`. A retry returns the same context without a second row.
2. **During the call** Santa has only those variables ([decision 0015](../decisions/0015-call-control-tools.md)).
3. **Post-call** (`POST /webhooks/elevenlabs/post-call`, HMAC). The route answers 200 at once and `receivePostCall` runs after: save raw (kind `post_call:<type>`, deduped by conversation ID), ignore anything but `post_call_transcription`, find the call by conversation ID, then:
   - store the transcript as `messages` rows, once (skipped if the call already has messages);
   - run extraction, once (skipped if `calls.summary` is set), then in one transaction apply wishlist adds and removals, contact method, quiet hours, the rolling summary, `onboarded_at` on a reveal, `surprise_me_at` when they'd rather be surprised than make a list ([decision 0026](../decisions/0026-proactive-topics-and-contact-rules.md)), and the call summary. A reveal also queues the wishlist nudge ([scheduler.md](scheduler.md)). An answered call moves `participants.recipient_seen_item_id` up to the call's own `recipient_seen_item_id`, the recipient's list as it was when the call started. The call's `status` becomes `completed` only when extraction says they themself spoke (`spoke_with_them`), else `no_answer`; a transcript with no turns from their side is `no_answer` straight away. Nudges and the dashboard read it.

   If extraction throws, the webhook row keeps its error and a null `processed_at`, and rerunning `processPostCall` picks up where it stopped.

## Rules worth knowing

- **Unknown callers** get `known = "no"`, the fixed `first_message`, and every other variable empty. No `calls` row is written, so their post-call webhook finds nothing and writes nothing ([decision 0018](../decisions/0018-shared-instance-roles.md)).
- **The recipient** comes only from `findRecipientId`, which returns nothing until the event is `active` ([decision 0012](../decisions/0012-event-lifecycle.md)). `needs_welcome` is "yes" when there's a recipient and `onboarded_at` is null. An empty `my_wishlist` or `recipient_wishlist` reads "empty: they'd rather be surprised" when that person said so; it's the recipient's own data, like their wishlist. Items the giver hasn't been told about yet end in " (new)" ([scheduler.md](scheduler.md)).
- **Extraction can only write for the caller.** Its schema has no participant field; removals are positions in the caller's own numbered list, mapped to IDs in `planExtraction`. Its input has only the caller's own data, not their recipient's.
- **A reveal** sets `onboarded_at` only if the event is active and the caller has a recipient ([decision 0020](../decisions/0020-welcome-and-contact-rules.md)).
- **Memory** is the rolling summary plus the last 20 entries, where a call is one entry: its summary ([decision 0022](../decisions/0022-agent-context-window.md)). Calls not yet summarised are left out.
- **Names** reach Santa as people spell them, for the caller and their recipient. How they sound is the voice dictionary's job: every dashboard change to a person rewrites its rules (`features/people/`, [decision 0027](../decisions/0027-pronunciation-dictionary-and-keywords.md)). A rule matches the name exactly as written, so Tamil-script names in Tamil calls don't get it.
- **ASR keywords**: every known caller's call, inbound or outbound, sends `conversation_config_override.asr.keywords` with the words of their own and their recipient's names (`callKeywords`). The Security tab must allow the ASR keywords override; if it doesn't, ElevenLabs drops them without an error.
- **The prompt** goes out on every call as `conversation_config_override.agent.prompt.prompt`, rendered by `renderSantaPrompt` (`santa-prompt.ts`) ([decision 0023](../decisions/0023-prompt-override-and-screening.md)). It picks the sections from the call's state (`call_direction`, `needs_welcome`, `pairing_status`, `relay_news`), then fills the variables in one pass ([decision 0024](../decisions/0024-prompt-sections-and-tone.md)). Outbound calls send the same override through `voice.startCall`. The Security tab must allow the System prompt override, or ElevenLabs rejects the call.
- **Who called** is `call_direction`. Outbound calls also get `call_reasons`: the welcome, a callback they asked for, or a waiting message. `first_message` is picked in `call-context.ts` from the direction and whether the welcome is due.
- **Call screening** (iPhone, Pixel) only hits Santa's outbound calls, so only they get the screening section. It tells Santa a screener isn't voicemail and to answer it formally in English with no secrets, since its transcript shows on the screen.
- **Tamil** callers also get `conversation_config_override.agent.language = "ta"`. The agent's Security tab must allow the language override, or ElevenLabs rejects it. The Tamil instructions are in every prompt, so with `language_detection` on Santa can switch mid-call. The Tamil opening in `call-context.ts`, and the two scripted welcome lines, need Eelam versions from Anoch.

## Prompts

- `apps/api/src/agents/prompts/santa-voice.md` and `santa-voice/`: the base prompt and its sections, sent on every call. For dashboard previews, paste the base into the ElevenLabs agent with the `{{…_section}}` lines deleted. Agent config: first message `{{first_message}}`; tools `end_call`, `voicemail_detection` (empty message) and `language_detection`; a 900-second limit.
- Voice tags: the agent's voice model must support them (expressive mode), since the reveal line uses `[whispers]`. If it doesn't, Santa says the tag out loud.
- `apps/api/src/agents/prompts/call-extraction.md`: extraction instructions, imported as text. Per-field rules are `.describe()` on `extractionSchema`, which `zodTextFormat` sends as JSON Schema descriptions. Schemas must use `.nullable()` for OpenAI strict mode.
- `.md` imports are declared in `apps/api/src/text-imports.d.ts`, which `apps/admin/tsconfig.json` also includes because `AppType` reaches the API source.

## Not done yet

- Callback requests are extracted as `callback_at` and queued as topics ([scheduler.md](scheduler.md)). Relays aren't extracted yet; they come with the relay branch.
- Not tried on a real phone. Before the rehearsal: paste the prompt, set the agent config above, point both webhooks at the tunnel, and run test calls in English and Tamil, including a voicemail, a screened call (iPhone "Ask Reason for Calling", Pixel Call Screen) and an injection attempt.
