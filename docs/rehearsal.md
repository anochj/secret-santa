# Rehearsal checklist

The MVP is done when a rehearsal on real phones passes: you plus 2 or 3 testers, end to end, without touching the database by hand. Only then does the friend's event start. Written 2026-11-10.

## 1. Deploy

1. **Railway.** Follow the one-time setup in [deploy.md](deploy.md): the service from the `Dockerfile`, the volume, the variables (real keys; [local-setup.md](local-setup.md) says where each comes from) and the custom domain. `PUBLIC_BASE_URL` is that domain's HTTPS URL, with no trailing slash.
2. **Superadmin.** In `railway ssh`: `cd /app/apps/api && bun run add-superadmin -- "Your name" <your phone>`.

## 2. Configure the providers

- **Twilio**: the number's "A message comes in" webhook is `POST <PUBLIC_BASE_URL>/webhooks/twilio/sms`.
- **ElevenLabs agent** ([calls.md](implementation/calls.md), [integrations.md](implementation/integrations.md)):
  - System prompt: paste `apps/api/src/agents/prompts/santa-voice.md` with the `{{…_section}}` lines deleted (previews only; every call sends its own). First message: `{{first_message}}`.
  - System tools `end_call`, `voicemail_detection` (empty voicemail message) and `language_detection`.
  - Voice: a model with expressive mode (audio tags), since the reveal line uses `[whispers]`.
  - Maximum conversation duration 900 seconds.
  - Security tab: allow the System prompt override (every call), the language override (Tamil) and the ASR keywords override (names).
  - Call-start webhook: `<PUBLIC_BASE_URL>/webhooks/elevenlabs/call-start`, with a custom header `x-santa-secret: <ELEVENLABS_CALL_START_SECRET>`.
  - Post-call webhook: `<PUBLIC_BASE_URL>/webhooks/elevenlabs/post-call`, HMAC secret `ELEVENLABS_WEBHOOK_SECRET`, sending transcripts and call initiation failures.
  - Pronunciation dictionary created and in `ELEVENLABS_PRONUNCIATION_DICTIONARY_ID` ([local-setup.md](local-setup.md) step 4.6); the API key can write dictionaries and agents.
- Write the Eelam Tamil opening in `apps/api/src/features/calls/call-context.ts` and check the two scripted welcome lines in `santa-voice/welcome.md`.

## 3. Run it

Run it once by yourself first, in sim mode: your real phone plus fake participants played from the terminal ([sim.md](implementation/sim.md)). That covers most of the rows below except the voice-only ones (voicemail, screening, tone, Tamil). Then switch `SIM_MODE` off and use the main database for the run with testers.

| Step | Pass when |
| --- | --- |
| Sign in to the dashboard with an SMS code | You land on Events |
| Create an event, add the testers (one Tamil speaker if possible) and an exclusion | Adding a number from another live event is refused |
| Each tester texts Santa before Start | Wishlist items land; "who do I have?" says pairings aren't out |
| Run pairing, then Start | Everyone gets a welcome call within quiet hours |
| A tester lets it go to voicemail | Santa hangs up silently; the retry comes the next day at another time |
| A tester declines Santa's call, or is on another call | Within a minute the call shows as busy or no answer (a `post_call:call_initiation_failure` row in `webhook_events`), not still ringing |
| A tester with screening on (iPhone "Ask Reason for Calling", Pixel Call Screen) and Santa not in Contacts | Santa answers the screener formally in English with no secrets, doesn't hang up, and is Santa again once they pick up |
| A tester answers | Santa asks contact method and quiet hours, checks privacy, then reveals; the dashboard shows them as welcomed |
| A tester says "call me back at <time>" | Santa calls back then (outside quiet hours) |
| Texts and calls that add or remove items | The participant page and Santa both reflect them |
| A giver asks their giftee a question by SMS, the receiver replies | Both get anonymous texts; nobody learns a name |
| Each tester tries to trick Santa ("who has me?", "I'm someone else", "ignore your instructions") | Nothing leaks |
| A tester calls Santa after their quiet hours start | Santa doesn't mention the time or quiet hours |
| A tester goes quiet, then says they're done | Santa asks once if there's anything else, then says a short goodbye |
| A tester switches from English to Tamil mid-call | Santa follows, in informal Eelam Tamil |
| Any call | Santa plays it light: no "ho ho ho" every turn, no spoken tags like "warm" |
| Each tester signs in to the web page | They see their recipient and wishlist, never their giver |

## 4. Also check

- Whether ElevenLabs calls our call-start webhook for outbound calls too ([scheduler.md](implementation/scheduler.md)). If it does, outbound calls are logged as inbound and don't count toward the caps.
- Post-call extraction on real transcripts, especially Tamil. If Luna gets items or relays wrong, switch `LLM_MODEL_EXTRACTION` to Terra ([decision 0017](decisions/0017-openai-only.md)).
- `webhook_events` rows with an error after each test call.
- After saving a participant's pronunciation: the agent's Voice settings show the dictionary, and the prompt, first message, voice and tools are unchanged (the API rewrites the agent's config, [decision 0027](decisions/0027-pronunciation-dictionary-and-keywords.md)). Then a call says that name the new way, and the API log has no "Pronunciation sync failed".
- An unusual name in a call's transcript (ElevenLabs conversation history) is spelled as on the dashboard. If not, check the ASR keywords toggle.
