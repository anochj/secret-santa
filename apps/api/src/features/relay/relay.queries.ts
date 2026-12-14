import { and, desc, eq, gt } from "drizzle-orm";
import type { Queryable } from "../../db/client";
import {
  events,
  pairings,
  participants,
  people,
  type relayDirections,
  relayMessages,
} from "../../db/schema";

/** My pairing as the giver, once the event is active. */
export function findPairingAsGiver(db: Queryable, participantId: number) {
  return db
    .select({ pairingId: pairings.id, otherId: pairings.receiverId })
    .from(pairings)
    .innerJoin(events, eq(events.id, pairings.eventId))
    .where(
      and(eq(pairings.giverId, participantId), eq(events.status, "active")),
    )
    .get();
}

/**
 * THE ONE "who has me" lookup (decision 0021): the pairing where I'm the
 * receiver, so a reply can reach my Secret Santa. Only the relay service
 * calls it, and the giver it finds never leaves that service.
 */
export function findPairingAsReceiver(db: Queryable, participantId: number) {
  return db
    .select({ pairingId: pairings.id, otherId: pairings.giverId })
    .from(pairings)
    .innerJoin(events, eq(events.id, pairings.eventId))
    .where(
      and(eq(pairings.receiverId, participantId), eq(events.status, "active")),
    )
    .get();
}

export function insertRelayMessage(
  db: Queryable,
  input: {
    pairingId: number;
    direction: (typeof relayDirections)[number];
    body: string;
    now: Date;
  },
): number {
  return db
    .insert(relayMessages)
    .values({
      pairingId: input.pairingId,
      direction: input.direction,
      body: input.body,
      createdAt: input.now.toISOString(),
    })
    .returning({ id: relayMessages.id })
    .get().id;
}

/** The same message on the same line after `since`, if one was already sent. */
export function findRecentRelay(
  db: Queryable,
  input: {
    pairingId: number;
    direction: (typeof relayDirections)[number];
    body: string;
    since: Date;
  },
) {
  return db
    .select({ id: relayMessages.id, createdAt: relayMessages.createdAt })
    .from(relayMessages)
    .where(
      and(
        eq(relayMessages.pairingId, input.pairingId),
        eq(relayMessages.direction, input.direction),
        eq(relayMessages.body, input.body),
        gt(relayMessages.createdAt, input.since.toISOString()),
      ),
    )
    .orderBy(desc(relayMessages.createdAt))
    .get();
}

/** Whether a message went along the pairing in `direction` after `since`. */
export function hasRelaySince(
  db: Queryable,
  input: {
    pairingId: number;
    direction: (typeof relayDirections)[number];
    since: string;
  },
): boolean {
  return (
    db
      .select({ id: relayMessages.id })
      .from(relayMessages)
      .where(
        and(
          eq(relayMessages.pairingId, input.pairingId),
          eq(relayMessages.direction, input.direction),
          gt(relayMessages.createdAt, input.since),
        ),
      )
      .get() !== undefined
  );
}

export function findRelayMessage(db: Queryable, relayId: number) {
  return db
    .select()
    .from(relayMessages)
    .where(eq(relayMessages.id, relayId))
    .get();
}

export function markRelayDelivered(
  db: Queryable,
  relayId: number,
  now: Date,
): void {
  db.update(relayMessages)
    .set({ deliveredAt: now.toISOString() })
    .where(eq(relayMessages.id, relayId))
    .run();
}

/** The sender's own name and alias, for the "no names in relays" check. */
export function findSenderNames(db: Queryable, participantId: number) {
  return db
    .select({ name: people.name, pronunciation: people.pronunciation })
    .from(participants)
    .innerJoin(people, eq(people.id, participants.personId))
    .where(eq(participants.id, participantId))
    .get();
}
