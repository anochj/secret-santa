import { and, count, desc, eq, gte, isNull, ne } from "drizzle-orm";
import type { Queryable } from "../../db/client";
import {
  eventOrganizers,
  events,
  loginCodes,
  participants,
  people,
  sessions,
} from "../../db/schema";

export function findPersonByPhone(db: Queryable, phone: string) {
  return db
    .select({ id: people.id, isAdmin: people.isAdmin })
    .from(people)
    .where(eq(people.phone, phone))
    .get();
}

export type Roles = {
  superadmin: boolean;
  organizerEventIds: number[];
  /** Their participant row in a non-archived event, if any. */
  participantId: number | null;
};

export function findRoles(db: Queryable, personId: number): Roles {
  const person = db
    .select({ isAdmin: people.isAdmin })
    .from(people)
    .where(eq(people.id, personId))
    .get();
  const organizerEventIds = db
    .select({ eventId: eventOrganizers.eventId })
    .from(eventOrganizers)
    .where(eq(eventOrganizers.personId, personId))
    .all()
    .map((r) => r.eventId);
  const participant = db
    .select({ id: participants.id })
    .from(participants)
    .innerJoin(events, eq(events.id, participants.eventId))
    .where(
      and(eq(participants.personId, personId), ne(events.status, "archived")),
    )
    .orderBy(desc(events.id))
    .get();
  return {
    superadmin: person?.isAdmin ?? false,
    organizerEventIds,
    participantId: participant?.id ?? null,
  };
}

export function hasAnyRole(roles: Roles): boolean {
  return (
    roles.superadmin ||
    roles.organizerEventIds.length > 0 ||
    roles.participantId !== null
  );
}

export function countCodesSince(
  db: Queryable,
  phone: string,
  since: Date,
): number {
  return (
    db
      .select({ n: count() })
      .from(loginCodes)
      .where(
        and(
          eq(loginCodes.phone, phone),
          gte(loginCodes.createdAt, since.toISOString()),
        ),
      )
      .get()?.n ?? 0
  );
}

export function insertLoginCode(
  db: Queryable,
  input: { phone: string; codeHash: string; expiresAt: Date; now: Date },
): void {
  db.insert(loginCodes)
    .values({
      phone: input.phone,
      codeHash: input.codeHash,
      expiresAt: input.expiresAt.toISOString(),
      createdAt: input.now.toISOString(),
    })
    .run();
}

/** The newest unused code for a phone; older ones stop working once a new one is sent. */
export function findLatestCode(db: Queryable, phone: string) {
  return db
    .select()
    .from(loginCodes)
    .where(and(eq(loginCodes.phone, phone), isNull(loginCodes.usedAt)))
    .orderBy(desc(loginCodes.id))
    .get();
}

export function updateLoginCode(
  db: Queryable,
  id: number,
  changes: { attempts?: number; usedAt?: string },
): void {
  db.update(loginCodes).set(changes).where(eq(loginCodes.id, id)).run();
}

export function insertSession(
  db: Queryable,
  input: { tokenHash: string; personId: number; expiresAt: Date; now: Date },
): void {
  db.insert(sessions)
    .values({
      tokenHash: input.tokenHash,
      personId: input.personId,
      expiresAt: input.expiresAt.toISOString(),
      createdAt: input.now.toISOString(),
    })
    .run();
}

export function findSessionByHash(db: Queryable, tokenHash: string) {
  return db
    .select({ personId: sessions.personId, expiresAt: sessions.expiresAt })
    .from(sessions)
    .where(eq(sessions.tokenHash, tokenHash))
    .get();
}

export function deleteSessionByHash(db: Queryable, tokenHash: string): void {
  db.delete(sessions).where(eq(sessions.tokenHash, tokenHash)).run();
}
