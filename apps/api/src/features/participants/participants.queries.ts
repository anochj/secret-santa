import { and, desc, eq, ne, sql } from "drizzle-orm";
import type { Queryable } from "../../db/client";
import {
  type contactPreferences,
  events,
  participants,
  people,
} from "../../db/schema";

/**
 * The participant behind a phone number: the person's row in their one
 * non-archived event (decision 0018). Undefined means "unknown caller".
 * If the one-event rule were ever broken, the newest event wins.
 */
export function findCurrentParticipantIdByPhone(
  db: Queryable,
  phone: string,
): number | undefined {
  return db
    .select({ id: participants.id })
    .from(participants)
    .innerJoin(people, eq(people.id, participants.personId))
    .innerJoin(events, eq(events.id, participants.eventId))
    .where(and(eq(people.phone, phone), ne(events.status, "archived")))
    .orderBy(desc(events.id))
    .get()?.id;
}

/** Everything about one participant that their own context may include. */
export function findParticipantProfile(db: Queryable, participantId: number) {
  return db
    .select({
      // The real name; the voice dictionary fixes how it sounds (decision 0027).
      name: people.name,
      language: people.language,
      contactPreference: participants.contactPreference,
      quietHoursStart: participants.quietHoursStart,
      quietHoursEnd: participants.quietHoursEnd,
      summary: participants.summary,
      onboardedAt: participants.onboardedAt,
      surpriseMeAt: participants.surpriseMeAt,
      recipientSeenItemId: participants.recipientSeenItemId,
      recipientHeardAt: participants.recipientHeardAt,
      event: {
        name: events.name,
        status: events.status,
        eventDate: events.eventDate,
        giftDeadline: events.giftDeadline,
        location: events.location,
        budgetCents: events.budgetCents,
        theme: events.theme,
        notes: events.notes,
      },
    })
    .from(participants)
    .innerJoin(people, eq(people.id, participants.personId))
    .innerJoin(events, eq(events.id, participants.eventId))
    .where(eq(participants.id, participantId))
    .get();
}

export type ParticipantProfile = NonNullable<
  ReturnType<typeof findParticipantProfile>
>;

/** Whether they'd rather be surprised, for their own giver (decision 0026). */
export function wantsSurprise(db: Queryable, participantId: number): boolean {
  return (
    db
      .select({ at: participants.surpriseMeAt })
      .from(participants)
      .where(eq(participants.id, participantId))
      .get()?.at != null
  );
}

/** Only the name, for a giver hearing about their own recipient. */
export function findName(
  db: Queryable,
  participantId: number,
): string | undefined {
  return db
    .select({ name: people.name })
    .from(participants)
    .innerJoin(people, eq(people.id, participants.personId))
    .where(eq(participants.id, participantId))
    .get()?.name;
}

export function updatePreferences(
  db: Queryable,
  participantId: number,
  changes: {
    /** Null means "not set": the welcome call will ask. */
    contactPreference?: (typeof contactPreferences)[number] | null;
    quietHoursStart?: string;
    quietHoursEnd?: string;
    summary?: string;
    onboardedAt?: string;
    surpriseMeAt?: string;
  },
): void {
  if (Object.keys(changes).length === 0) return;
  db.update(participants)
    .set(changes)
    .where(eq(participants.id, participantId))
    .run();
}

/**
 * Records that they've heard their recipient's list up to `itemId`, as it
 * stood at `heardAt`. Never moves back, so a late post-call webhook can't
 * undo a newer text.
 */
export function markRecipientSeen(
  db: Queryable,
  participantId: number,
  itemId: number,
  heardAt: Date,
): void {
  db.update(participants)
    .set({
      recipientSeenItemId: sql`max(coalesce(${participants.recipientSeenItemId}, 0), ${itemId})`,
      recipientHeardAt: sql`max(coalesce(${participants.recipientHeardAt}, ''), ${heardAt.toISOString()})`,
    })
    .where(eq(participants.id, participantId))
    .run();
}
