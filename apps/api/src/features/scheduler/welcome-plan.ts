import { nextAllowed, type QuietHours } from "./quiet-hours";
import { fromToronto, torontoParts } from "./toronto-time";

export type WelcomeAction =
  | { action: "call" }
  | { action: "sms"; message: "missed" | "welcome" };

type Step = WelcomeAction & {
  /** Wait before this step, after the previous one. */
  gap: { days: number } | { hours: number } | null;
};

/**
 * Decision 0034: a call at Start and a "call me back" text if they miss it;
 * a second call the next day at a different time, and the welcome itself by
 * text if they miss that too. Two calls in all.
 */
export const WELCOME_PLAN: Step[] = [
  { action: "call", gap: null },
  { action: "sms", message: "missed", gap: { hours: 1 } },
  { action: "call", gap: { days: 1 } },
  { action: "sms", message: "welcome", gap: { hours: 1 } },
];

/** Toronto times Santa aims for on retries: late morning, afternoon, evening. */
export const CALL_SLOTS = [11 * 60, 15 * 60, 18 * 60 + 30];

/** A retry slot must be at least this much later in the day than the last try. */
const SLOT_SHIFT_MINUTES = 120;

/**
 * Pure: whether Santa's welcome text did the welcome (decision 0034).
 * `attempts` reaches the plan's length only once that text has gone out; a
 * welcome done on a call or by the SMS agent stops short of it.
 */
export function welcomedByText(attempts: number): boolean {
  return attempts >= WELCOME_PLAN.length;
}

export function welcomeStep(index: number): WelcomeAction | undefined {
  const step = WELCOME_PLAN[index];
  if (!step) return undefined;
  return step.action === "call"
    ? { action: "call" }
    : { action: "sms", message: step.message };
}

/**
 * Pure: the step to take now for a welcome at step `index`. A retry held
 * past `cutoff` by quiet hours, caps or failed starts becomes the welcome
 * text (decision 0026). The first call, at Start, always goes ahead.
 */
export function welcomeStepNow(
  index: number,
  now: Date,
  cutoff: Date | null,
): number {
  const final = WELCOME_PLAN.length - 1;
  return index > 0 && index < final && cutoff && now > cutoff ? final : index;
}

/**
 * Pure: the step to take next once `index` steps are done, or undefined when
 * the plan is used up. A step that would land after `cutoff` (the gift
 * deadline) is dropped in favour of the welcome text (decision 0026).
 */
export function nextWelcomeStep(
  index: number,
  lastAttemptAt: Date,
  quiet: QuietHours,
  cutoff: Date | null,
): { index: number; dueAt: Date } | undefined {
  const dueAt = welcomeDueAt(index, lastAttemptAt, quiet);
  if (!dueAt) return undefined;
  const final = WELCOME_PLAN.length - 1;
  if (!cutoff || dueAt <= cutoff || index >= final) return { index, dueAt };
  const finalDueAt = welcomeDueAt(final, lastAttemptAt, quiet);
  return finalDueAt && { index: final, dueAt: finalDueAt };
}

/**
 * Pure: when step `index` is due, given when the previous step ran. Day gaps
 * land `days` later on a different time of day (`slotOnDay`). Undefined once
 * the plan is used up.
 */
export function welcomeDueAt(
  index: number,
  lastAttemptAt: Date,
  quiet: QuietHours,
): Date | undefined {
  const step = WELCOME_PLAN[index];
  if (!step) return undefined;
  if (!step.gap) return nextAllowed(lastAttemptAt, quiet);
  if ("hours" in step.gap) {
    return nextAllowed(
      new Date(lastAttemptAt.getTime() + step.gap.hours * 3_600_000),
      quiet,
    );
  }
  return nextAllowed(slotOnDay(lastAttemptAt, step.gap.days), quiet);
}

/**
 * Pure: the call slot on the day `days` after `last`, at least 2 hours later
 * in the day than it was, or that day's first slot if none is. So a call
 * late on Start day is retried the next morning, not the day after.
 */
export function slotOnDay(last: Date, days: number): Date {
  const p = torontoParts(last);
  const later = CALL_SLOTS.find((s) => s >= p.minutes + SLOT_SHIFT_MINUTES);
  return fromToronto(
    p.year,
    p.month,
    p.day + days,
    later ?? (CALL_SLOTS[0] as number),
  );
}

/**
 * Pure: the call slot `days` days after `last`, at least 2 hours later in
 * the day than it was, rolling to the next day's first slot if none is. So a
 * retry is at least `days` later and at a different time of day. Used by the
 * wishlist nudge.
 */
export function slotAfter(last: Date, days: number): Date {
  const p = torontoParts(last);
  const later = CALL_SLOTS.find((s) => s >= p.minutes + SLOT_SHIFT_MINUTES);
  const slot = later ?? (CALL_SLOTS[0] as number);
  const day = p.day + days + (later === undefined ? 1 : 0);
  return fromToronto(p.year, p.month, day, slot);
}
