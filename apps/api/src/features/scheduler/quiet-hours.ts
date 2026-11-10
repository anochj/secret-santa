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
  if (!isQuiet(date, quiet)) return date;
  const p = torontoParts(date);
  const end = hhmmToMinutes(quiet.end);
  // Inside quiet hours, the end is today if it's still ahead, else tomorrow.
  const dayOffset = p.minutes < end ? 0 : 1;
  return fromToronto(p.year, p.month, p.day + dayOffset, end);
}
