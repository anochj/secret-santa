import { z } from "zod";
import type { Queryable } from "../../db/client";
import { WEBSITE } from "../../website";
import { findRecipientId } from "../pairing/pairing.queries";
import { findParticipantProfile } from "../participants/participants.queries";
import {
  findNewestItemId,
  listWishlist,
  type WishlistItem,
} from "../wishlist/wishlist.queries";
import {
  insertTopic,
  listTopicsOfKind,
  listWelcomedInActiveEvents,
  type Topic,
  updateTopic,
} from "./scheduler.queries";

/** A burst of additions becomes one contact (decision 0026). */
export const RECIPIENT_UPDATE_WAIT_MS = 2 * 60 * 60 * 1000;

/**
 * The newest item an update covers: queued for, then what its call or text
 * reached for. Items up to it aren't brought up again by a new update.
 */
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
 * that person. One try per batch: only items newer than every earlier
 * update's reach queue another, so a missed call isn't retried.
 */
export function queueRecipientUpdates(db: Queryable, now: Date): void {
  for (const giverId of listWelcomedInActiveEvents(db)) {
    const earlier = listTopicsOfKind(db, giverId, "recipient_update");
    if (earlier.some((t) => t.status === "pending")) continue;
    const reached = Math.max(0, ...earlier.map(throughItemId));
    const newest = newRecipientItems(db, giverId).at(-1);
    if (!newest || newest.id <= reached) continue;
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
  if (
    recipientSeenItemId !== null &&
    recipientSeenItemId >= throughItemId(update)
  ) {
    return true;
  }
  return newRecipientItems(db, giverId).length === 0;
}

/** Closes an update that a call or text just went out for, up to `through`. */
export function finishRecipientUpdate(
  db: Queryable,
  update: Topic,
  through: number,
): void {
  updateTopic(db, update.id, {
    status: "done",
    payload: { throughItemId: Math.max(throughItemId(update), through) },
  });
}

function throughItemId(update: Topic): number {
  return updatePayload.safeParse(update.payload).data?.throughItemId ?? 0;
}

/** Twilio refuses a text longer than this. */
export const SMS_MAX_CHARS = 1600;

/**
 * The update by text, naming every new item that fits in one Twilio message.
 * Says "the person you're buying for", never a name (decision 0014). `named` are the items it
 * names, the only ones it tells them about; the rest stay new. It always
 * names the first, cut short if it alone is too long. Links come with their
 * items; if even the first doesn't fit with its link, the links are left to
 * the website rather than cut in half.
 */
export function recipientUpdateSms(items: WishlistItem[]): {
  body: string;
  named: WishlistItem[];
} {
  const text = (shown: string, rest: number, links: boolean) =>
    `Santa here! The person you're buying for added to their wishlist: ${shown}${rest > 0 ? `, and ${rest} more (ask me about them)` : ""}.${links ? "" : ` Links: ${WEBSITE}.`} Text me if you'd like to ask them anything.`;
  const list = (n: number, links: boolean) =>
    items
      .slice(0, n)
      .map((i) =>
        links && i.url ? `${i.description} (${i.url})` : i.description,
      )
      .join("; ");
  const fits = (n: number, links: boolean) =>
    text(list(n, links), items.length - n, links).length <= SMS_MAX_CHARS;
  const links = fits(1, true);
  let n = items.length;
  while (n > 1 && !fits(n, links)) n--;
  let shown = list(n, links);
  const room = SMS_MAX_CHARS - text("", items.length - n, links).length;
  if (shown.length > room) shown = `${shown.slice(0, room - 1)}…`;
  return {
    body: text(shown, items.length - n, links),
    named: items.slice(0, n),
  };
}
