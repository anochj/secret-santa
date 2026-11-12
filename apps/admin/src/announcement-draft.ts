/** The event details as the Details form holds them: strings, "" for blank. */
export type DetailsForm = {
  name: string;
  eventDate: string;
  giftDeadline: string;
  location: string;
  budget: string;
  theme: string;
  notes: string;
};

const NOT_DECIDED = "not decided yet";

/** `YYYY-MM-DD` as people say it: "Saturday, December 19". */
function spokenDay(day: string): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "UTC",
    weekday: "long",
    month: "long",
    day: "numeric",
  }).format(new Date(`${day}T12:00:00Z`));
}

/**
 * A ready-to-edit announcement of what changed, for after saving details on
 * a started event (decision 0026). Null when nothing participants see
 * changed; notes are for Santa only.
 */
export function announcementDraft(
  before: DetailsForm,
  after: DetailsForm,
): string | null {
  const changed = (key: keyof DetailsForm) =>
    before[key].trim() !== after[key].trim();
  const value = (text: string) => text.trim() || NOT_DECIDED;
  const day = (text: string) => (text ? spokenDay(text) : NOT_DECIDED);
  const budget = after.budget.trim();
  const lines = [
    changed("name") && `The event is now called ${after.name.trim()}.`,
    changed("eventDate") && `Date: ${day(after.eventDate)}.`,
    changed("giftDeadline") && `Gift deadline: ${day(after.giftDeadline)}.`,
    changed("location") && `Location: ${value(after.location)}.`,
    changed("budget") && `Budget: ${budget ? `$${budget}` : NOT_DECIDED}.`,
    changed("theme") && `Theme: ${value(after.theme)}.`,
  ].filter((line): line is string => typeof line === "string");
  return lines.length > 0 ? `Event update! ${lines.join(" ")}` : null;
}
