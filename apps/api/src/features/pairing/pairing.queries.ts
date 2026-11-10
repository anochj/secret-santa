import { and, eq } from "drizzle-orm";
import type { Queryable } from "../../db/client";
import {
  type EventStatus,
  events,
  exclusions,
  pairings,
  participants,
} from "../../db/schema";
import type { Exclusion, Pair } from "./pairing";

export function findEventStatus(
  db: Queryable,
  eventId: number,
): EventStatus | undefined {
  return db
    .select({ status: events.status })
    .from(events)
    .where(eq(events.id, eventId))
    .get()?.status;
}

export function setEventStatus(
  db: Queryable,
  eventId: number,
  status: EventStatus,
): void {
  db.update(events).set({ status }).where(eq(events.id, eventId)).run();
}

export function listParticipantIds(db: Queryable, eventId: number): number[] {
  return db
    .select({ id: participants.id })
    .from(participants)
    .where(eq(participants.eventId, eventId))
    .all()
    .map((row) => row.id);
}

export function listExclusions(db: Queryable, eventId: number): Exclusion[] {
  return db
    .select({ aId: exclusions.aId, bId: exclusions.bId })
    .from(exclusions)
    .where(eq(exclusions.eventId, eventId))
    .all()
    .map((row) => [row.aId, row.bId] as const);
}

export function deletePairings(db: Queryable, eventId: number): void {
  db.delete(pairings).where(eq(pairings.eventId, eventId)).run();
}

export function insertPairings(
  db: Queryable,
  eventId: number,
  pairs: Pair[],
): void {
  if (pairs.length === 0) return;
  db.insert(pairings)
    .values(pairs.map((p) => ({ eventId, ...p })))
    .run();
}

/**
 * The only pairing lookup for participant-facing code (decision 0001): who
 * *I* give to, keyed by the giver. Undefined until the event is started, so
 * nothing can reveal a pairing early (decision 0012). There is deliberately
 * no lookup by receiver.
 */
export function findRecipientId(
  db: Queryable,
  giverParticipantId: number,
): number | undefined {
  return db
    .select({ receiverId: pairings.receiverId })
    .from(pairings)
    .innerJoin(events, eq(events.id, pairings.eventId))
    .where(
      and(
        eq(pairings.giverId, giverParticipantId),
        eq(events.status, "active"),
      ),
    )
    .get()?.receiverId;
}
