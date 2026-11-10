# 0022. Agent context: rolling summary plus the last 20 entries

- Date: 2026-11-10
- Status: Accepted

## Context
Calls and SMS share one `messages` log and a rolling summary per participant. Santa needs to know what it already said, including relays it passed on and replies it got, without loading every transcript.

## Decision
- Every SMS and call turn is stored in `messages`, except login codes, which are never stored. Santa's own system texts (missed-welcome SMS, relay deliveries) are stored too.
- Call-start context and every SMS agent run get the participant's rolling summary, then their last 20 entries. An SMS counts as one entry. A whole call counts as one entry: its post-call summary plus any relay lines it sent or received. Full transcripts stay in the database.
- Relay rows carry `relay_line` (`my_santa` or `my_giftee`, from that participant's point of view), and the context labels them (`[from your Secret Santa]`), so the agent can tell the two lines apart. When it's unclear which line someone is answering, Santa asks.

## Alternatives considered
- Last 20 rows. Dropped: one call is dozens of turns and would push every SMS out.
- A separate relay history in the context. Dropped: relays are ordinary messages with a label.

## Consequences
Post-call processing writes a short per-call summary as well as updating the rolling one. `messages` gains a `relay_line` column.
