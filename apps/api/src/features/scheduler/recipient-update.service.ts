import type { Queryable } from "../../db/client";
import { findRecipientId } from "../pairing/pairing.queries";
import { findParticipantProfile } from "../participants/participants.queries";
import { listWishlist, type WishlistItem } from "../wishlist/wishlist.queries";
import {
  insertTopic,
  listPendingTopics,
  listWelcomedInActiveEvents,
  type Topic,
} from "./scheduler.queries";

/** A burst of additions becomes one contact (decision 0026). */
export const RECIPIENT_UPDATE_WAIT_MS = 2 * 60 * 60 * 1000;

/**
 * When their recipient's items start counting as new: the last time they
 * were told, but never before their welcome, which covered the whole list.
 * Null before the welcome.
 */
export function recipientNewsSince(profile: {
  onboardedAt: string | null;
  recipientToldAt: string | null;
}): string | null {
  const { onboardedAt, recipientToldAt } = profile;
  if (!onboardedAt) return null;
  return recipientToldAt && recipientToldAt > onboardedAt
    ? recipientToldAt
    : onboardedAt;
}

/**
 * Their own recipient's live items added since they were last told, oldest
 * first. Looked up from the giver's side only (decision 0001).
 */
export function newRecipientItems(
  db: Queryable,
  giverId: number,
): WishlistItem[] {
  const profile = findParticipantProfile(db, giverId);
  const since = profile ? recipientNewsSince(profile) : null;
  if (!since) return [];
  const recipientId = findRecipientId(db, giverId);
  if (recipientId === undefined) return [];
  return listWishlist(db, recipientId)
    .filter((item) => item.createdAt > since)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

/**
 * Run each scheduler tick: queues one update for each giver whose recipient
 * added items since they were last told, due two hours after the first.
 * Pull-based, so adding an item never asks who has that person.
 */
export function queueRecipientUpdates(db: Queryable, now: Date): void {
  for (const giverId of listWelcomedInActiveEvents(db)) {
    const pending = listPendingTopics(db, giverId).some(
      (t) => t.kind === "recipient_update",
    );
    if (pending) continue;
    const first = newRecipientItems(db, giverId)[0];
    if (!first) continue;
    insertTopic(db, {
      participantId: giverId,
      kind: "recipient_update",
      dedupeKey: `recipient_update:participant:${giverId}:item:${first.id}`,
      dueAt: new Date(Date.parse(first.createdAt) + RECIPIENT_UPDATE_WAIT_MS),
      urgency: "medium",
      now,
    });
  }
}

/**
 * An update is covered once they've been told since it was queued (a talk
 * or a text), or when the new items were removed again.
 */
export function isRecipientUpdateCovered(
  db: Queryable,
  giverId: number,
  update: Topic,
  recipientToldAt: string | null,
): boolean {
  if (recipientToldAt !== null && recipientToldAt >= update.createdAt) {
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
