# 0027. Pronunciation through an ElevenLabs dictionary, names as ASR keywords

- Date: 2026-11-14
- Status: Accepted

## Context
`people.pronunciation` was a respelling that replaced the name in everything Santa was given (`COALESCE(pronunciation, name)`). Santa wrote "Thoo-shee" so the voice would say it right, but the respelling also ended up in transcripts, summaries and SMS replies, and any name Santa wrote from elsewhere wasn't fixed. Speech-to-text didn't know the names either, and relay redaction on calls depends on the transcript spelling the sender's name correctly. Anoch asked for an ElevenLabs pronunciation dictionary plus the names as ASR keywords.

Checked against the ElevenLabs docs on 2026-11-14:
- An agent uses dictionaries through `conversation_config.tts.pronunciation_dictionary_locators`, each `{ pronunciation_dictionary_id, version_id }`. Every rule change makes a new version, and the docs don't say whether an agent follows the latest one.
- `POST /v1/pronunciation-dictionaries/{id}/set-rules` replaces every rule at once. Alias rules are plain respellings; phoneme rules only work on some models, and the docs don't list `eleven_v3_conversational`.
- Overriding the dictionary per call isn't in the overrides guide, so it's agent-wide.
- The docs don't say whether `PATCH /v1/convai/agents/{id}` merges or replaces `conversation_config`.
- `asr.keywords` can be overridden per call (up to 50, replacing the agent's list) once the "ASR keywords" Security toggle is on. With the toggle off they're ignored without an error. The docs don't say which speech-to-text models honour them.

## Decision
- **One dictionary for the whole instance**, created once by hand; its ID is `ELEVENLABS_PRONUNCIATION_DICTIONARY_ID`. Each rule is an alias from a person's name, exactly as written, to their pronunciation.
- **The API owns the rules.** After any dashboard change to a person (add organizer, add participant, edit participant), it rebuilds the full rule list from `people` and calls `set-rules`. Then it reads the agent and PATCHes the whole `conversation_config` back with our locator pointing at the new version, keeping any other dictionaries. An empty list just removes our locator.
- **Syncs don't block the dashboard.** They run one at a time, each reads the database when it starts, and one that wouldn't change the rules is skipped. A failure is logged, and the next change retries.
- **A shared name shares its rule**: the earlier person's alias wins.
- **Santa gets real names.** Call and SMS context uses `people.name`, and the voice fixes the sound. Relay redaction still checks both the name and the alias.
- **Every call sends `asr.keywords`**, inbound and outbound: the words of the caller's and their recipient's real names, so transcripts spell them the way the rest of the app does. That's data the call already holds ([decision 0001](0001-secrecy-by-architecture.md)). Unknown callers get none.

## Alternatives considered
- Keep the respelling in the LLM context. Simplest and already worked, but it leaks the respelling into texts, transcripts and summaries.
- A dictionary per event or per call. The overrides guide doesn't offer it, and one family plus one friend group rarely share a name.
- Phoneme (IPA) rules. Not on every model, and the PRD says aliases only.
- Adding and removing single rules. Clearing one person's alias would delete a rule another person with the same name relies on; rebuilding the whole list can't drift.
- Leaving the agent pointing at a fixed version. Unknown whether that picks up new rules.

## Consequences
The API key needs write access to pronunciation dictionaries and agents. Every person edit writes the agent's config, so changes made in the ElevenLabs dashboard at the same moment could be lost, and the rehearsal must confirm the PATCH keeps the prompt, voice and tools. Rules match exact text, so a Tamil call where Santa writes the name in Tamil script won't use them. Names now reach SMS replies as people spell them. Keywords fail silently if the Security toggle is off, so the rehearsal checks a transcript.
