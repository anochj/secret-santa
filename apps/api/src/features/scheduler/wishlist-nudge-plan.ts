import { nextAllowed, type QuietHours } from "./quiet-hours";
import { fromToronto, torontoParts } from "./toronto-time";
import { CALL_SLOTS, slotAfter } from "./welcome-plan";

const DAY = 24 * 60 * 60 * 1000;
/** Nudges stop this long before the gift deadline, when a list is too late to help. */
const STOP_BEFORE_DEADLINE = 3 * DAY;
/** With no deadline or event date, plan as for a 4-week event. */
const DEFAULT_WINDOW = 25 * DAY;
/** Call retries after the first nudge call. */
const RETRIES = 2;
/** Steps in a full plan: the text, the first call and its retries. */
export const WISHLIST_NUDGE_STEPS = 2 + RETRIES;

export type NudgeStep = { channel: "sms" | "call"; dueAt: Date };

/** When nudging stops: 3 days before the gift deadline (decision 0026). */
export function wishlistNudgeCutoff(
  onboardedAt: Date,
  deadline: Date | null,
): Date {
  return deadline
    ? new Date(deadline.getTime() - STOP_BEFORE_DEADLINE)
    : new Date(onboardedAt.getTime() + DEFAULT_WINDOW);
}

/**
 * Pure: when nudge step `index` is due, sized to the time from onboarding to
 * the cutoff (decision 0026). A text at 30% of it (2 to 7 days in), a call
 * 20% later (2 to 5 days on), then up to two retries 2 days apart at
 * rotating times of day. Undefined once the plan is used up or a step would
 * land after the cutoff.
 */
export function wishlistNudgeStep(
  index: number,
  onboardedAt: Date,
  deadline: Date | null,
  quiet: QuietHours,
): NudgeStep | undefined {
  const cutoff = wishlistNudgeCutoff(onboardedAt, deadline);
  const window = cutoff.getTime() - onboardedAt.getTime();
  if (window < 2 * DAY || index < 0 || index > 1 + RETRIES) return undefined;

  const textAt = onboardedAt.getTime() + clamp(0.3 * window, 2 * DAY, 7 * DAY);
  const step: NudgeStep =
    index === 0
      ? { channel: "sms", dueAt: nextAllowed(new Date(textAt), quiet) }
      : {
          channel: "call",
          dueAt: nextAllowed(
            callSlot(
              new Date(textAt + clamp(0.2 * window, 2 * DAY, 5 * DAY)),
              index - 1,
            ),
            quiet,
          ),
        };
  return step.dueAt <= cutoff ? step : undefined;
}

/** The least time between two nudge steps, however late the last one ran. */
const MIN_STEP_GAP = 2 * DAY;

/**
 * Pure: step `index` after the previous step ran at `lastAttemptAt`. Its
 * planned time, but never sooner than 2 days after the last step, so a late
 * step doesn't bring the next one right after it. Retry calls are timed
 * from the call that actually ran, so they always change the time of day.
 * Undefined if it lands after the cutoff.
 */
export function wishlistNudgeNext(
  index: number,
  onboardedAt: Date,
  deadline: Date | null,
  quiet: QuietHours,
  lastAttemptAt: Date,
): NudgeStep | undefined {
  const step = wishlistNudgeStep(index, onboardedAt, deadline, quiet);
  if (!step) return undefined;
  const earliest = nextAllowed(
    new Date(lastAttemptAt.getTime() + MIN_STEP_GAP),
    quiet,
  );
  let dueAt = step.dueAt;
  if (step.channel === "call" && index > 1) {
    // A retry follows the call that actually ran: 2 days on, at another
    // time of day. On schedule, that's the planned slot.
    const rotated = slotAfter(lastAttemptAt, MIN_STEP_GAP / DAY);
    dueAt = nextAllowed(
      rotated >= earliest ? rotated : callSlot(earliest, 0),
      quiet,
    );
  } else if (dueAt < earliest) {
    dueAt =
      step.channel === "call"
        ? nextAllowed(callSlot(earliest, 0), quiet)
        : earliest;
  }
  return dueAt <= wishlistNudgeCutoff(onboardedAt, deadline)
    ? { ...step, dueAt }
    : undefined;
}

/**
 * The first call goes in the first slot at or after `earliest`; retry `n`
 * is 2n days on, n slots later in the day, rolling to the next day past the
 * last slot, so no two calls land at the same time of day.
 */
function callSlot(earliest: Date, retry: number): Date {
  // Slots are whole minutes, so round up: 15:00:30 must not get 15:00.
  const minute = 60_000;
  const p = torontoParts(
    new Date(Math.ceil(earliest.getTime() / minute) * minute),
  );
  const first = CALL_SLOTS.findIndex((s) => s >= p.minutes);
  const slot = first === -1 ? 0 : first;
  const day = p.day + (first === -1 ? 1 : 0);
  const n = slot + retry;
  return fromToronto(
    p.year,
    p.month,
    day + 2 * retry + Math.floor(n / CALL_SLOTS.length),
    CALL_SLOTS[n % CALL_SLOTS.length] as number,
  );
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}
