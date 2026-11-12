import { z } from "zod";
import type { Queryable } from "../../db/client";
import { findRecipientId } from "../pairing/pairing.queries";
import { findParticipantProfile } from "../participants/participants.queries";
import {
  findNewestItemId,
  listWishlist,
  type WishlistItem,
} from "../wishlist/wishlist.queries";
import {
  insertTopic,
  listPendingTopics,
  listWelcomedInActiveEvents,
  type Topic,
} from "./scheduler.queries";

/** A burst of additions becomes one contact (decision 0026). */
export const RECIPIENT_UPDATE_WAIT_MS = 2 * 60 * 60 * 1000;

/** The newest item an update covers. */
const updatePayload = z.object({ throughItemId: z.number() });

/**
 * Where their recipient's list stands, by item ID, for recording what a
 * conversation showed them: 0 for an empty list, undefined with no recipient.
 * Taken when the context is built, so items added later stay new.
 */
export function recipientSnapshot(
  db: Queryable,
  giverId: number,
): number | undefined {
  const recipientId = findRecipientId(db, giverId);
  return recipientId === undefined
    ? undefined
    : findNewestItemId(db, recipientId);
}

/**
 * Their own recipient's live items they haven't heard about, oldest first.
 * Looked up from the giver's side only (decision 0001). None before the
 * welcome, which reads out the whole list.
 */
export function newRecipientItems(
  db: Queryable,
  giverId: number,
): WishlistItem[] {
  const profile = findParticipantProfile(db, giverId);
  const seen = profile?.onboardedAt ? profile.recipientSeenItemId : null;
  if (seen === null || seen === undefined) return [];
  const recipientId = findRecipientId(db, giverId);
  if (recipientId === undefined) return [];
  return listWishlist(db, recipientId).filter((item) => item.id > seen);
}

/**
 * Run each scheduler tick: queues one update for each giver whose recipient
 * added items they haven't heard about, due two hours on so a burst of
 * additions is one contact. Pull-based, so adding an item never asks who has
 * that person. Keyed by the newest item, so a missed call isn't retried but
 * a later addition brings a new update.
 */
export function queueRecipientUpdates(db: Queryable, now: Date): void {
  for (const giverId of listWelcomedInActiveEvents(db)) {
    const pending = listPendingTopics(db, giverId).some(
      (t) => t.kind === "recipient_update",
    );
    if (pending) continue;
    const newest = newRecipientItems(db, giverId).at(-1);
    if (!newest) continue;
    insertTopic(db, {
      participantId: giverId,
      kind: "recipient_update",
      dedupeKey: `recipient_update:participant:${giverId}:item:${newest.id}`,
      dueAt: new Date(now.getTime() + RECIPIENT_UPDATE_WAIT_MS),
      urgency: "medium",
      payload: { throughItemId: newest.id },
      now,
    });
  }
}

/**
 * An update is covered once they've heard about the items it was queued
 * for (a talk or a text), or when the new items were removed again.
 */
export function isRecipientUpdateCovered(
  db: Queryable,
  giverId: number,
  update: Topic,
  recipientSeenItemId: number | null,
): boolean {
  const through = updatePayload.safeParse(update.payload).data?.throughItemId;
  if (
    through !== undefined &&
    recipientSeenItemId !== null &&
    recipientSeenItemId >= through
  ) {
    return true;
  }
  return newRecipientItems(db, giverId).length === 0;
}

/** The update by text. Says "your giftee", never a name (decision 0014). */
export function recipientUpdateSms(items: string[]): string {
  const shown = items.slice(0, 3).join("; ");
  const more = items.length > 3 ? `, and ${items.length - 3} more` : "";
  return `Santa here! Your giftee added to their wishlist: ${shown}${more}. Text me if you'd like to ask them anything.`;
}
