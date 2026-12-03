# 0028. Keep "not answering" and the delivery error, accept the timing risk

- Date: 2026-12-03
- Status: Accepted

## Context
The organizer is often a participant, and so is the superadmin. Codex reviews found several ways a relay showed on the organizer's dashboard. An organizer could message their Santa and watch whose row changed. Those are fixed: there's no last-contact time, relay and recipient-update calls and errors are left out, a call is put down to the person's own topic only if it would have called by itself, a failed relay call marks only the relay, and relays never call someone not yet welcomed ([dashboard.md](../implementation/dashboard.md)).

Two leaks remain, both already on `main` before the fixes. Both need an organizer who plays, sends relays timed against their Santa's call history, and watches the dashboard:
- A relay call that gets through can clear an error showing on the receiver's row, because the call covers their own pending topics.
- A relay call starts the two-day call gap, which can hold back the call that would have turned on "not answering".

"Not answering" and the delivery error are both built from the call history that relays change, so each round of fixes found a narrower case.

## Decision
Keep both signals on the dashboard and accept the remaining risk. They help organizers reach people Santa can't. The leaks are timing side channels that need a deliberate attacker, and the events are families and friends.

## Alternatives considered
- Drop "not answering" and the delivery error from the dashboard. That closes these leaks for good but loses the reason the organizer sees a row at all.
- Rebuild "needs attention" so it no longer reads call history. That's a bigger change with no clear design, the day of the deploy.

## Consequences
Don't chase these two cases one by one. If they matter later, take one of the alternatives above. Any new dashboard field still follows the rule: nothing Santa does on its own because of another participant may change a row ([decision 0001](0001-secrecy-by-architecture.md)).
