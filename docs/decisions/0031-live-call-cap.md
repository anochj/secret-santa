# 0031. Cap calls on the line at once

- Date: 2026-12-03
- Status: Accepted

## Context
Start queues a welcome for everyone, due now, and the scheduler places each call as soon as ElevenLabs accepts the last one. A group of 40 meant 40 calls within a minute. The daily caps (decision 0020) don't limit that. ElevenLabs' Creator plan runs 10 agent calls at once. Above that, "burst" calls up to 3× the limit cost double, and calls past the burst ceiling are rejected, then retried by the scheduler 30 minutes later, all together. Someone calling Santa back during the burst needs a slot too.

## Decision
- `LIVE_CALLS` (default 8) caps calls on the line at once. A call counts until a post-call webhook sets its `ended_at`, in either direction, so callbacks count too. A transcript sets it before extraction runs, and so does `call_initiation_failure` (busy, no answer or failed), which also records why as the call's status.
- At the cap, the scheduler leaves call topics due for the next tick, like the instance daily cap. Texts still go out. Inbound calls are never refused.
- A call with no post-call webhook stops counting 20 minutes after it started: the agent's 900-second limit plus room for ringing and a long tick, since an outbound call's `started_at` is the tick's clock. This covers a lost webhook.
- 8 rather than 10 leaves two slots at normal price for people calling back. When those are full too, callers go into burst, which costs more but connects.

## Alternatives considered
- Spread welcomes over the day when Start queues them. Rejected: it holds back everyone even when the line is free, and does nothing for callbacks or other calls.
- A cap of 10. Rejected: a callback during a Start would always be billed at burst rates.

## Consequences
- A Start's welcomes go out in waves, as calls end: about 15 minutes for a group of 40 if calls average 3 minutes. An unanswered call frees its slot when it stops ringing.
- Changing the ElevenLabs plan means changing `LIVE_CALLS`.
- The count assumes one instance, as decision 0030 does.
- Known gaps, accepted (Codex review, 2026-12-03). Unknown callers get no `calls` row (decision 0018), so they don't count while they hear the fixed greeting; the two spare slots cover them. A failed-start webhook that arrives before the scheduler has saved the call row finds nothing, and the call holds its slot for the 20 minutes. That needs the failure within the moment ElevenLabs takes to answer `startCall`, so it isn't handled.
