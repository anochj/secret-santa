/**
 * Shows a stored E.164 number the way people write it locally: North American
 * numbers as "(416) 555-0142", anything else unchanged.
 */
export function formatPhone(e164: string): string {
  const m = /^\+1(\d{3})(\d{3})(\d{4})$/.exec(e164);
  return m ? `(${m[1]}) ${m[2]}-${m[3]}` : e164;
}
