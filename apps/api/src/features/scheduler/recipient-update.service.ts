import { z } from "zod";
import type { Queryable } from "../../db/client";
import { WEBSITE } from "../../website";
import { findRecipientId } from "../pairing/pairing.queries";
import { findParticipantProfile } from "../participants/participants.queries";
import {
  findNewestItemId,
  listRemovedItems,
  listWishlist,
  listWishlistWithTimes,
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
 * `removedThrough`: the latest removal it covers, by time.
 */
const updatePayload = z.object({
  throughItemId: z.number(),
  removedThrough: z.string().optional(),
});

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
 * Items they heard about on their own recipient's list that were removed
 * since they last heard the list, oldest first. From the giver's side only
 * (decision 0001). None before the welcome.
 */
export function removedRecipientItems(
  db: Queryable,
  giverId: number,
): (WishlistItem & { deletedAt: string })[] {
  const profile = findParticipantProfile(db, giverId);
  const seen = profile?.onboardedAt ? profile.recipientSeenItemId : null;
  if (seen === null || seen === undefined) return [];
  const recipientId = findRecipientId(db, giverId);
  if (recipientId === undefined) return [];
  const live = listWishlistWithTimes(db, recipientId);
  return listRemovedItems(
    db,
    recipientId,
    seen,
    profile?.recipientHeardAt ?? "",
  ).filter((gone) => !live.some((item) => replaces(item, gone)));
}

/**
 * An item added within minutes of one being removed, with its link or
 * starting with its description, is that item edited (a size added, say),
 * not a removal. Two different links are two different things.
 */
function replaces(
  item: WishlistItem & { createdAt: string },
  gone: WishlistItem & { deletedAt: string },
): boolean {
  if (item.id < gone.id) return false;
  const apart = Math.abs(
    Date.parse(item.createdAt) - Date.parse(gone.deletedAt),
  );
  if (apart > EDIT_WINDOW_MS) return false;
  if (gone.url && item.url) return item.url === gone.url;
  return item.description
    .toLowerCase()
    .startsWith(gone.description.toLowerCase());
}

/** How close together a removal and an addition must be to be one edit. */
const EDIT_WINDOW_MS = 10 * 60 * 1000;

/** The latest removal among them, by time, or "" for none. */
export function latestRemoval(removed: { deletedAt: string }[]): string {
  return (
    removed
      .map((item) => item.deletedAt)
      .sort()
      .at(-1) ?? ""
  );
}

/**
 * Run each scheduler tick: queues one update for each giver whose recipient
 * added items they haven't heard about, or removed ones they had, due two hours on so a burst of
 * additions is one contact. Pull-based, so adding an item never asks who has
 * that person. One try per batch: only items newer than every earlier
 * update's reach queue another, so a missed call isn't retried.
 */
export function queueRecipientUpdates(db: Queryable, now: Date): void {
  for (const giverId of listWelcomedInActiveEvents(db)) {
    const earlier = listTopicsOfKind(db, giverId, "recipient_update");
    if (earlier.some((t) => t.status === "pending")) continue;
    const reached = Math.max(0, ...earlier.map(throughItemId));
    const reachedRemoval = earlier.map(removedThrough).sort().at(-1) ?? "";
    const newest = newRecipientItems(db, giverId).at(-1);
    const lastRemoval = latestRemoval(removedRecipientItems(db, giverId));
    const added = newest !== undefined && newest.id > reached;
    const removed = lastRemoval > reachedRemoval;
    if (!added && !removed) continue;
    const through = added ? newest.id : reached;
    insertTopic(db, {
      participantId: giverId,
      kind: "recipient_update",
      dedupeKey: `recipient_update:participant:${giverId}:item:${through}${removed ? `:removed:${lastRemoval}` : ""}`,
      dueAt: new Date(now.getTime() + RECIPIENT_UPDATE_WAIT_MS),
      urgency: "medium",
      payload: {
        throughItemId: through,
        ...(removed ? { removedThrough: lastRemoval } : {}),
      },
      now,
    });
  }
}

/**
 * An update is covered once they've heard about the items it was queued
 * for (a talk or a text), or when the new items were removed again, and
 * they've heard the list since the removals it was queued for.
 */
export function isRecipientUpdateCovered(
  db: Queryable,
  giverId: number,
  update: Topic,
  recipientSeenItemId: number | null,
): boolean {
  const additionsHeard =
    (recipientSeenItemId !== null &&
      recipientSeenItemId >= throughItemId(update)) ||
    newRecipientItems(db, giverId).length === 0;
  return additionsHeard && removedRecipientItems(db, giverId).length === 0;
}

/**
 * Closes an update that a call or text just went out for, up to item
 * `through` and the removals up to `removedUpTo`, so a missed call isn't
 * followed by another about the same changes.
 */
export function finishRecipientUpdate(
  db: Queryable,
  update: Topic,
  through: number,
  removedUpTo: string,
): void {
  const removed = [removedThrough(update), removedUpTo].sort().at(-1);
  updateTopic(db, update.id, {
    status: "done",
    payload: {
      throughItemId: Math.max(throughItemId(update), through),
      ...(removed ? { removedThrough: removed } : {}),
    },
  });
}

function throughItemId(update: Topic): number {
  return updatePayload.safeParse(update.payload).data?.throughItemId ?? 0;
}

function removedThrough(update: Topic): string {
  return updatePayload.safeParse(update.payload).data?.removedThrough ?? "";
}

/** Twilio refuses a text longer than this. */
export const SMS_MAX_CHARS = 1600;

/**
 * Removals named in one text, each cut to 100 characters, so they take at
 * most about 550 and leave room for the new items.
 */
const REMOVED_SHOWN = 5;

function clip(text: string): string {
  return text.length > 100 ? `${text.slice(0, 99)}…` : text;
}

/**
 * The update by text, naming every new item that fits in one Twilio message.
 * Says "the person you're buying for", never a name (decision 0014). `named` are the items it
 * names, the only ones it tells them about; the rest stay new. It always
 * names the first, cut short if it alone is too long. Links come with their
 * items; if even the first doesn't fit with its link, the links are left to
 * the website rather than cut in half. `removed` are items they'd heard
 * about that were taken off, named first so a buyer doesn't buy one.
 */
export function recipientUpdateSms(
  items: WishlistItem[],
  removed: WishlistItem[] = [],
): {
  body: string;
  named: WishlistItem[];
} {
  const gone = [
    ...removed.slice(0, REMOVED_SHOWN).map((i) => clip(i.description)),
    ...(removed.length > REMOVED_SHOWN
      ? [`and ${removed.length - REMOVED_SHOWN} more`]
      : []),
  ].join("; ");
  if (items.length === 0) {
    return {
      body: `Santa here! The person you're buying for took this off their wishlist: ${gone}. Text me if you'd like to ask them anything.`.slice(
        0,
        SMS_MAX_CHARS,
      ),
      named: [],
    };
  }
  const tookOff = gone ? ` They took this off it: ${gone}.` : "";
  const text = (shown: string, rest: number, links: boolean) =>
    `Santa here! The person you're buying for added to their wishlist: ${shown}${rest > 0 ? `, and ${rest} more (ask me about them)` : ""}.${tookOff}${links ? "" : ` Links: ${WEBSITE}.`} Text me if you'd like to ask them anything.`;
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
