# 0011. Events don't link to each other

- Date: 2026-11-10
- Status: Accepted

## Context
The PRD had two features that tie one event to another: pairing avoids repeats from the previous event, and the dashboard clones last year's event. Anoch decided neither is worth it. Repeats are fine, and adding the same people to a new event by hand is quick.

## Decision
Each event stands alone. `events.previous_event_id` is dropped, pairing ignores every other event, and there's no clone. People (names, phones, pronunciation, language) are still shared across events, as [decision 0003](0003-people-vs-participants.md) intends.

## Alternatives considered
- Keep the repeat rule as a hard constraint or a preference. Dropped: no one needs it, and it complicates pairing and its tests.
- Clone an event. Deferred: a "duplicate event" button may come later, as a one-time copy that leaves no link behind.

## Consequences
Pairing only reads the current event's participants and exclusions. If a duplicate button is built, it copies rows and must not add a link column back.
