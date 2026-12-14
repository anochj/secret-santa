# 0026. Proactive topics and contact rules

- Date: 2026-11-11
- Status: Accepted. Amends [0014](0014-smart-scheduler-in-p0.md) and [0020](0020-welcome-and-contact-rules.md). Amended by [0032](0032-goodbye-off-by-default.md): the goodbye is off unless `GOODBYE_ENABLED` is set. Amended by [0034](0034-two-welcome-calls.md): the welcome ends with a welcome text, not exhausted.

## Context
P1 adds topics beyond the welcome, callbacks and relays. Anoch's priority is that Santa is never annoying: nobody should wish they'd never signed up. Santa should feel like a helpful organizer, account for people's work and sleep, and never call every day until the event. How long an event runs from Start to the gift deadline isn't known in advance, so no timing can be a fixed number of days.

## Decision
**Contact rules (all topics).**
- **Two days between proactive calls.** After Santa calls someone, the next call it decides on waits at least 2 days. Topics that come due meanwhile wait and ride on the next call. Texts don't count. Exempt: callbacks they asked for, welcome retries (they have their own spacing), high-urgency relay calls, the goodbye call, and organizer announcements.
- **Fixed priority per topic.** Santa's own topics never escalate near the deadline. Relays keep the deadline boost from [0021](0021-relays-in-mvp.md), so a question close to the deadline still gets a fast answer.
- **Channel router.** `sms`: texts only. `call`: calls for medium and high. `important_only`: calls only for high.
- **One contact covers every pending topic**, not just the due ones.
- **A text from the participant covers the information topics** waiting for their next call (relay calls, recipient updates, the deadline heads-up), which are then marked done. Callbacks and wishlist nudges stay.
- **After an exhausted welcome, texts only.** No more proactive calls (callbacks still happen); the organizer sees a label and reaches out personally. If they call or text, the welcome happens then. Relays never call someone not yet welcomed, exhausted or not, since that call would show on the organizer's dashboard as a welcome try (added 2026-12-03, [decision 0001](0001-secrecy-by-architecture.md)).
- **The welcome plan stops at the gift deadline** (or the event date when there's no deadline). A step that would land after it is dropped, and the final text goes out instead.

**Welcome by SMS.** If someone texts before their welcome is done, Santa welcomes them by text: the reveal, contact method and quiet hours, and that Santa can call too. That counts as onboarded and the welcome calls stop. This replaces 0020's "only a call counts".

**Topics.**
- **Wishlist nudge**, medium. Sized to the window from onboarding to a cutoff 3 days before the gift deadline: a text at 30% of the window (2 to 7 days), a call 20% later (2 to 5 days), then up to two retries 2 days apart at rotating times. Steps after the cutoff are dropped. It stops when they talk on a call, add an item, or say "surprise me", which is stored and shown to their Santa.
- **Recipient added items**, medium, to the giver. Waits 2 hours after the first new item so a burst becomes one contact. Removals count too (amended 2026-12-14): an item the giver had heard about that's taken off before they hear the list again is named in the update ("took this off their wishlist"), so they don't buy it. In production two buyers were told about items later removed and never heard otherwise. Found the same way, from the giver's side, using when they last heard the list (`recipient_heard_at`). Removals from before this change aren't announced. Found as `WHERE giver_id = me`, comparing the recipient's newest item with the newest one the giver has heard about, so it needs no receiver-side query ([0001](0001-secrecy-by-architecture.md)). One try: a missed call isn't retried, but the items stay marked new in their context until they talk or text.
- **Deadline heads-up**, low. Queued 10 days and due 7 days before the gift deadline, so any contact in between covers it; otherwise one call, then one text if missed. It's routed as medium, so people who prefer calls get the call and texters get one text. Skipped with no deadline, when the deadline is within 3 days of the goodbye call, or when it's under 7 days after Start.
- **Goodbye call**, the final briefing. 15:00 the day before the event: everything pending, the event details, and a goodbye ("I'll still be here before the event, but I had fun being your Santa this year!"). One text at 18:30 if missed. People who prefer texts (`sms`, `important_only`) get the goodbye text at 15:00 instead. None without an event date.
- **Announcements** from the organizer, to everyone or one person: a verbatim text, sent at once and held for quiet hours. One-way; replies reach the SMS agent, which says it can't pass them on. Editing event details after Start offers a pre-filled announcement instead of a separate "changed details" topic.
- **No gift-buying reminders.** Remembering to buy the gift is up to the participants.

**Organizer label.** One "Needs attention" badge per participant with generic reasons: couldn't reach for welcome, wishlist still empty, not answering. The reasons never mention relays or the recipient.

## Alternatives considered
- At most one low-urgency contact per day (0014). Dropped: it still allows a call every day for weeks.
- Daily retries for the wishlist nudge. Dropped: calls on consecutive days at the same time feel like a debt collector, and retrying after a real conversation ignores the person's answer.
- Fixed days for nudges. Dropped: event length varies.
- Removing the relay deadline boost. Dropped: a question near the deadline needs a quick answer.

## Consequences
Built in steps: the contact rules first, then the SMS welcome, wishlist nudges, recipient updates, announcements, and the heads-up and goodbye call. Telling an answered call from a missed one assumes ElevenLabs sends the post-call webhook for missed calls; that's on the rehearsal list.
