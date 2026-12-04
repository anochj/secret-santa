import { fromToronto, torontoParts } from "./toronto-time";

// The deadline heads-up and the goodbye call (decision 0026). All pure.

const DAY_MS = 24 * 60 * 60 * 1000;
const GOODBYE_MINUTES = 15 * 60;
const GOODBYE_MISSED_MINUTES = 18 * 60 + 30;
/** Heads-up calls go out mid-afternoon, like the goodbye. */
const HEADS_UP_MINUTES = 15 * 60;

/** A Toronto wall-clock time `days` from the Toronto day of `date`. */
function torontoDayAt(date: Date, days: number, minutes: number): Date {
  const p = torontoParts(date);
  return fromToronto(p.year, p.month, p.day + days, minutes);
}

/** When the goodbye goes out, and when its missed-call text does. */
export function goodbyeTimes(eventDate: Date): {
  at: Date;
  missedAt: Date;
  /** Toronto midnight starting the event day; nothing goes out after. */
  endsAt: Date;
} {
  return {
    at: torontoDayAt(eventDate, -1, GOODBYE_MINUTES),
    missedAt: torontoDayAt(eventDate, -1, GOODBYE_MISSED_MINUTES),
    endsAt: torontoDayAt(eventDate, 0, 0),
  };
}

/**
 * The heads-up a week before the gift deadline: queued 10 days before so any
 * conversation in between covers it, due at 15:00 seven days before. None
 * without a deadline, when the deadline is within 3 days of the goodbye
 * (that call covers it), or when they were welcomed less than a week before
 * it (the welcome just told them). `goodbyeAt` is null when no goodbye goes
 * out: no event date, or the goodbye is off.
 */
export function headsUpPlan(input: {
  giftDeadline: Date | null;
  goodbyeAt: Date | null;
  onboardedAt: Date;
}): { queueAt: Date; dueAt: Date; deadline: Date } | null {
  const { giftDeadline: deadline, goodbyeAt, onboardedAt } = input;
  if (!deadline) return null;
  if (
    goodbyeAt &&
    Math.abs(goodbyeAt.getTime() - deadline.getTime()) < 3 * DAY_MS
  ) {
    return null;
  }
  if (deadline.getTime() - onboardedAt.getTime() < 7 * DAY_MS) return null;
  return {
    queueAt: new Date(deadline.getTime() - 10 * DAY_MS),
    dueAt: torontoDayAt(deadline, -7, HEADS_UP_MINUTES),
    deadline,
  };
}

/** A heads-up call held this close to the deadline becomes the text. */
export const HEADS_UP_CALL_LATEST_MS = 2 * DAY_MS;
