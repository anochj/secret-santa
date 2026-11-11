import { fromToronto, hhmmToMinutes, torontoParts } from "./toronto-time";

export type QuietHours = { start: string; end: string };

/** Whether `date` falls inside quiet hours, which may wrap midnight. Equal start and end means none. */
export function isQuiet(date: Date, quiet: QuietHours): boolean {
  const start = hhmmToMinutes(quiet.start);
  const end = hhmmToMinutes(quiet.end);
  if (start === end) return false;
  const now = torontoParts(date).minutes;
  return start < end ? now >= start && now < end : now >= start || now < end;
}

/**
 * The earliest instant at or after `date` outside quiet hours: `date` itself,
 * or the moment quiet hours end. Quiet hours always win (decision 0020).
 */
export function nextAllowed(date: Date, quiet: QuietHours): Date {
  // Usually one step. Around DST it can take another: on the spring day an
  // end time in the missing hour can land inside the next quiet window.
  let at = date;
  for (let i = 0; i < 4 && isQuiet(at, quiet); i++)
    at = quietEndAfter(at, quiet);
  return at;
}

const HOUR_MS = 60 * 60 * 1000;

/** The first moment strictly after `at` when the quiet-hours end time comes round. */
function quietEndAfter(at: Date, quiet: QuietHours): Date {
  const p = torontoParts(at);
  const end = hhmmToMinutes(quiet.end);
  for (let dayOffset = 0; dayOffset <= 2; dayOffset++) {
    const first = fromToronto(p.year, p.month, p.day + dayOffset, end);
    if (first > at) return first;
    // On the autumn day the end time can happen twice, an hour apart.
    const second = new Date(first.getTime() + HOUR_MS);
    if (second > at && torontoParts(second).minutes === end) return second;
  }
  return fromToronto(p.year, p.month, p.day + 3, end);
}
