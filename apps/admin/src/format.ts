/**
 * Shows a stored E.164 number the way people write it locally: North American
 * numbers as "(416) 555-0142", anything else unchanged.
 */
export function formatPhone(e164: string): string {
  const m = /^\+1(\d{3})(\d{3})(\d{4})$/.exec(e164);
  return m ? `(${m[1]}) ${m[2]}-${m[3]}` : e164;
}

/** Toronto calendar date (`YYYY-MM-DD`) of an instant. */
function torontoDate(at: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Toronto",
  }).format(at);
}

/**
 * Sleeps until an event: whole Toronto calendar days from `now` to the
 * stored instant, never below zero. `null` when the date isn't set.
 */
export function sleepsUntil(iso: string | null, now: Date): number | null {
  if (!iso) return null;
  const days =
    (Date.parse(torontoDate(new Date(iso))) - Date.parse(torontoDate(now))) /
    86_400_000;
  return Math.max(0, Math.round(days));
}
