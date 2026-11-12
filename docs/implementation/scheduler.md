# Scheduler

Start, welcome calls, missed-welcome texts and callbacks, as of 2026-11-10. Decisions [0014](../decisions/0014-smart-scheduler-in-p0.md) and [0020](../decisions/0020-welcome-and-contact-rules.md) set the rules; this note covers how they're built.

## Topics

`scheduled_contacts` holds per-person topics: `welcome`, `callback`, and `relay` (used by the relay branch). Each has a `due_at`, a `status` (`pending`, `done`, `canceled`, `exhausted`), an `urgency`, and `attempts`, which for a welcome is its step in the plan. Dedupe keys: `welcome:participant:<id>`, `callback:call:<callId>`.

- **Start** (`startEvent`, `features/events/events.service.ts`): only from `paired`. Sets the event `active` and queues a welcome for every participant, due now. Organizers run it with the Start button on the event page.
- **Callbacks** come from post-call extraction (`callback_at`, Toronto local time). Past times and times more than a month out are dropped.

## The tick

`runSchedulerTick` runs every minute from `index.ts` (`setInterval`, never overlapping). For each participant with a topic due, it makes at most one contact:

1. Archived event: cancel their topics.
2. Onboarded: their welcome is done.
3. Inside quiet hours: push the due topics to when quiet hours end. Nothing overrides this, callbacks included.
   Then relay texts go out. If their welcome is exhausted and they still aren't onboarded, relay call topics are canceled: texts only, and the organizer reaches out ([decision 0026](../decisions/0026-proactive-topics-and-contact-rules.md)). Callbacks still call.
4. A due callback, relay call, or welcome whose step is a call, means a call: check the call gap and the caps, start it with `buildCallContext` (and `language: "ta"` for Tamil speakers), record the outbound `calls` row, mark callbacks done, and advance the welcome. One call covers everything, so a callback also counts as a welcome attempt.
5. A welcome whose step is an SMS sends it and advances.

A failed call start or SMS keeps the step, records `last_error`, and retries in 30 minutes.

## Welcome plan

`WELCOME_PLAN` in `welcome-plan.ts`: call; call 1 day later; call 2 days later; the "Santa tried calling you" SMS an hour after that, which also asks them to save the number as Santa so screening lets later calls through ([decision 0023](../decisions/0023-prompt-override-and-screening.md)); three more calls 2 days apart; then the final SMS, and the topic is `exhausted`. A step that would land after the gift deadline (or the event date with no deadline) is dropped and the final SMS goes out instead (`nextWelcomeStep`, [decision 0026](../decisions/0026-proactive-topics-and-contact-rules.md)); `attempts` then jumps to the final step. The cutoff is checked again when a step comes due (`welcomeStepNow`), so a retry held past it by quiet hours, caps or failed starts sends the final SMS instead. The first call, at Start, always goes ahead. The dashboard shows an exhausted welcome as "Couldn't reach them". Day gaps land on the next of three Toronto slots (11:00, 15:00, 18:30) at least 2 hours later in the day than the last attempt, rolling to the following day if none is, so each retry is at least the gap later and at a different time of day. Then quiet hours are applied.

We don't detect missed calls. A welcome is simply not done until extraction reports a reveal, or an SMS welcome records one (`onboarded_at`), so when the next step comes due, the last call is treated as missed.

## Caps

`CALLS_PER_PERSON_PER_DAY` (5) and `CALLS_PER_DAY` (300) count outbound calls in the last 24 hours. A person at their cap is looked at again an hour later; at the instance cap, calls wait for a later tick but the tick carries on, so texts (relays, welcome SMS) still go out. Outbound `calls.created_at` is stamped with the scheduler's clock so the caps use the same time as the rows they count.

## Call gap

Santa leaves at least 2 days between calls it decides on ([decision 0026](../decisions/0026-proactive-topics-and-contact-rules.md)), measured from the last outbound call of any kind. If every due call topic is subject to the gap and it hasn't passed, they move to when it ends (then quiet hours), and the tick carries on with any texts. Callbacks, welcome retries and high-urgency relays skip it; when one of them places a call, that call covers the waiting topics too. Texts don't count.

## Time

`toronto-time.ts` converts between UTC and Toronto wall-clock with `Intl`, including DST: a time in the spring gap (02:30 on the March change) means the moment an hour on, and a time in the autumn overlap means its first occurrence. `nextAllowed` always moves forward and re-checks, because on the spring day a quiet-hours end in the missing hour can land inside the next quiet window, and in the autumn overlap the first occurrence can be earlier than the time it started from. Those cases were found by the property test failing about once in five runs. `quiet-hours.ts` handles windows that wrap midnight; equal start and end means no quiet hours. Property tests run 1,000 random cases each: no due time is ever inside quiet hours, none comes before its gap, and local times round-trip.

## To check on a real phone

- Whether ElevenLabs also calls our call-start webhook for outbound calls. If it does, that webhook inserts an inbound `calls` row first and the scheduler's outbound insert is skipped (same conversation ID), so the call is logged as inbound and doesn't count toward the caps.
- That a voicemail ends the call silently and the welcome stays pending.
