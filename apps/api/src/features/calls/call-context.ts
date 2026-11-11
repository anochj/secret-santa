import type { ParticipantProfile } from "../participants/participants.queries";

const TORONTO = "America/Toronto";
const NOT_DECIDED = "not decided yet";

/**
 * Every variable the Santa agent's prompt uses. ElevenLabs requires the full
 * set on every call, so known and unknown callers get the same keys.
 */
export const callVariableNames = [
  "known",
  "first_message",
  "name",
  "language",
  "event_name",
  "event_date",
  "gift_deadline",
  "location",
  "budget",
  "theme",
  "event_notes",
  "pairing_status",
  "recipient_name",
  "recipient_wishlist",
  "my_wishlist",
  "contact_method",
  "quiet_hours",
  "needs_welcome",
  "relay_news",
  "memory",
] as const;

export type CallVariables = Record<(typeof callVariableNames)[number], string>;

/** Spoken by the agent as-is, so an unknown caller hears nothing the LLM made up. */
export const UNKNOWN_CALLER_LINE =
  "Ho ho ho! This is Santa. I don't have you on my list. Ask your organizer to add you, and I'll talk to you soon!";

export function unknownCallerVariables(): CallVariables {
  const empty = Object.fromEntries(
    callVariableNames.map((name) => [name, ""]),
  ) as CallVariables;
  return { ...empty, known: "no", first_message: UNKNOWN_CALLER_LINE };
}

export type CallContextInput = {
  profile: ParticipantProfile;
  myWishlist: string[];
  /** Only when the event is active and the caller has a recipient. */
  recipient: { spokenName: string; wishlist: string[] } | null;
  /** Anonymous messages waiting to be read out, by line from the caller's side. */
  relayNews: { line: "my_santa" | "my_giftee"; body: string }[];
  memory: string;
};

/** Pure: shapes a known caller's own data into the agent's variables. */
export function buildCallVariables(input: CallContextInput): CallVariables {
  const { profile, recipient } = input;
  const { event } = profile;
  return {
    known: "yes",
    first_message: greeting(profile.spokenName, profile.language),
    name: profile.spokenName,
    language: profile.language === "ta" ? "Tamil" : "English",
    event_name: event.name,
    event_date: event.eventDate ? formatDay(event.eventDate) : NOT_DECIDED,
    gift_deadline: event.giftDeadline
      ? formatDay(event.giftDeadline)
      : NOT_DECIDED,
    location: event.location ?? NOT_DECIDED,
    budget:
      event.budgetCents === null ? NOT_DECIDED : formatMoney(event.budgetCents),
    theme: event.theme ?? "none",
    event_notes: event.notes ?? "none",
    pairing_status: recipient ? "revealed" : "not_started",
    recipient_name: recipient?.spokenName ?? "",
    recipient_wishlist: recipient ? formatList(recipient.wishlist) : "",
    my_wishlist: formatList(input.myWishlist),
    contact_method: profile.contactPreference ?? "not set",
    quiet_hours: `${profile.quietHoursStart} to ${profile.quietHoursEnd}`,
    needs_welcome: recipient && !profile.onboardedAt ? "yes" : "no",
    relay_news:
      input.relayNews.length === 0
        ? "none"
        : input.relayNews
            .map(
              (r) =>
                `From ${r.line === "my_santa" ? "your Secret Santa" : "your giftee"}: ${r.body}`,
            )
            .join("\n"),
    memory: input.memory,
  };
}

function greeting(name: string, language: "en" | "ta"): string {
  // Tamil line to be checked by Anoch for Eelam phrasing (decision 0013).
  return language === "ta"
    ? `ஹோ ஹோ ஹோ! வணக்கம் ${name}, நான் தான் சாண்டா!`
    : `Ho ho ho! Hi ${name}, it's Santa!`;
}

function formatList(items: string[]): string {
  if (items.length === 0) return "empty";
  return items.map((item, i) => `${i + 1}. ${item}`).join("\n");
}

function formatDay(iso: string): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: TORONTO,
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  }).format(new Date(iso));
}

function formatMoney(cents: number): string {
  const dollars = cents / 100;
  return `$${cents % 100 === 0 ? dollars.toFixed(0) : dollars.toFixed(2)}`;
}
