# 0024. Santa's prompt is built from sections in code

- Date: 2026-11-11
- Status: Accepted. Amends [0023](0023-prompt-override-and-screening.md).

## Context
Test calls showed Santa overplaying the role, repeating "Ho ho ho" in every opening, hanging up too soon, and telling Anoch about his quiet hours on a call he made himself at 10pm. The prompt had every section in it, so Santa had to work out the state itself: whether to welcome, reveal or answer a screener. It also assumed Santa had placed every call. The model was also adding voice tags (`[warm]`, `[jolly]`) taken from the persona's adjectives, though nothing in our prompt asked for them. ElevenLabs adds those instructions when expressive mode is on.

## Decision
- **Code picks the sections.** `renderSantaPrompt` builds the prompt from `santa-voice.md` plus files in `santa-voice/`, chosen from the call's state:
  - who placed the call (`inbound.md` or `outbound.md`, with the reasons Santa called);
  - the pairing state (`welcome.md`, `recipient.md` or `not-paired.md`);
  - waiting messages (`relays.md`);
  - screening (`screening.md`, only on Santa's own calls).

  An unknown caller gets only `unknown-caller.md`. A section that doesn't apply is left out, not replaced with a placeholder, so Santa has nothing to bring up.
- **Code picks the opening line** too: by direction, by whether the welcome is due, and from a few variants for returning callers. Santa's own calls open calmly, because a screener may hear them first. The inbound variant comes from the conversation ID, so a retried webhook gets the same line.
- **The welcome keeps two lines word for word:** the privacy check and the reveal. The rest of the welcome is in Santa's own words.
- **Prompts describe what agents can do, not their tools.** Tool and field details live in the SMS tool descriptions and in the extraction schema's `.describe()`, which reach the model through the SDK. The voice prompt is the exception: Santa has no data tools, so it lists, at a high level, what happens after the call, so it doesn't promise anything else. It never names `end_call` or `voicemail_detection`.
- **Changes sound immediate.** Santa treats each change as made when it's asked for ("Done, the headphones are on your list"), even though extraction applies it after the call. Santa keeps the wishlist in its head and applies each change as it goes, so anything it reads back or numbers later is up to date. Anoch chose this over "I'll note it".
- **Tone:** a relaxed, kind friend who happens to be Santa. Short turns, varied wording, at most a joke or two per call. Santa checks once whether there's anything else before hanging up. A few short examples show the style and are marked as not to be copied.
- **Voice tags:** the prompt allows only `[laughs]`, `[chuckles]` and `[whispers]`, rarely, and bans mood tags.
- **Language:** the Tamil instructions are in every prompt, and code picks the starting language. Switching mid-call needs ElevenLabs' `language_detection` system tool ([decision 0015](0015-call-control-tools.md)).

## Alternatives considered
- Let the LLM choose its own greeting. Dropped: the first message is spoken without waiting for the LLM, and it's what screeners hear.
- Script the whole welcome. Dropped: it sounds read out. Only the lines extraction and secrecy depend on are scripted.
- Write the prompt in both English and Tamil. Dropped: twice the size and two copies to keep in step. The model follows English instructions while speaking Tamil.
- Keep conditional rules in the prompt ("only if needs_welcome is yes"). Dropped: that's the state-handling we're moving to code.

## Consequences
The largest prompt (Santa's welcome call with a message waiting) is about 1,800 tokens, under the roughly 2,000 where ElevenLabs warns of extra latency. The base file now has `{{…_section}}` slots that we don't send as dynamic variables. When pasting it into the dashboard for previews, delete those lines. The reveal line uses `[whispers]`, so the agent's voice model has to support tags, or Santa will say "whispers" out loud. The Tamil opening and the two scripted lines still need Eelam versions from Anoch.
