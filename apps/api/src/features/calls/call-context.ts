import type { ParticipantProfile } from "../participants/participants.queries";

const TORONTO = "America/Toronto";
const NOT_DECIDED = "not decided yet";

/**
 * Every variable the Santa agent's prompt uses. ElevenLabs requires the full
 * set on every call, so known and unknown callers get the same keys.
 */
export const callVariableNames = [
  "known",
  "call_direction",
  "call_reasons",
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

/** ElevenLabs takes at most 50 per call. */
const MAX_KEYWORDS = 50;

/**
 * Words the speech-to-text should expect: the caller's and their recipient's
 * names, so transcripts spell them the way the app does (decision 0027).
 */
export function callKeywords(variables: CallVariables): string[] {
  const words = `${variables.name} ${variables.recipient_name}`
    .split(/\s+/)
    .filter((word) => word !== "");
  return [...new Set(words)].slice(0, MAX_KEYWORDS);
}

/** Spoken by the agent as-is, so an unknown caller hears nothing the LLM made up. */
export const UNKNOWN_CALLER_LINE =
  "Ho ho ho! This is Santa. I don't have you on my list. Ask your organizer to add you, and I'll talk to you soon!";

export function unknownCallerVariables(): CallVariables {
  const empty = Object.fromEntries(
    callVariableNames.map((name) => [name, ""]),
  ) as CallVariables;
  return { ...empty, known: "no", first_message: UNKNOWN_CALLER_LINE };
}

/** Who placed the call, and for Santa's own calls, whether they asked for it. */
export type CallSituation =
  | { direction: "inbound" }
  | {
      direction: "outbound";
      callbackRequested: boolean;
      /** Their wishlist is empty and a nudge is pending (decision 0026). */
      wishlistNudge?: boolean;
      /** Their recipient added items they haven't heard about (decision 0026). */
      recipientNews?: boolean;
      /** A heads-up about the gift deadline is waiting (decision 0026). */
      deadlineHeadsUp?: boolean;
      /** The day before the event: the last call (decision 0026). */
      goodbye?: boolean;
    };

export type CallContextInput = {
  profile: ParticipantProfile;
  call: CallSituation;
  /** 0 to 1, picks among the opening lines so they don't repeat every call. */
  variety: number;
  myWishlist: string[];
  /** Only when the event is active and the caller has a recipient. */
  recipient: {
    name: string;
    /** `isNew`: added since they were last told about the list. */
    wishlist: { text: string; isNew: boolean }[];
    /** They said they'd rather be surprised than make a list. */
    surpriseMe: boolean;
    /** Taken off since they last heard the list, when they'd heard of it. */
    removed?: string[];
  } | null;
  /** Anonymous messages waiting to be read out, by line from the caller's side. */
  relayNews: { line: "my_santa" | "my_giftee"; body: string }[];
  memory: string;
};

/** Pure: shapes a known caller's own data into the agent's variables. */
export function buildCallVariables(input: CallContextInput): CallVariables {
  const { profile, recipient, call } = input;
  const { event } = profile;
  const needsWelcome = recipient !== null && !profile.onboardedAt;
  return {
    known: "yes",
    call_direction: call.direction,
    call_reasons:
      call.direction === "outbound"
        ? callReasons({
            needsWelcome,
            callbackRequested: call.callbackRequested,
            wishlistNudge: call.wishlistNudge ?? false,
            recipientNews: call.recipientNews ?? false,
            deadlineHeadsUp: call.deadlineHeadsUp ?? false,
            goodbye: call.goodbye ?? false,
            hasRelays: input.relayNews.length > 0,
          })
        : "",
    first_message: openingLine({
      name: profile.name,
      eventName: event.name,
      language: profile.language,
      direction: call.direction,
      needsWelcome,
      variety: input.variety,
    }),
    name: profile.name,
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
    recipient_name: recipient?.name ?? "",
    recipient_wishlist: recipient
      ? formatList(
          recipient.wishlist.map((i) => (i.isNew ? `${i.text} (new)` : i.text)),
          recipient.surpriseMe,
        ) +
        (recipient.removed?.length
          ? `\nTaken off their list since you last heard: ${recipient.removed.join("; ")}`
          : "")
      : "",
    my_wishlist: formatList(input.myWishlist, profile.surpriseMeAt !== null),
    contact_method: profile.contactPreference ?? "not set",
    quiet_hours: `${profile.quietHoursStart} to ${profile.quietHoursEnd}`,
    needs_welcome: needsWelcome ? "yes" : "no",
    relay_news:
      input.relayNews.length === 0
        ? "none"
        : input.relayNews
            .map(
              (r) =>
                `From ${r.line === "my_santa" ? "your Secret Santa" : "the person you're buying for"}: ${r.body}`,
            )
            .join("\n"),
    memory: input.memory,
  };
}

function callReasons(input: {
  needsWelcome: boolean;
  callbackRequested: boolean;
  wishlistNudge: boolean;
  recipientNews: boolean;
  deadlineHeadsUp: boolean;
  goodbye: boolean;
  hasRelays: boolean;
}): string {
  const reasons = [
    input.needsWelcome &&
      "- To welcome them and tell them who they're buying for.",
    input.callbackRequested &&
      "- They asked Santa to call back around now. What you remember may say why.",
    input.hasRelays && "- You have a message to pass on.",
    input.wishlistNudge &&
      "- Their wishlist is still empty. Ask for an idea or two for their Secret Santa, or whether they'd rather be surprised. Ask once, gently.",
    input.recipientNews &&
      "- The person they're buying for changed their wishlist. Tell them what's new: the items marked (new), and anything taken off their list.",
    input.deadlineHeadsUp &&
      "- A heads-up about the gift deadline (below). Mention it once, lightly; no pressure.",
    input.goodbye &&
      '- The event is tomorrow, and this is your last call. Go over the event details and anything they still need, then say goodbye in your own words, along the lines of: "I\'ll still be here before the event, but I had fun being your Santa this year!"',
  ].filter((reason) => reason !== false);
  return reasons.length > 0 ? reasons.join("\n") : "- To check in.";
}

/**
 * Spoken by the agent before the LLM says anything, so code picks it per
 * situation. Santa's own calls start calmly, since a call screener may hear
 * them first (decision 0023).
 */
function openingLine(input: {
  name: string;
  eventName: string;
  language: "en" | "ta";
  direction: CallSituation["direction"];
  needsWelcome: boolean;
  variety: number;
}): string {
  const { name, eventName } = input;
  // Tamil lines to be written by Anoch for Eelam phrasing (decision 0013).
  if (input.language === "ta") return `வணக்கம் ${name}, நான் தான் சாண்டா!`;
  if (input.direction === "outbound") {
    return input.needsWelcome
      ? `Hi, it's Santa, calling for ${name} about the ${eventName} Secret Santa. Is that you?`
      : `Hi ${name}, it's Santa. Got a minute?`;
  }
  if (input.needsWelcome) {
    return `Ho ho ho, hey ${name}! Perfect timing, I've been wanting to talk to you about the ${eventName} Secret Santa.`;
  }
  // They dialled Santa, so no "it's Santa": just a festive hello.
  const lines = [
    `Ho ho ho, hey ${name}!`,
    `Ho ho, hi ${name}!`,
    `Ho ho ho! ${name}, good to hear from you!`,
    `Well, ho ho, if it isn't ${name}!`,
    `Ho ho ho, ${name}! What's on your mind?`,
  ];
  const index = Math.min(
    Math.floor(input.variety * lines.length),
    lines.length - 1,
  );
  return lines[index] as string;
}

function formatList(items: string[], surpriseMe = false): string {
  if (items.length === 0) {
    return surpriseMe ? "empty: they'd rather be surprised" : "empty";
  }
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
