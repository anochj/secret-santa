# Local setup

How to get the keys, fill in `apps/api/.env`, and run the whole app on your machine with real Twilio, ElevenLabs and OpenAI. Written 2026-11-10. Provider dashboards change their labels now and then; if a name below doesn't match, look for the nearest equivalent.

To check the code without any keys or cost, `bun test` is enough: it uses fake providers throughout.

## What you need

- [Bun](https://bun.com) and [cloudflared](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/) (`brew install cloudflared`).
- Accounts with Twilio, ElevenLabs and OpenAI, each with billing set up.
- A Twilio phone number that can send SMS and take calls. A Canadian number needs carrier registration before SMS goes through ([PRD risks](prd.md#risks-and-open-questions); ours is done).

Real calls and texts cost money. Once you press Start on an event, the scheduler calls every participant, so use only your own test numbers.

## 1. Start a tunnel

Twilio and ElevenLabs reach the app through a public HTTPS URL, and Twilio signatures are checked against exactly that URL ([decision 0019](decisions/0019-cloudflare-tunnel-single-origin.md)). Start the tunnel first, since several steps need its URL:

```bash
cloudflared tunnel --url http://localhost:3000
```

It prints a `https://<random>.trycloudflare.com` address. Keep it running. A quick tunnel gets a new address every time it starts, so each time you have to update `PUBLIC_BASE_URL` and the webhook URLs in steps 3 and 4. A [named tunnel](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/get-started/) on your own domain keeps one address.

## 2. Create the env file

```bash
bun install
cp apps/api/.env.example apps/api/.env
```

`apps/api/.env` is gitignored; never commit it. The app checks every variable at startup and names any that are missing or wrong. The sections below fill it in.

| Variable | What it is | Where it comes from |
| --- | --- | --- |
| `PORT` | API port | Keep `3000` (the tunnel and Vite point at it) |
| `DATABASE_PATH` | SQLite file | Keep `../../data/santa.db` (the repo's `data/`, gitignored) |
| `PUBLIC_BASE_URL` | The tunnel's address, no trailing slash | Step 1 |
| `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN` | Twilio credentials | Step 3 |
| `TWILIO_PHONE_NUMBER` | Santa's number, in full: `+14165550100` | Step 3 |
| `ELEVENLABS_API_KEY` | ElevenLabs API key | Step 4 |
| `ELEVENLABS_AGENT_ID` | The Santa agent | Step 4 |
| `ELEVENLABS_PHONE_NUMBER_ID` | The Twilio number as imported into ElevenLabs | Step 4 |
| `ELEVENLABS_WEBHOOK_SECRET` | Signs post-call webhooks | Step 4 |
| `ELEVENLABS_CALL_START_SECRET` | A secret you make up, sent as a header on call-start webhooks | Step 4 |
| `ELEVENLABS_PRONUNCIATION_DICTIONARY_ID` | Santa's pronunciation dictionary | Step 4 |
| `OPENAI_API_KEY` | OpenAI key | Step 5 |
| `LLM_MODEL_SMS`, `LLM_MODEL_EXTRACTION` | Models per job ([decision 0017](decisions/0017-openai-only.md)) | Keep the defaults |
| `SMS_REPLIES_*`, `CALLS_*`, `LOGIN_CODES_*` | Limits ([decision 0020](decisions/0020-welcome-and-contact-rules.md)) | Keep the defaults |

## 3. Twilio

1. **Credentials**: in the [Twilio Console](https://console.twilio.com), the account dashboard shows the **Account SID** and **Auth Token**. Copy them into `TWILIO_ACCOUNT_SID` and `TWILIO_AUTH_TOKEN`.
2. **Number**: under Phone Numbers → Manage → Active numbers, copy Santa's number into `TWILIO_PHONE_NUMBER`, written in full with the country code (`+1…`).
3. **SMS webhook**: open the number, and under Messaging configuration set "A message comes in" to **Webhook**, `<PUBLIC_BASE_URL>/webhooks/twilio/sms`, **HTTP POST**. Save.

Leave the number's voice settings alone: importing it into ElevenLabs (next step) points its calls at the Santa agent.

## 4. ElevenLabs

1. **API key**: in ElevenLabs, open your profile's API keys (developer settings) and create a key with write access to Agents (conversational AI) and to pronunciation dictionaries. Copy it into `ELEVENLABS_API_KEY`.
2. **Agent**: in the Agents platform, create an agent for Santa. Its ID is in the agent's settings and URL; copy it into `ELEVENLABS_AGENT_ID`. Then configure it:
   - **System prompt**: paste `apps/api/src/agents/prompts/santa-voice.md`. Real calls get it from the API as an override; the pasted copy is for dashboard previews.
   - **First message**: `{{first_message}}`.
   - **Tools**: turn on the system tools **End call** and **Voicemail detection**, with the voicemail message left empty, so Santa hangs up on voicemail without speaking ([decision 0015](decisions/0015-call-control-tools.md)).
   - **Maximum conversation duration**: 900 seconds.
   - **Security**: allow the **System prompt** override, which every call uses, and the **language** override, which Tamil speakers' calls use. Without them ElevenLabs rejects the call. Also allow the **ASR keywords** override, which sends each caller's and recipient's names to the speech-to-text; without it they're dropped silently.
3. **Phone number**: in the Agents platform's phone numbers page, import the Twilio number (it asks for the number, Account SID and Auth Token) and assign the Santa agent to it. Copy the imported number's ID into `ELEVENLABS_PHONE_NUMBER_ID`; outbound calls use it.
4. **Call-start webhook** (inbound calls): make up a secret,
   ```bash
   openssl rand -hex 32
   ```
   and put it in `ELEVENLABS_CALL_START_SECRET`. In the Agents settings, set the conversation-initiation (personalization) webhook to `<PUBLIC_BASE_URL>/webhooks/elevenlabs/call-start` with a custom header `x-santa-secret` set to that same secret, and in the agent's Security tab turn on fetching initiation data for inbound Twilio calls.
5. **Post-call webhook**: in the Agents settings, add a post-call webhook at `<PUBLIC_BASE_URL>/webhooks/elevenlabs/post-call` for transcripts and for call initiation failures, if the settings list them separately. Failures end a busy or unanswered call at once; without them it holds a live-call slot for 20 minutes ([decision 0031](decisions/0031-live-call-cap.md)). ElevenLabs shows its HMAC secret once; copy it into `ELEVENLABS_WEBHOOK_SECRET`.
6. **Pronunciation dictionary**: create it once; the placeholder rule is replaced by the first sync.
   ```bash
   curl -s https://api.elevenlabs.io/v1/pronunciation-dictionaries/add-from-rules -H "xi-api-key: $ELEVENLABS_API_KEY" -H "Content-Type: application/json" -d '{"name":"Santa names","rules":[{"string_to_replace":"Santa","type":"alias","alias":"Santa"}]}'
   ```
   Copy the `id` from the response into `ELEVENLABS_PRONUNCIATION_DICTIONARY_ID`. The API rewrites the rules and points the agent at them whenever a person is added or edited on the dashboard, so after the first start, save any participant once ([decision 0027](decisions/0027-pronunciation-dictionary-and-keywords.md)).

Payload and signature details are in [implementation/integrations.md](implementation/integrations.md).

## 5. OpenAI

On the [OpenAI platform](https://platform.openai.com), create an API key in a project with billing and access to the two models in `LLM_MODEL_SMS` and `LLM_MODEL_EXTRACTION`. Copy it into `OPENAI_API_KEY`. Requests are sent with `store: false`, so family conversations aren't kept by OpenAI.

## 6. Run it

1. **Make yourself the superadmin** (any Canadian or US format works; other countries need `+` and the country code):
   ```bash
   bun run --filter @secret-santa/api add-superadmin -- "Your name" 4165550123
   ```
2. **Start the app**:
   ```bash
   bun run dev
   ```
   The API runs on port 3000 (with the minute scheduler) and the dashboard on http://localhost:5173, which forwards `/api` to the API. Sign in with your phone number and the code Santa texts you. The session cookie is `Secure`, which Chrome and Firefox accept on `localhost`; if a browser won't keep you signed in, use the tunnel address instead.
3. **Or run it the way it's deployed**, one process serving the built dashboard on port 3000 (so the tunnel address shows the dashboard too):
   ```bash
   bun run build
   ```
   ```bash
   bun run --filter @secret-santa/api start
   ```

If you change `.env` (a new tunnel address, say), restart the API; it reads env only at startup.

## 7. Check it works

- Text Santa's number from a phone that isn't in any event: you get "I don't have you on my list".
- Create an event, add yourself as a participant, and text Santa again: you get a real reply, and items you add show up on your page in the dashboard.
- Call Santa's number: Santa greets you by name.
- For the full end-to-end run, follow [rehearsal.md](rehearsal.md).

If something doesn't arrive, look at the API's console output and at the `webhook_events` table, where every webhook is saved with an error if processing failed.

If `POST /webhooks/twilio/sms` returns **401 Unauthorized**, the request failed Twilio signature verification before it could be saved. Check that `PUBLIC_BASE_URL` in `apps/api/.env` is your current public tunnel address (including `https://`, without `/webhooks/twilio/sms`), and that Twilio's webhook URL is exactly that address plus `/webhooks/twilio/sms`. This also applies if you use ngrok instead of cloudflared. Restart the API after changing `.env`. If the URLs match and it still returns 401, check that `TWILIO_AUTH_TOKEN` is the Auth Token for the account that owns the number.
