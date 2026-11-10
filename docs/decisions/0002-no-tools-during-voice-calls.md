# 0002. No tool calls during voice calls

- Date: 2026-11-09
- Status: Superseded by [0015](0015-call-control-tools.md)

## Context
ElevenLabs agents can call tools mid-conversation, but that adds latency, an attack surface for injection, and a lot of webhook plumbing to build and test.

## Decision
Reads are injected as context variables by the call-start webhook. Writes (wishlist items, preferences) happen after the call: the post-call webhook delivers the transcript and an LLM extraction step turns it into writes. A confirmation SMS (P1) lists what changed so mistakes get caught.

## Alternatives considered
- Live tool calls for wishlist add/remove and lookups. Deferred: not needed for v1.

## Consequences
Santa can't confirm a write during the call ("I've added that"); it can only say it'll be noted. Extraction quality matters: it must be tested for scoping, and raw payloads are kept so it can be replayed. Context must be complete at call start, since nothing can be fetched later in the call.
