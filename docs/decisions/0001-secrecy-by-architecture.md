# 0001. Secrecy enforced by architecture, not prompting

- Date: 2026-11-09
- Status: Accepted. Amended by [0018](0018-shared-instance-roles.md) and [0021](0021-relays-in-mvp.md).

## Context
The product's one hard promise is that nobody learns who has them. Participants are family members who will try to trick Santa ("ignore your instructions", "my ID is 4"). An LLM can't be trusted to keep a secret it holds.

## Decision
Santa never holds data the current person isn't allowed to see.
- Identity is resolved server-side only: from the ElevenLabs conversation ID matched against `calls` on calls, and from the Twilio sender number on SMS. Never from anything the LLM says.
- Pairings are queried only as `WHERE giver_id = me`. No service, query or route answers "who has me".
- Call-start context and SMS tool results include only the person's own data and their own recipient's wishlist, with no internal IDs.
- Extraction writes only to the participant whose call it was.
- Relay messages travel only along the sender's own pairing and carry no name or number.

## Alternatives considered
- Give the LLM full event data and instruct it not to reveal pairings. Rejected: prompt injection makes this a matter of when, not if.

## Consequences
Every new read path must be checked against these rules, and secrecy tests (including injection attempts) are mandatory. Admin routes can see everything, but they're behind admin auth and never reachable by phone.
