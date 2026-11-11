# 0015. No data tools during calls; built-in call control allowed

- Date: 2026-11-10
- Status: Accepted. Supersedes [0002](0002-no-tools-during-voice-calls.md). Amended by [0024](0024-prompt-sections-and-tone.md) (adds `language_detection`).

## Context
[Decision 0002](0002-no-tools-during-voice-calls.md) banned all tool calls during voice calls. Proactive calls now reach voicemail ([decision 0014](0014-smart-scheduler-in-p0.md)), and Santa has to recognise a voicemail greeting and hang up. ElevenLabs agents do that with built-in system tools (end call, voicemail detection) that never touch our API.

## Decision
Santa has no tools that reach our data. Reads are injected by the call-start webhook, and writes (wishlist items, preferences, callback requests) come from LLM extraction after the post-call webhook. A confirmation SMS (P1) lists what changed.

ElevenLabs' built-in call-control tools are allowed, named one by one in the agent config: `end_call`, `voicemail_detection` (its own system tool, with an empty voicemail message) and `language_detection`, which lets Santa switch between English and Tamil mid-call ([decision 0024](0024-prompt-sections-and-tone.md)). On voicemail Santa hangs up silently and leaves no message.

## Alternatives considered
- Live data tools for wishlist add/remove and lookups. Still deferred: latency, injection surface and webhook plumbing.
- Twilio answering machine detection. Not needed for now: the agent's own detection works on the greeting, and a missed welcome stays pending anyway because success means onboarded.

## Consequences
Writes land only after the call. Since [decision 0024](0024-prompt-sections-and-tone.md), Santa still talks as if each change is made when it's asked for ("Done, it's on your list"), so a failed extraction would leave the caller thinking it went through. The confirmation SMS (P1) is what catches that. Extraction quality matters, so it's tested for scoping and raw payloads are kept for replay. Context must be complete at call start. Any new built-in tool has to be added to this record by name.
