# 0032. Goodbye off by default

- Date: 2026-12-04
- Status: Accepted. Amends [0026](0026-proactive-topics-and-contact-rules.md).

## Context
Decision 0026 added a goodbye call (or text) at 15:00 the day before the event. Anoch asked for it to be removed or put behind a flag.

## Decision
- `GOODBYE_ENABLED` (default `false`) turns the goodbye on. When it's off, no goodbye topic is queued, and the next tick cancels any pending ones.
- When it's off, the deadline heads-up no longer skips deadlines within 3 days of the goodbye, since nothing covers them.

## Alternatives considered
- Delete the code. Rejected: the flag is a smaller diff, keeps the tested behaviour one env var away, and needs no schema change.

## Consequences
- The `goodbye` topic kind stays in the schema and in the scheduler's handling, unused while the flag is off.
- Santa's last proactive contact before the event is whichever topic comes last, usually the heads-up or a nudge.
