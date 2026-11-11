// Everyone is in Toronto (PRD non-goals). Quiet hours and call slots are
// Toronto wall-clock times; everything stored is UTC.

const TORONTO = "America/Toronto";

const partsFormat = new Intl.DateTimeFormat("en-US", {
  timeZone: TORONTO,
  hourCycle: "h23",
  year: "numeric",
  month: "numeric",
  day: "numeric",
  hour: "numeric",
  minute: "numeric",
  second: "numeric",
});

export type TorontoParts = {
  year: number;
  month: number;
  day: number;
  /** Minutes since Toronto midnight, 0 to 1439. */
  minutes: number;
};

export function torontoParts(date: Date): TorontoParts {
  const parts = partsFormat.formatToParts(date);
  const get = (type: string) =>
    Number(parts.find((p) => p.type === type)?.value);
  return {
    year: get("year"),
    month: get("month"),
    day: get("day"),
    minutes: get("hour") * 60 + get("minute"),
  };
}

/** Toronto's UTC offset at `date`, in minutes (e.g. -300 in winter). */
function offsetMinutes(date: Date): number {
  const p = torontoParts(date);
  const second = date.getUTCSeconds();
  const asUtc = Date.UTC(
    p.year,
    p.month - 1,
    p.day,
    Math.floor(p.minutes / 60),
    p.minutes % 60,
    second,
  );
  return Math.round(
    (asUtc - date.getTime() + date.getUTCMilliseconds()) / 60000,
  );
}

/**
 * The instant of a Toronto wall-clock time. Days past the end of the month
 * roll over, so `day + 2` works. During the autumn DST overlap it picks the
 * first occurrence; in the spring gap it lands an hour later.
 */
export function fromToronto(
  year: number,
  month: number,
  day: number,
  minutes: number,
): Date {
  const guess = Date.UTC(year, month - 1, day, 0, minutes);
  const first = guess - offsetMinutes(new Date(guess)) * 60000;
  return new Date(guess - offsetMinutes(new Date(first)) * 60000);
}

/** Parses `HH:MM` into minutes since midnight. */
export function hhmmToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
}

/** Parses Toronto local `YYYY-MM-DDTHH:MM`, or undefined if malformed. */
export function parseTorontoLocal(value: string): Date | undefined {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value);
  if (!match) return undefined;
  const [, y, mo, d, h, mi] = match.map(Number) as [
    number,
    number,
    number,
    number,
    number,
    number,
  ];
  if (mo < 1 || mo > 12 || d < 1 || d > 31 || h > 23 || mi > 59) {
    return undefined;
  }
  return fromToronto(y, mo, d, h * 60 + mi);
}

/** `YYYY-MM-DDTHH:MM` in Toronto, for prompts. */
export function formatTorontoLocal(date: Date): string {
  const p = torontoParts(date);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${p.year}-${pad(p.month)}-${pad(p.day)}T${pad(Math.floor(p.minutes / 60))}:${pad(p.minutes % 60)}`;
}
