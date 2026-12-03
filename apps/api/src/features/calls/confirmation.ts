import type { RelayLine } from "../../db/schema";
import { lineLabel } from "../relay/relay";
import { formatTorontoLocal } from "../scheduler/toronto-time";
import type { ExtractionPlan } from "./extraction";

const CONTACT_LABEL = {
  call: "calls are fine",
  sms: "texts only",
  important_only: "texts, and calls only when it's important",
} as const;

/**
 * Pure: the text after a call listing what Santa wrote down, so the caller
 * can correct a mistake in extraction (PRD, P1). Null when nothing changed.
 * Only the caller's own changes, and relays they sent, never anyone's name.
 */
export function confirmationSms(input: {
  plan: ExtractionPlan;
  /** Descriptions of the items the plan removed. */
  removed: string[];
  /** Relays that actually went out. */
  relays: { to: RelayLine; message: string }[];
}): string | null {
  const { plan } = input;
  const lines: string[] = [];
  if (plan.add.length > 0) {
    lines.push(
      `Added to your wishlist: ${plan.add.map((i) => i.description).join("; ")}`,
    );
  }
  if (input.removed.length > 0) {
    lines.push(`Removed: ${input.removed.join("; ")}`);
  }
  if (plan.preferences.surpriseMeAt) {
    lines.push("You'd rather be surprised than make a list");
  }
  const contact = plan.preferences.contactPreference;
  if (contact) lines.push(`How to reach you: ${CONTACT_LABEL[contact]}`);
  const { quietHoursStart: start, quietHoursEnd: end } = plan.preferences;
  if (start && end) {
    lines.push(
      start === end
        ? "Quiet hours: none"
        : `Quiet hours: ${clock(start)} to ${clock(end)}`,
    );
  }
  if (plan.callbackAt) {
    lines.push(`I'll call you back ${callbackDay(plan.callbackAt)}`);
  }
  for (const relay of input.relays) {
    lines.push(`Passed on to ${lineLabel[relay.to]}: "${relay.message}"`);
  }
  if (lines.length === 0) return null;
  return [
    "Ho ho ho! Here's what I noted from our call:",
    ...lines.map((line) => `- ${line}`),
    "Text me if I got anything wrong.",
  ].join("\n");
}

/** `21:00` → `9pm`, `08:30` → `8:30am`. */
function clock(hhmm: string): string {
  const [h = 0, m = 0] = hhmm.split(":").map(Number);
  const hour = h % 12 === 0 ? 12 : h % 12;
  const suffix = h < 12 ? "am" : "pm";
  return m === 0
    ? `${hour}${suffix}`
    : `${hour}:${String(m).padStart(2, "0")}${suffix}`;
}

/** `Wednesday, December 2 at 7pm`, in Toronto time. */
function callbackDay(at: Date): string {
  const day = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Toronto",
    weekday: "long",
    month: "long",
    day: "numeric",
  }).format(at);
  return `${day} at ${clock(formatTorontoLocal(at).slice(11))}`;
}
