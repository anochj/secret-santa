/** Most lines one paste may add, so a mistake can't flood an event. */
export const PARTICIPANT_LIST_MAX = 100;

export type PastedPerson = { line: number; name: string; phone: string };

/**
 * Pure: reads a pasted list, one `Name, phone` per line. A tab works as the
 * separator too, for rows copied from a spreadsheet. The phone is after the
 * last separator, so a name may hold a comma. Blank lines are skipped; line
 * numbers count them, so they match what the organizer sees.
 */
export function parseParticipantList(
  text: string,
): { ok: true; people: PastedPerson[] } | { ok: false; message: string } {
  const people: PastedPerson[] = [];
  const lines = text.split(/\r?\n/);
  for (const [index, raw] of lines.entries()) {
    if (!raw.trim()) continue;
    const at = Math.max(raw.lastIndexOf(","), raw.lastIndexOf("\t"));
    const name = raw.slice(0, Math.max(at, 0)).trim();
    const phone = raw.slice(at + 1).trim();
    if (at < 0 || !name || !phone) {
      return {
        ok: false,
        message: `Line ${index + 1}: write it as Name, phone.`,
      };
    }
    people.push({ line: index + 1, name, phone });
  }
  if (people.length === 0) {
    return { ok: false, message: "Paste at least one Name, phone line." };
  }
  if (people.length > PARTICIPANT_LIST_MAX) {
    return {
      ok: false,
      message: `Paste at most ${PARTICIPANT_LIST_MAX} people at a time.`,
    };
  }
  return { ok: true, people };
}
