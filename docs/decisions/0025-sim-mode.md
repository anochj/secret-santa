# 0025. Sim mode: one real phone plus fake participants

- Date: 2026-11-11
- Status: Accepted

## Context
Anoch has one phone, and a phone number can be only one participant. Relays need two people, and proactive contact (welcome retries, callbacks, relay calls) needs someone for Santa to contact. The fakes cover the code in tests, but nothing let one person run a whole event against the real app before the rehearsal.

## Decision
- **`SIM_MODE=1`** (env, off by default) wraps the real `sms` and `voice` integrations. A send or call to a fake number goes to an in-memory sim state. Any other number goes to Twilio or ElevenLabs as usual. Fake numbers are 555-0100 to 555-0199 in any North American area code, a range reserved for fiction, so no real phone has one.
- **Nothing else changes.** Services, rules and the dashboard don't know about the sim. You create the event in the dashboard with your real number plus fake ones, run pairing and Start, and the scheduler contacts everyone as usual.
- **A second server on `127.0.0.1:SIM_PORT`** (default 3001) runs the sim routes, which play the fake participants: texting Santa, calling Santa, answering Santa's calls, reading what fakes received, and making a fake's pending topics due now. Only localhost can reach it, so the tunnel never exposes it. The routes refuse any number that isn't fake, so they can't act as a real person.
- **Fake calls are text, with an OpenAI model playing Santa.** It uses the same prompt and context a real call gets, and a fake `end_call` tool so Santa can hang up. Hanging up sends the transcript through the real post-call processing, so extraction, callbacks and relays from calls all run. Real voice is tested on your own phone, since you're in the event too.
- **No fake clock.** The server is shared with a real phone, so moving time would skew real calls. "Skip the wait" brings topics forward, and quiet hours are tested by setting them over the current time. The timing math has its own unit tests.
- **The sim CLI** (`apps/sim`) is a terminal UI over the sim routes. It never touches SQLite.

## Alternatives considered
- A separate CLI process with its own database and fake providers only. Dropped: it would leave the real phone out of the loop, which Anoch wanted to keep.
- A dev override mapping the real phone to "whoever I'm acting as". Dropped: it puts a fake-identity path inside the code [decision 0001](0001-secrecy-by-architecture.md) protects.
- Spare Twilio numbers per fake participant. Still a good option for testing voice; not needed for the logic.
- ElevenLabs' text-only mode for fake calls. Possible later, if the OpenAI role-play drifts too far from the real agent.
- Saved, replayable scenarios. Not now: the real phone in the loop needs a person anyway, and Santa's replies vary between runs.

## Consequences
The sim needs the Santa number and agent pointed at its server, so it can't run while a real event is live on the same instance. After launch it needs its own Twilio number and agent. Use a separate database file for it. The sim state lives in memory, so a restart clears the log and any ringing call. Rows that sim calls and texts leave in the database are ordinary rows; they share an event only with your own number.
