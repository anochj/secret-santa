import type { topicStatuses } from "../../db/schema";

type TopicStatus = (typeof topicStatuses)[number];

/** How many of Santa's calls in a row, unanswered, count as "not answering". */
const UNANSWERED_CALLS = 3;

/**
 * Pure: why an organizer should reach out to someone themselves (decision
 * 0026). Generic on purpose: nothing about relays, recipients or pairings.
 */
export function attentionReasons(input: {
  onboarded: boolean;
  welcomeStatus: TopicStatus | null;
  nudgeStatus: TopicStatus | null;
  wishlistCount: number;
  surpriseMe: boolean;
  /** Santa's latest calls to them, newest first. */
  recentCalls: { at: string; answered: boolean }[];
  /** When they last called or texted Santa, or spoke on a call. */
  lastHeardAt: string | null;
}): string[] {
  const reasons: string[] = [];
  if (!input.onboarded && input.welcomeStatus === "exhausted") {
    reasons.push("Couldn't reach them for the welcome");
  }
  if (
    input.nudgeStatus === "exhausted" &&
    input.wishlistCount === 0 &&
    !input.surpriseMe
  ) {
    reasons.push("Wishlist still empty");
  }
  const calls = input.recentCalls.slice(0, UNANSWERED_CALLS);
  const oldest = calls.at(-1)?.at;
  if (
    calls.length === UNANSWERED_CALLS &&
    calls.every((c) => !c.answered) &&
    oldest !== undefined &&
    (input.lastHeardAt === null || input.lastHeardAt < oldest)
  ) {
    reasons.push("Not answering");
  }
  return reasons;
}
