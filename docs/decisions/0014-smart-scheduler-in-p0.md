# 0014. A smart scheduler is part of P0

- Date: 2026-11-10
- Status: Accepted. Amended by [0020](0020-welcome-and-contact-rules.md): welcome done and quiet hours; and by [0026](0026-proactive-topics-and-contact-rules.md): call gap in place of the daily low-urgency limit, fixed topic priorities.

## Context
Start begins the welcome calls ([decision 0012](0012-event-lifecycle.md)), and people miss calls, so retries are needed from day one. Anoch wants proactive calls to work like a manager's check-in: one call that covers everything going on for that person. It should persist when something matters (an empty wishlist close to the deadline) but never spam someone who isn't picking up. People should also be able to say "call me at 7", "call me between 5 and 8" or "call me in a couple of days".

## Decision
- **The queue holds topics per person, not one contact per reason.** Topics include the welcome (with reveal), an empty wishlist, new items from your recipient, a deadline reminder, changed event details and relay messages. The scheduler decides *when* to contact someone, and that contact covers every pending topic.
- **A pure `nextContact(person, now)` decides the next attempt.** Urgency is the highest pending topic's, rising as the gift deadline nears (no deadline, no rise). Misses back off (roughly 2h → 6h → next day → 2 days), and urgency shortens the gaps down to a floor. Hard limits: the person's quiet hours, a daily call cap, and at most one low-urgency contact per day. `important_only` people get a call only when urgency is high, and an SMS otherwise.
- **Callback requests win.** Post-call extraction saves requests like "call me at 7pm", "between 5 and 8", "in a couple of days" or "not this week" as a callback window. It overrides backoff and quiet hours, since asking is consent. "Stop calling me" switches the person to SMS and flags them on the dashboard.
- **A welcome counts as done only when the person is onboarded** (extraction found a contact preference), not when the call connects. Voicemail, hang-ups and "call me later" all leave it pending.
- **After the third missed welcome call**, Santa sends an English SMS asking them to call Santa. It never includes the pairing.
- **Event-detail changes after Start** become a low-urgency topic that rides along on the next contact, unless the event is close.

P0 covers the scheduler core, the welcome topic, backoff, callback requests and the missed-welcome SMS. The other topics follow in P1 and reuse the same machinery.

## Alternatives considered
- Fixed retries (every N hours, M times). Dropped: it either pesters people or gives up when it matters.
- One queued contact per reason, as in the original `scheduled_contacts` design. Dropped: it makes several calls where one briefing would do. That table will be reworked on the scheduler branch.

## Consequences
`nextContact` gets property tests (quiet hours that wrap midnight, caps, backoff never below the floor, callback windows honoured). The exact numbers live in code constants and get tuned after real use. Extraction gains a callback-request output.
