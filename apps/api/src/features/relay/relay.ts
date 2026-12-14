import type { RelayLine, urgencies } from "../../db/schema";

export type Urgency = (typeof urgencies)[number];

const RANK: Record<Urgency, number> = { low: 0, medium: 1, high: 2 };
const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * The words a relay must not contain, so senders can't give themselves away:
 * the full name and alias, and each part of them three letters or longer.
 */
export function nameTerms(names: (string | null)[]): string[] {
  const terms = new Set<string>();
  for (const name of names) {
    const trimmed = name?.trim().toLowerCase();
    if (!trimmed) continue;
    terms.add(trimmed);
    for (const part of trimmed.split(/\s+/)) {
      if (part.length >= 3) terms.add(part);
    }
  }
  return [...terms];
}

/** Whole-word, case-insensitive match, so "Al" doesn't match "always". */
export function containsName(text: string, terms: string[]): boolean {
  const lower = text.toLowerCase();
  return terms.some((term) => {
    const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp(`(^|[^\\p{L}])${escaped}($|[^\\p{L}])`, "u").test(lower);
  });
}

/**
 * Whether the text holds the last seven digits of their phone number, in
 * any format ("416 555 0123", "(416) 555-0123"). Phone numbers give the
 * sender away as surely as names (decision 0001).
 */
export function containsPhone(text: string, phone: string): boolean {
  const tail = phone.replace(/\D/g, "").slice(-7);
  return tail.length === 7 && text.replace(/\D/g, "").includes(tail);
}

/** The longest message a relay carries, so its text stays within one SMS. */
export const RELAY_MAX_CHARS = 1400;

/** Replaces each name term with "someone", for relays from calls, which can't be rewritten. */
export function redactNames(text: string, terms: string[]): string {
  let result = text;
  for (const term of [...terms].sort((a, b) => b.length - a.length)) {
    const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    result = result.replace(
      new RegExp(`(^|[^\\p{L}])${escaped}(?=$|[^\\p{L}])`, "giu"),
      "$1someone",
    );
  }
  return result;
}

/** The higher of what the sender asked for and how close the gift deadline is. */
export function relayUrgency(
  stated: Urgency,
  giftDeadline: string | null,
  now: Date,
): Urgency {
  let deadline: Urgency = "low";
  if (giftDeadline) {
    const left = new Date(giftDeadline).getTime() - now.getTime();
    if (left <= 3 * DAY_MS) deadline = "high";
    else if (left <= 7 * DAY_MS) deadline = "medium";
  }
  return RANK[deadline] > RANK[stated] ? deadline : stated;
}

/** How long a call-preferring receiver waits before Santa calls to read it out. */
export function callDelayMs(urgency: Urgency): number {
  return { high: 0, medium: 4 * 3_600_000, low: DAY_MS }[urgency];
}

/**
 * The SMS a receiver gets, from their side of the line. Never a name or
 * number (decision 0010).
 */
export function relaySmsText(line: RelayLine, body: string): string {
  return line === "my_santa"
    ? `Ho ho ho! A message from your Secret Santa: "${body}" Text me back and I'll pass your answer along.`
    : `Ho ho ho! A message from the person you're buying for: "${body}" Text me back to reply.`;
}

export const lineLabel: Record<RelayLine, string> = {
  my_santa: "your Secret Santa",
  my_giftee: "the person you're buying for",
};
