import { and, count, desc, eq, gte, isNull, lt, ne, sql } from "drizzle-orm";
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

/**
 * Reserves a code row before its hash exists (empty `code_hash`), so the
 * send limit counts it straight away. `setCodeHash` fills it in.
 */
export function insertLoginCode(
  db: Queryable,
  input: { phone: string; expiresAt: Date; now: Date },
): number {
  return db
    .insert(loginCodes)
    .values({
      phone: input.phone,
      codeHash: "",
      expiresAt: input.expiresAt.toISOString(),
      createdAt: input.now.toISOString(),
    })
    .returning({ id: loginCodes.id })
    .get().id;
}

export function setCodeHash(db: Queryable, id: number, codeHash: string): void {
  db.update(loginCodes).set({ codeHash }).where(eq(loginCodes.id, id)).run();
}

/**
 * The newest code for a phone, used or not. Only it can work, so older codes
 * stay dead even after the newest is used.
 */
export function findLatestCode(db: Queryable, phone: string) {
  return db
    .select()
    .from(loginCodes)
    .where(eq(loginCodes.phone, phone))
    .orderBy(desc(loginCodes.id))
    .get();
}

/**
 * Takes one attempt in a single statement, so simultaneous guesses each use
 * one up. False when the code is used, locked or not hashed yet.
 */
export function reserveAttempt(
  db: Queryable,
  id: number,
  maxAttempts: number,
): boolean {
  return (
    db
      .update(loginCodes)
      .set({ attempts: sql`${loginCodes.attempts} + 1` })
      .where(
        and(
          eq(loginCodes.id, id),
          lt(loginCodes.attempts, maxAttempts),
          isNull(loginCodes.usedAt),
          ne(loginCodes.codeHash, ""),
        ),
      )
      .returning({ id: loginCodes.id })
      .get() !== undefined
  );
}

/** Uses a code up in a single statement; only one caller can win. */
export function consumeCode(db: Queryable, id: number, now: Date): boolean {
  return (
    db
      .update(loginCodes)
      .set({ usedAt: now.toISOString() })
      .where(and(eq(loginCodes.id, id), isNull(loginCodes.usedAt)))
      .returning({ id: loginCodes.id })
      .get() !== undefined
  );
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
