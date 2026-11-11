import { and, desc, eq, isNotNull } from "drizzle-orm";
import type { Queryable } from "../../db/client";
import { calls, messages } from "../../db/schema";
import type { MemoryEntry } from "./memory";

/**
 * The participant's last `limit` entries, oldest first. An SMS is one entry;
 * a whole call is one entry, its summary (decision 0022). Calls not yet
 * summarised are left out.
 */
export function listRecentEntries(
  db: Queryable,
  participantId: number,
  limit = 20,
): MemoryEntry[] {
  const sms = db
    .select({
      at: messages.createdAt,
      sender: messages.sender,
      body: messages.body,
      relayLine: messages.relayLine,
    })
    .from(messages)
    .where(
      and(
        eq(messages.participantId, participantId),
        eq(messages.channel, "sms"),
      ),
    )
    .orderBy(desc(messages.id))
    .limit(limit)
    .all()
    .map((row): MemoryEntry => ({ kind: "sms", ...row }));

  const callSummaries = db
    .select({ at: calls.createdAt, summary: calls.summary })
    .from(calls)
    .where(
      and(eq(calls.participantId, participantId), isNotNull(calls.summary)),
    )
    .orderBy(desc(calls.id))
    .limit(limit)
    .all()
    .map(
      (row): MemoryEntry => ({
        kind: "call",
        at: row.at,
        summary: row.summary ?? "",
      }),
    );

  return [...sms, ...callSummaries]
    .sort((a, b) => a.at.localeCompare(b.at))
    .slice(-limit);
}
