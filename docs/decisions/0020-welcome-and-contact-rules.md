# 0020. Welcome calls, contact method and contact limits

- Date: 2026-11-10
- Status: Accepted. Amends [0014](0014-smart-scheduler-in-p0.md). Amended by [0026](0026-proactive-topics-and-contact-rules.md): an SMS welcome counts, the plan stops at the gift deadline. Amended by [0034](0034-two-welcome-calls.md): two welcome calls, then the welcome by text.

## Context
[Decision 0014](0014-smart-scheduler-in-p0.md) counted a welcome as done once extraction found a contact preference, and let callback requests override quiet hours. Anoch wants every participant to hear the welcome call, quiet hours never broken, and generous limits that still protect his bill now that other groups share it ([decision 0018](0018-shared-instance-roles.md)). Keep it simple.

## Decision
**Contact method.** The organizer may preset `call`, `sms` or `important_only` when adding someone. The welcome call asks anyway, and the answer wins. The participant can change it later by call, SMS or the web view. There's no separate "calls only" flag, and `language = ta` doesn't change the channel: Tamil speakers still get English SMS ([decision 0013](0013-participant-language.md)).

**Welcome.**
- Every participant gets a welcome call. It confirms their name, asks contact method and quiet hours (default 21:00 to 09:00), checks they're somewhere private, then reveals their recipient.
- The welcome is done when extraction reports the reveal happened on a call. If the participant calls Santa first, that call counts. Seeing the recipient by SMS or on the web (both allowed once `active`) doesn't count.
- Missed welcomes are spread out: the 2nd attempt at least a day after the 1st and at a different time of day, the 3rd at least 2 days after that. After the 3rd miss an SMS asks them to call Santa. Attempts 4 to 6 come about every 2 days. After the 6th, the welcome is exhausted: Santa stops calling for it and sends a last SMS saying they can call or text to find out who they have.

**Quiet hours always win.** No contact, including relay SMS and callback requests, happens inside a person's quiet hours. A callback requested inside them moves to when they end. Callback requests still override backoff and the low-urgency daily limit.

**Limits** (env, with these defaults):

| Limit | Default |
| --- | --- |
| Outbound calls, whole instance | 300 a day |
| Proactive calls per person | 5 a day, hard cap; the scheduler bundles topics so it rarely gets near it |
| SMS agent replies | 200 per person a day, 2,000 a day overall; past that, one fixed "Santa's resting" reply |
| Login codes per phone | 5 an hour, 20 a day; 5 wrong tries lock a code |
| Call length | 15 minutes, set on the ElevenLabs agent; the prompt aims for 5 |

**STOP.** Twilio blocks SMS to numbers that texted STOP. We don't track it: a send that fails counts as a channel failure on the organizer's view.

## Alternatives considered
- A reveal on any channel completes the welcome. Dropped: Anoch wants everyone to get the welcome call.
- Callback requests override quiet hours, as in 0014. Dropped: quiet hours always win.
- An opt-out column so the router can fall back to calls. Dropped (YAGNI).

## Consequences
Extraction outputs a `revealed` flag, a contact method, quiet hours and callback requests. `nextContact` tests cover the spacing, the exhaustion at 6, the 5-call cap, and quiet hours that wrap midnight beating callback requests.
