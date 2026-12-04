# Scheduler

Start, welcome calls, missed-welcome texts and callbacks, as of 2026-11-10. Decisions [0014](../decisions/0014-smart-scheduler-in-p0.md) and [0020](../decisions/0020-welcome-and-contact-rules.md) set the rules; this note covers how they're built.

## Topics

`scheduled_contacts` holds per-person topics: `welcome`, `callback`, `relay` ([relays.md](relays.md)), `wishlist_nudge`, `recipient_update`, `announcement` ([announcements.md](announcements.md)), `deadline_headsup`, `goodbye` and `confirmation` ([calls.md](calls.md)). Each has a `due_at`, a `status` (`pending`, `done`, `canceled`, `exhausted`), an `urgency`, and `attempts`, which for a welcome is its step in the plan. Dedupe keys: `welcome:participant:<id>`, `callback:call:<callId>`, `wishlist_nudge:participant:<id>`, `recipient_update:participant:<id>:item:<newestItemId>`, `announcement:<uuid>:participant:<id>`, `confirmation:call:<callId>`.

- **Start** (`startEvent`, `features/events/events.service.ts`): only from `paired`. Sets the event `active` and queues a welcome for every participant, due now. Organizers run it with the Start button on the event page.
- **Callbacks** come from post-call extraction (`callback_at`, Toronto local time). Past times and times more than a month out are dropped.

## The tick

`runSchedulerTick` runs every minute from `index.ts` (`setInterval`, never overlapping). For each participant with a topic due, it makes at most one contact:

1. Archived event: cancel their topics.
2. Onboarded: their welcome is done.
3. Inside quiet hours: push the due topics to when quiet hours end. Nothing overrides this, callbacks included.
   Then relay texts go out. Until they're onboarded, relay call topics are canceled: texts only. A relay call before the welcome would also count as a welcome try, which the organizer sees, so it would show an organizer who plays whose phone their relay rang ([decision 0001](../decisions/0001-secrecy-by-architecture.md)); after an exhausted welcome the organizer reaches out instead ([decision 0026](../decisions/0026-proactive-topics-and-contact-rules.md)). Callbacks still call.
4. A due callback, relay call, or welcome whose step is a call, means a call (if it fails to start, only the topics behind it get the error and the retry; due texts go out on the next tick): check the call gap and the caps, start it with `buildCallContext` (and `language: "ta"` for Tamil speakers), record the outbound `calls` row (its `scheduled_contact_id` is the person's own call topic when one would have called by itself, so not one the two-day gap was holding back; else the relay or recipient update that set it off, so the dashboard can leave those out), mark callbacks done, and advance the welcome. One call covers everything, so a callback also counts as a welcome attempt.
5. A welcome whose step is an SMS sends it and advances.

A failed call start or SMS keeps the step, records `last_error`, and retries in 30 minutes.

## Welcome plan

`WELCOME_PLAN` in `welcome-plan.ts`: call; call 1 day later; call 2 days later; the "Santa tried calling you" SMS an hour after that, which also asks them to save the number as Santa so screening lets later calls through ([decision 0023](../decisions/0023-prompt-override-and-screening.md)); three more calls 2 days apart; then the final SMS, and the topic is `exhausted`. A step that would land after the gift deadline (or the event date with no deadline) is dropped and the final SMS goes out instead (`nextWelcomeStep`, [decision 0026](../decisions/0026-proactive-topics-and-contact-rules.md)); `attempts` then jumps to the final step. The cutoff is checked again when a step comes due (`welcomeStepNow`), so a retry held past it by quiet hours, caps or failed starts sends the final SMS instead. The first call, at Start, always goes ahead. The dashboard shows an exhausted welcome as "Couldn't reach them". Day gaps land on the next of three Toronto slots (11:00, 15:00, 18:30) at least 2 hours later in the day than the last attempt, rolling to the following day if none is, so each retry is at least the gap later and at a different time of day. Then quiet hours are applied.

We don't detect missed calls. A welcome is simply not done until extraction reports a reveal, or an SMS welcome records one (`onboarded_at`), so when the next step comes due, the last call is treated as missed.

## Wishlist nudges

`wishlistNudgeStep` in `wishlist-nudge-plan.ts` ([decision 0026](../decisions/0026-proactive-topics-and-contact-rules.md)) sizes the plan to the window from `onboarded_at` to a cutoff 3 days before the gift deadline (the event date with no deadline; 25 days with neither). Step 0 is a text at 30% of the window, clamped to 2 to 7 days. Step 1 is a call 20% later, clamped to 2 to 5 days, in the first call slot at or after that. Steps 2 and 3 are retries 2 and 4 days on, each one slot later in the day, rolling to the next day past 18:30. Quiet hours apply, and any step after the cutoff ends the plan. A window under 2 days gets no nudges, and snapping to a slot can push a short event's call past the cutoff, so a 1-week event gets only the text. Property tests: no step after the cutoff or in quiet hours, and calls at least 2 days apart (less an hour for DST).

**Queued** by `queueWishlistNudge` when a welcome finishes, on a call (post-call extraction) or by text (`recordSmsWelcome`), if their list is empty, they haven't said "surprise me", and the plan has a step. Its `created_at` is `onboarded_at`, so the welcome call itself doesn't count as answering it. On their own calls Santa isn't told about the nudge, only that their list is empty, but talking still ends it.

**Each tick**, before anything else, a pending nudge is marked done if they have an item, set `surprise_me_at`, or talked with Santa on a call, either way, started since it was queued (`calls.status = completed`, which post-call extraction sets only when they themself spoke, not a screener or voicemail). When it comes due past the cutoff it's exhausted. A text step sends `WISHLIST_NUDGE_SMS`. A call step goes through `routeChannel` at medium priority: a call is subject to the 2-day gap and caps like any other, and its reasons ask about the wishlist; a text-only route sends one `WISHLIST_FOLLOW_UP_SMS` and skips the retries, since texts aren't missed. Any call while a nudge is pending and its plan is still running (before the cutoff, not settling), due or not, includes the wishlist reason; if they answer, the nudge is done at its next look. A call placed for another topic while a nudge step is due, text or call, also counts as that step. Each step after the first is at least 2 days after the last one actually ran (`wishlistNudgeNext`), so downtime or failed sends don't bunch them up; retry calls are timed from the call that actually ran, 2 days on at a different time of day (`slotAfter`, shared with the welcome plan; on schedule that's the planned slot), and one that would then land after the cutoff is dropped. After the last step the nudge stays pending a day (`NUDGE_SETTLE_MS`) with `attempts` past the plan, so an answered last call ends it done rather than exhausted.

