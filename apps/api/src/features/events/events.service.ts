import type { Db } from "../../db/client";
import { findEventStatus, setEventStatus } from "../pairing/pairing.queries";
import {
  insertTopic,
  listEventParticipantIds,
} from "../scheduler/scheduler.queries";

export type StartResult =
  | { ok: true; queued: number }
  | { ok: false; error: "event_not_found" | "not_paired" };

/**
 * Start (decision 0012): only from `paired`. Unlocks recipients by making the
 * event `active`, and queues a welcome for everyone, due now. The scheduler
 * holds each one until that person's quiet hours end.
 */
export function startEvent(db: Db, eventId: number, now: Date): StartResult {
  return db.transaction((tx): StartResult => {
    const status = findEventStatus(tx, eventId);
    if (!status) return { ok: false, error: "event_not_found" };
    if (status !== "paired") return { ok: false, error: "not_paired" };

    setEventStatus(tx, eventId, "active");
    const participantIds = listEventParticipantIds(tx, eventId);
    for (const participantId of participantIds) {
      insertTopic(tx, {
        participantId,
        kind: "welcome",
        dedupeKey: `welcome:participant:${participantId}`,
        dueAt: now,
      });
    }
    return { ok: true, queued: participantIds.length };
  });
}
