# Sim mode

Plays a whole event with one real phone: you're a real participant, and everyone else has a fake number that the sim TUI plays ([decision 0025](../decisions/0025-sim-mode.md)). Written 2026-11-11.

## How it works

- `SIM_MODE=1` wraps the real `sms` and `voice` integrations with `withSim` (`integrations/sim.ts`). Sends and calls to fake numbers (`isFakePhone`: 555-0100 to 555-0199 in any North American area code) go to an in-memory `SimState`. Every other number goes to Twilio or ElevenLabs. The services don't know about it.
- In sim mode, `index.ts` starts a second server on `127.0.0.1:SIM_PORT` (default 3001) running `simRoutes`. The tunnel points at `PORT`, so it can't reach these routes.
- The sim service (`features/sim/sim.service.ts`) checks for a fake number on every entry point that takes a phone. Call routes only accept conversation IDs that the sim itself started, so they can't touch a real call.
- **Texts** go through `receiveInboundSms`, the same function Twilio's webhook calls.
- **Calls you make as a fake** go through `receiveCallStart` with a made-up payload, so the calls row and prompt are the real ones.
- **Santa's calls to a fake** are started by the scheduler as usual. `withSim` keeps the prompt and opening line and shows the call as ringing.
- **Each turn** asks the SMS model (`job: "sms"`) to play Santa with the call's own prompt, plus a stand-in `end_call` tool. If the model fails, the line is forgotten, so you can say it again.
- **Hanging up**, or Santa calling `end_call`, sends a `post_call_transcription` payload through `receivePostCall`, so extraction, callbacks and relays run for real.
- **Declining** drops the call without post-call processing, like a call nobody answers.
- **Skip** (`/skip`) sets the fake's pending topics' `due_at` to now and runs one scheduler tick (the same guarded `tick` as the minute loop). Quiet hours, caps and the 2-day call gap ([0026](../decisions/0026-proactive-topics-and-contact-rules.md)) still apply, so a non-urgent relay call to a fake Santa called recently waits.
- The TUI (`apps/sim`) polls `GET /state` every second: fake participants with their pending topics, the log, and open calls. It sends everything else as POSTs, using a typed `hc` client from `@secret-santa/api/sim`.

## Running it

1. Before launch, or with a Santa number of its own: point the Twilio number and ElevenLabs agent at the tunnel as in [local-setup.md](../local-setup.md).
2. In `apps/api/.env`, set `SIM_MODE=1` and a separate database, e.g. `DATABASE_PATH=../../data/sim.db`. Then add yourself as superadmin in that database (`add-superadmin`).
3. Start the API (`bun run dev` or `start`). It logs `Sim mode on: …`.
4. In the dashboard, create an event and add yourself with your real number plus a few fakes, e.g. `416 555 0101` to `0104`. Run pairing, then Start.
5. In another terminal: `bun run sim` (or `SIM_URL=http://127.0.0.1:<port> bun run sim` if `SIM_PORT` isn't 3001).

In the TUI:

| Key or line | Does |
| --- | --- |
| Tab, ↑, ↓ | Switch fake participant (clears the half-typed line) |
| Plain text | Text Santa as them, or speak on their live call |
| `/call` | Call Santa, or answer if Santa is calling |
| `/answer`, `/decline` | Pick up, or let Santa's call ring out (a `call_initiation_failure` with `no-answer` goes through the post-call path, as for a real call) |
| `/hangup` | End the call; post-call processing runs |
| `/skip` | Make their pending topics due now and run a tick |
| `/quit` | Exit |

To sign in to the dashboard as a fake, ask for a code with their number. The code shows up in their thread.

## Gotchas

- The sim state lives in memory. Restarting the API clears the log and any open call, though the database rows stay. A call that was live at restart stays `in_progress` in the database.
- Pairing is one loop, so your real number is always someone's giver and someone's giftee. Both relay directions reach your real phone.
- Nothing fakes the clock. For quiet hours, set a fake's quiet hours over the current time (by text or call as them), then `/skip`. Retry spacing has unit tests (`scheduler-time.test.ts`).
- Fake calls are text, and the model is OpenAI rather than the ElevenLabs agent. Test tone, voice tags, screening, voicemail and Tamil on your own phone.
- If post-call processing fails (say, the extraction model errors), the TUI shows the error. The call is still over, and its `webhook_events` row keeps the error and stays unprocessed, so it can be replayed like any failed webhook.
- The sim server's idle timeout is 255 seconds (Bun's maximum), because its routes wait for the model.
- Ink reads a chunk of several characters as a paste, and a pasted line ending in Enter isn't sent. Type the line, or paste it and then press Enter.
