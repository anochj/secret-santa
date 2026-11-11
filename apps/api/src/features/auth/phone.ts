/**
 * Turns what someone types into E.164. Everyone is in North America, so ten
 * digits get +1. Anything else that isn't already `+` and digits is rejected.
 */
export function normalizePhone(input: string): string | undefined {
  const trimmed = input.trim();
  const digits = trimmed.replace(/[\s().-]/g, "");
  if (/^\+[1-9]\d{6,14}$/.test(digits)) return digits;
  if (/^\d{10}$/.test(digits)) return `+1${digits}`;
  if (/^1\d{10}$/.test(digits)) return `+${digits}`;
  return undefined;
}
