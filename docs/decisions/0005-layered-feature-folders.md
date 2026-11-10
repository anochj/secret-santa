# 0005. Feature folders, three layers, injected dependencies

- Date: 2026-11-09
- Status: Accepted

## Context
Claude writes the code and Anoch reviews it. The structure needs to make every change easy to locate, review and test.

## Decision
- Folders are features (`src/features/wishlist/`); file suffixes are layers: `*.routes.ts` (HTTP), `*.service.ts` (rules), `*.queries.ts` (SQLite).
- Each consumer (SMS, voice, admin) gets its own route that shapes its own output; services don't branch per consumer.
- Services receive `db` and integrations as parameters, never globals.
- Only `src/integrations/` imports Twilio, ElevenLabs or LLM SDKs; each has a fake for tests.
- Pure logic lives in its own file (`pairing.ts`, `channel-router.ts`).

## Consequences
Tests can run services against an in-memory SQLite with fakes and no network. Adding an SDK import outside `integrations/` is a review red flag.