## Recipient updates

`recipient-update.service.ts` ([decision 0026](../decisions/0026-proactive-topics-and-contact-rules.md)) tells a giver when their recipient adds to their wishlist. It's pull-based, so adding an item never asks who has that person ([decision 0001](../decisions/0001-secrecy-by-architecture.md)): each tick, `queueRecipientUpdates` goes through the welcomed participants of active events, looks up each one's own recipient (`findRecipientId`, `WHERE giver_id = me`), and compares that person's live items with `participants.recipient_seen_item_id`, the newest item they've heard about. Item IDs only grow, so this needs no clocks. If there are new items and no update is pending, it queues one at medium priority, due 2 hours on, so a burst of additions becomes one contact. Its payload's `throughItemId` is the newest item it covers; when its call or text goes out, that moves up to everything the contact reached for. Each batch gets one try: a new update is queued only for items newer than every earlier update's `throughItemId`. The dedupe key names the newest item.

What a conversation showed is a snapshot (`recipientSnapshot`, the recipient's newest item ID, 0 for an empty list) taken when its context is built: on `calls.recipient_seen_item_id` at call start, either direction, and in memory for a text. `recipient_seen_item_id` moves up to it (never back) when they talked on that call (post-call, `completed`), when the SMS agent's reply went out, or to the newest item in the update text. A placed call that nobody answers moves nothing, so items added during a call, or while the model works on a reply, stay new. The welcome counts like any call; before it nothing is new.

At contact time an update is done without contacting them if they've heard up to its newest item, or if the new items were removed again. Otherwise `routeChannel` picks the channel: `call` people get a call, subject to the 2-day gap and caps like any other, whose reasons say their recipient added something; `sms` and `important_only` people get `recipientUpdateSms`, which names the first three new items, says how many more there are, and says "your giftee", never a name. Only the named items count as heard; the rest stay new for their next talk or text. Any call while an update is pending, due or not, covers it, so the topic is done once the call is placed. If it's missed, it isn't retried, even for items added while it waited, but the items stay new in their context until they talk or text, and the next addition queues a new update that lists them all.

Context marks new items: `recipient_wishlist` shows them with " (new)" on calls and texts, and the call and SMS prompts say to mention them briefly.

`routeChannel` in `channel.ts` decides call or text from preference and the topic's fixed priority: `sms` texts; `important_only` calls only for high; `call` or not set calls for medium and high; texts only after an exhausted welcome.

## Deadline heads-up and goodbye

`countdown.ts` (pure) and `countdown.service.ts` ([decision 0026](../decisions/0026-proactive-topics-and-contact-rules.md)). Each tick, `queueCountdown` goes through the welcomed participants of active events and keeps both topics in step with the event's dates. Their dedupe keys carry the date (`goodbye:participant:<id>:<eventDate>`, `deadline_headsup:participant:<id>:<giftDeadline>`), so when the organizer moves a date the old pending topic is canceled and a new one queued; clearing the date cancels it.

**Heads-up** (low): queued 10 days before the gift deadline, due at 15:00 seven days before. None without a deadline, when the deadline is within 3 days of the goodbye (only while the goodbye is on), or when they were welcomed less than a week before the deadline (the decision says "after Start"; welcome time is what's stored, and it's when they heard the deadline). Any call they talk on or any text they send after it's queued covers it. Any call Santa places while it's pending carries the reason. When due it goes through the router at medium, not low, so `call` people get a call (Anoch's choice) and `sms` and `important_only` people a text. The call is subject to the 2-day gap; 3 hours after it (`HEADS_UP_SETTLE_MS`), if they didn't talk, `headsUpSms` goes out. A call still held within 2 days of the deadline becomes the text, and nothing goes out after the deadline.

**Goodbye** (medium), off unless `GOODBYE_ENABLED` is set ([decision 0032](../decisions/0032-goodbye-off-by-default.md)); while off, `queueCountdown` queues none and cancels pending ones. 15:00 Toronto the day before the event date, exempt from the call gap (caps still apply). `call` people get the goodbye call, whose reasons say it's the last call: go over the event details and anything pending, then say goodbye. If they didn't talk on it, `goodbyeSms` goes out at 18:30. `sms` and `important_only` people get `goodbyeSms` at 15:00 instead (Anoch's choice). Any call placed while it's due counts as the goodbye call. A goodbye still due after 18:30 is a text, and nothing goes out once the event day starts.

## Caps

`CALLS_PER_PERSON_PER_DAY` (5) and `CALLS_PER_DAY` (300) count outbound calls in the last 24 hours. A person at their cap has their call topics looked at again an hour later; at the instance cap, calls wait for a later tick. Either way the tick carries on, so due texts (relays, welcome SMS, wishlist nudges, recipient updates) still go out, for that person too. Outbound `calls.created_at` is stamped with the scheduler's clock so the caps use the same time as the rows they count.

`LIVE_CALLS` (8) caps calls on the line at once, inbound included, below ElevenLabs' Creator concurrency of 10 ([decision 0031](../decisions/0031-live-call-cap.md)). `countLiveCalls` counts calls with no `ended_at` that started in the last 20 minutes (`LIVE_CALL_MAX_MS`: the agent's 900-second limit plus ringing and a long tick, since `started_at` is the tick's clock). A transcript or a failed start ends a call ([calls.md](calls.md)); a call whose webhook never comes stops counting after the 20 minutes. At the cap, call topics stay due for the next tick, like the instance cap, so a Start's welcomes go out as earlier calls end.

## Call gap

Santa leaves at least 2 days between calls it decides on ([decision 0026](../decisions/0026-proactive-topics-and-contact-rules.md)), measured from the last outbound call of any kind. If every due call topic is subject to the gap and it hasn't passed, they move to when it ends (then quiet hours), and the tick carries on with any texts. Callbacks, welcome retries and high-urgency relays skip it; when one of them places a call, that call covers the waiting topics too. Texts don't count.

## Time

`toronto-time.ts` converts between UTC and Toronto wall-clock with `Intl`, including DST: a time in the spring gap (02:30 on the March change) means the moment an hour on, and a time in the autumn overlap means its first occurrence. `nextAllowed` always moves forward and re-checks, because on the spring day a quiet-hours end in the missing hour can land inside the next quiet window, and in the autumn overlap the first occurrence can be earlier than the time it started from. Those cases were found by the property test failing about once in five runs. `quiet-hours.ts` handles windows that wrap midnight; equal start and end means no quiet hours. Property tests run 1,000 random cases each: no due time is ever inside quiet hours, none comes before its gap, and local times round-trip.

## To check on a real phone

- Whether ElevenLabs also calls our call-start webhook for outbound calls. If it does, that webhook inserts an inbound `calls` row first and the scheduler's outbound insert is skipped (same conversation ID), so the call is logged as inbound and doesn't count toward the caps.
- That a voicemail ends the call silently and the welcome stays pending.
