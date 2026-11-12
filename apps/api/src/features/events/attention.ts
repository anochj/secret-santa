import type { callStatuses, topicStatuses } from "../../db/schema";

type TopicStatus = (typeof topicStatuses)[number];

/** How many of Santa's calls in a row, unanswered, count as "not answering". */
const UNANSWERED_CALLS = 3;
/** A call still unresolved this long after it started didn't connect. */
const CALL_OUTCOME_WAIT_MS = 60 * 60 * 1000;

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
  recentCalls: { at: string; status: (typeof callStatuses)[number] }[];
  /** When they last called or texted Santa, or spoke on a call. */
  lastHeardAt: string | null;
  now: Date;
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
  // A call still ringing or in progress hasn't got an outcome yet.
  const settled = new Date(input.now.getTime() - CALL_OUTCOME_WAIT_MS);
  const calls = input.recentCalls
    .filter(
      (c) =>
        !(c.status === "initiated" || c.status === "in_progress") ||
        c.at < settled.toISOString(),
    )
    .slice(0, UNANSWERED_CALLS);
  const oldest = calls.at(-1)?.at;
  if (
    calls.length === UNANSWERED_CALLS &&
    calls.every((c) => c.status !== "completed") &&
    oldest !== undefined &&
    (input.lastHeardAt === null || input.lastHeardAt < oldest)
  ) {
    reasons.push("Not answering");
  }
  return reasons;
}
