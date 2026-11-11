import { and, asc, eq, inArray, like, ne } from "drizzle-orm";
import type { Queryable } from "../../db/client";
import {
  events,
  participants,
  people,
  scheduledContacts,
} from "../../db/schema";

/**
 * Fake participants in events that aren't archived, with what Santa still
 * has to bring up with them. Only 555-01xx numbers (decision 0025).
 */
export function listSimParticipants(db: Queryable) {
  const rows = db
    .select({
      participantId: participants.id,
      name: people.name,
      phone: people.phone,
      eventName: events.name,
      eventStatus: events.status,
    })
    .from(participants)
    .innerJoin(people, eq(people.id, participants.personId))
    .innerJoin(events, eq(events.id, participants.eventId))
    .where(
      and(like(people.phone, "+1___55501__"), ne(events.status, "archived")),
    )
    .orderBy(asc(events.id), asc(people.name))
    .all();
  if (rows.length === 0) return [];

  const topics = db
    .select({
      participantId: scheduledContacts.participantId,
      kind: scheduledContacts.kind,
      dueAt: scheduledContacts.dueAt,
    })
    .from(scheduledContacts)
    .where(
      and(
        eq(scheduledContacts.status, "pending"),
        inArray(
          scheduledContacts.participantId,
          rows.map((r) => r.participantId),
        ),
      ),
    )
    .orderBy(asc(scheduledContacts.dueAt))
    .all();

  return rows.map(({ participantId, ...row }) => ({
    ...row,
    pending: topics
      .filter((t) => t.participantId === participantId)
      .map(({ kind, dueAt }) => ({ kind, dueAt })),
  }));
}

/** Makes every pending topic due now. Returns how many there were. */
export function makeTopicsDue(
  db: Queryable,
  participantId: number,
  now: Date,
): number {
  return db
    .update(scheduledContacts)
    .set({ dueAt: now.toISOString() })
    .where(
      and(
        eq(scheduledContacts.participantId, participantId),
        eq(scheduledContacts.status, "pending"),
      ),
    )
    .returning({ id: scheduledContacts.id })
    .all().length;
}
