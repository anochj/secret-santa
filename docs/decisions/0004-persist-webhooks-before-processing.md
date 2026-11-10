# 0004. Persist raw webhooks before processing; dedupe by external ID

- Date: 2026-11-09
- Status: Accepted

## Context
Twilio and ElevenLabs retry webhooks. Processing (LLM extraction especially) can fail or produce bad output, and live calls are expensive to reproduce.

## Decision
Every inbound webhook is written to `webhook_events` before any processing. Retries are deduped by external ID (Twilio message SID, ElevenLabs conversation ID); `messages.sms_sid` is unique. Rows with no `processed_at` are replayable from the admin dashboard (P1).

## Consequences
Handlers must be idempotent and safe to replay. Raw payloads contain private conversations and are kept when an event is archived, so treat the table as sensitive.
