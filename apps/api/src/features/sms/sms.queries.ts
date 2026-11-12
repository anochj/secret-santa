import { and, count, eq, gte, sql } from "drizzle-orm";
import type { Queryable } from "../../db/client";
import { messages, type RelayLine } from "../../db/schema";

/** Inserts one SMS row. A retried webhook's SID is a no-op; returns false then. */
export function insertSms(
  db: Queryable,
  input: {
    participantId: number;
    sender: "participant" | "santa" | "organizer";
    body: string;
    smsSid: string | null;
    relayLine?: RelayLine;
    /** Stamped by the caller, so daily limits use the same clock. */
    now: Date;
  },
): boolean {
  const { now, ...values } = input;
  const row = db
    .insert(messages)
    .values({ ...values, channel: "sms", createdAt: now.toISOString() })
    .onConflictDoNothing()
    .returning({ id: messages.id })
    .get();
  return row !== undefined;
}

/** Texts received from participants since `since`, for one or for everyone. */
export function countIncomingSms(
  db: Queryable,
  since: Date,
  participantId?: number,
): number {
  return (
    db
      .select({ n: count() })
      .from(messages)
      .where(
        and(
          eq(messages.channel, "sms"),
          eq(messages.sender, "participant"),
          gte(messages.createdAt, since.toISOString()),
          participantId === undefined
            ? undefined
            : eq(messages.participantId, participantId),
        ),
      )
      .get()?.n ?? 0
  );
}

/**
 * Texts received from everyone since `since`, counting each person only up
 * to `perPerson`, so one sender past their own cap can't use up the budget
 * every other group shares.
 */
export function countIncomingSmsCapped(
  db: Queryable,
  since: Date,
  perPerson: number,
): number {
  const perSender = db
    .select({ n: count().as("n") })
    .from(messages)
    .where(
      and(
        eq(messages.channel, "sms"),
        eq(messages.sender, "participant"),
        gte(messages.createdAt, since.toISOString()),
      ),
    )
    .groupBy(messages.participantId)
    .as("per_sender");
  return (
    db
      .select({
        total: sql<number>`coalesce(sum(min(${perSender.n}, ${perPerson})), 0)`,
      })
      .from(perSender)
      .get()?.total ?? 0
  );
}
