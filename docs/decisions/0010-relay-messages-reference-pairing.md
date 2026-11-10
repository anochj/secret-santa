# 0010. Relay messages reference a pairing, not a sender and recipient

- Date: 2026-11-09
- Status: Accepted

## Context
The PRD lists `relay_messages` as event, sender, recipient, body and delivered at, with the rule that messages travel only along a pairing, in either direction ([decision 0001](0001-secrecy-by-architecture.md)). With free sender and recipient columns, that rule lives only in service code, and a bug could relay to anyone in the event.

## Decision
`relay_messages` has `pairing_id` and `direction` (`giver_to_receiver` or `receiver_to_giver`) instead of event, sender and recipient. Sender and recipient are derived from the pairing.

## Alternatives considered
- PRD columns plus a composite foreign key onto `pairings(event_id, giver_id, receiver_id)`: this covers only one direction, so the reverse direction would still need code checks.

## Consequences
A relay message can't exist outside a pairing. The service must resolve the sender's own pairing from their identity (giver side: `WHERE giver_id = me`; receiver side: the pairing whose receiver is me, used only to deliver and never returned to the caller), and must never take a pairing ID from LLM output.
