import { and, count, eq } from "drizzle-orm";
import type { Queryable } from "../../db/client";
import { type callStatuses, calls, messages } from "../../db/schema";

/** Records a call once; a retried call-start webhook is a no-op. */
export function insertInboundCall(
  db: Queryable,
  input: {
    participantId: number;
    conversationId: string;
    callSid: string | null;
    /** The newest recipient item in the call's context. */
    recipientSeenItemId: number | undefined;
    now: Date;
  },
): void {
  db.insert(calls)
    .values({
      participantId: input.participantId,
      direction: "inbound",
      recipientSeenItemId: input.recipientSeenItemId ?? null,
      elevenlabsConversationId: input.conversationId,
      twilioCallSid: input.callSid,
      status: "in_progress",
      startedAt: input.now.toISOString(),
    })
    .onConflictDoNothing()
    .run();
}

/**
 * Identity for post-call processing comes only from here: the conversation
 * ID matched against `calls`, never from the transcript (decision 0001).
 */
export function findCallByConversationId(
  db: Queryable,
  conversationId: string,
) {
  return db
    .select({
      id: calls.id,
      participantId: calls.participantId,
      summary: calls.summary,
      startedAt: calls.startedAt,
      endedAt: calls.endedAt,
      recipientSeenItemId: calls.recipientSeenItemId,
    })
    .from(calls)
    .where(eq(calls.elevenlabsConversationId, conversationId))
    .get();
}

export function countCallMessages(db: Queryable, callId: number): number {
  return (
    db
      .select({ n: count() })
      .from(messages)
      .where(and(eq(messages.callId, callId), eq(messages.channel, "call")))
      .get()?.n ?? 0
  );
}

export function insertTranscript(
  db: Queryable,
  input: {
    callId: number;
    participantId: number;
    turns: { sender: "participant" | "santa"; body: string }[];
  },
): void {
  if (input.turns.length === 0) return;
  db.insert(messages)
    .values(
      input.turns.map((turn) => ({
        participantId: input.participantId,
        channel: "call" as const,
        callId: input.callId,
        ...turn,
      })),
    )
    .run();
}

export function updateCall(
  db: Queryable,
  callId: number,
  changes: {
    status?: (typeof callStatuses)[number];
    endedAt?: string;
    summary?: string;
  },
): void {
  db.update(calls).set(changes).where(eq(calls.id, callId)).run();
}
