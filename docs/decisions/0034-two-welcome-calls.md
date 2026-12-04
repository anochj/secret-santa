# 0034. Two welcome calls, then the welcome by text

- Date: 2026-12-04
- Status: Accepted. Amends [0020](0020-welcome-and-contact-rules.md) and [0026](0026-proactive-topics-and-contact-rules.md).

## Context
[Decision 0020](0020-welcome-and-contact-rules.md) gave the welcome up to six calls over about ten days, with a "call me back" text after the third miss and a final "text me 'who do I have?'" after the sixth. Someone who missed the first call heard nothing else for days, and someone who never picked up never learned who they were buying for unless they texted first. Anoch wants every participant welcomed within a day or so, by text if calls don't get through, and Santa not to keep calling.

## Decision
- **At most two welcome calls.** The first goes out at Start. If they miss it, a short text an hour later: "Hey, it's Santa! I tried calling you about {event}, but you didn't pick up. Try calling me back on this number!", still asking them to save the number as Santa ([decision 0023](0023-prompt-override-and-screening.md)). The text is skipped if they talked on the call but the reveal didn't happen (for example, they weren't somewhere private), since they did pick up.
- **The second call is the next day**, at a slot at least 2 hours later in the day than the text, or the next morning's first slot if none is (11:00, 15:00 or 18:30 Toronto, then quiet hours).
- **If they miss that too, Santa sends the welcome by text an hour later**: the reveal, two of their recipient's wishlist items, the date, budget and gift deadline, a question about how they'd like to be reached, and their quiet hours. It's a fixed template in code built from the same variables as a call, with each wishlist item cut to 100 characters so it always fits in one Twilio message (1,600 characters), so it holds only their own data and their own recipient ([decision 0001](0001-secrecy-by-architecture.md)). It counts as their welcome, like the SMS agent's welcome ([decision 0026](0026-proactive-topics-and-contact-rules.md)): `onboarded_at` is set, the wishlist nudge is queued, and their recipient's list counts as heard. Replies go to the SMS agent as usual, which can set their contact method and quiet hours.
- The cutoff from 0026 still applies: a step that would land after the gift deadline is dropped and the welcome text goes out instead.
- A welcome still pending at a step past this plan's end, saved under the six-call plan, gets the welcome text next instead of being stuck. No migration.

## Alternatives considered
- Keep six calls and only add the text after the first miss. Dropped: Anoch wants two calls at most.
- Have the SMS agent write the welcome text. Dropped: it runs on an incoming text, and a fixed template can't reveal anything it shouldn't.
- Text the welcome as an invitation ("text me 'who do I have?'") and reveal only on a reply. Dropped: Anoch asked for the welcome itself by text.

## Consequences
The welcome text names the recipient without checking that the person is somewhere private, which the call does. A welcome topic now always ends `done`, so the dashboard's "Couldn't reach them" chip and the "Couldn't reach them for the welcome" attention reason, both shown for an `exhausted` welcome, no longer appear; "Not answering" still covers people who never pick up. So the organizer can tell they may never have talked with Santa, the dashboard shows "Welcomed by text" instead of "Knows their person" for someone Santa's welcome text onboarded. The welcome topic's payload is set to `{ byText: true }` when that text goes out; the step count can't tell, since a welcome from the older six-call plan can pass this plan's length on a call. Routing "texts only after an exhausted welcome" (0026) no longer comes up for welcomes.
