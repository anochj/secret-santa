import { and, count, eq, gte } from "drizzle-orm";
import type { Queryable } from "../../db/client";
import { messages, type RelayLine } from "../../db/schema";

/** Inserts one SMS row. A retried webhook's SID is a no-op; returns false then. */
export function insertSms(
  db: Queryable,
  input: {
    participantId: number;
    sender: "participant" | "santa";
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
