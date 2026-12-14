import {
  and,
  asc,
  eq,
  gt,
  inArray,
  isNotNull,
  isNull,
  lte,
  max,
} from "drizzle-orm";
import type { Queryable } from "../../db/client";
import { wishlistItems } from "../../db/schema";

export type WishlistItem = {
  id: number;
  description: string;
  url: string | null;
};

/** Live items, oldest first, so positions stay stable as items are added. */
export function listWishlist(
  db: Queryable,
  participantId: number,
): WishlistItem[] {
  return db
    .select({
      id: wishlistItems.id,
      description: wishlistItems.description,
      url: wishlistItems.url,
    })
    .from(wishlistItems)
    .where(
      and(
        eq(wishlistItems.participantId, participantId),
        isNull(wishlistItems.deletedAt),
      ),
    )
    .orderBy(asc(wishlistItems.id))
    .all();
}

export function addWishlistItems(
  db: Queryable,
  participantId: number,
  items: { description: string; url: string | null }[],
): void {
  if (items.length === 0) return;
  db.insert(wishlistItems)
    .values(items.map((item) => ({ participantId, ...item })))
    .run();
}

/** Soft-deletes items, but only ones belonging to this participant. */
export function removeWishlistItems(
  db: Queryable,
  participantId: number,
  itemIds: number[],
  now: Date,
): void {
  if (itemIds.length === 0) return;
  db.update(wishlistItems)
    .set({ deletedAt: now.toISOString() })
    .where(
      and(
        eq(wishlistItems.participantId, participantId),
        inArray(wishlistItems.id, itemIds),
        isNull(wishlistItems.deletedAt),
      ),
    )
    .run();
}

/**
 * The newest item ID on a list, removed ones included, or 0 for none. IDs
 * only grow, so anything added later has a higher one.
 */
export function findNewestItemId(db: Queryable, participantId: number): number {
  return (
    db
      .select({ id: max(wishlistItems.id) })
      .from(wishlistItems)
      .where(eq(wishlistItems.participantId, participantId))
      .get()?.id ?? 0
  );
}

/**
 * Items removed after `after` (an ISO time; "" for any), up to item
 * `upToId`, oldest first.
 */
export function listRemovedItems(
  db: Queryable,
  participantId: number,
  upToId: number,
  after: string,
): (WishlistItem & { deletedAt: string })[] {
  return db
    .select({
      id: wishlistItems.id,
      description: wishlistItems.description,
      url: wishlistItems.url,
      deletedAt: wishlistItems.deletedAt,
    })
    .from(wishlistItems)
    .where(
      and(
        eq(wishlistItems.participantId, participantId),
        isNotNull(wishlistItems.deletedAt),
        gt(wishlistItems.deletedAt, after),
        lte(wishlistItems.id, upToId),
      ),
    )
    .orderBy(asc(wishlistItems.id))
    .all()
    .map((item) => ({ ...item, deletedAt: item.deletedAt as string }));
}

/** Live items with when each was added, for telling edits from removals. */
export function listWishlistWithTimes(
  db: Queryable,
  participantId: number,
): (WishlistItem & { createdAt: string })[] {
  return db
    .select({
      id: wishlistItems.id,
      description: wishlistItems.description,
      url: wishlistItems.url,
      createdAt: wishlistItems.createdAt,
    })
    .from(wishlistItems)
    .where(
      and(
        eq(wishlistItems.participantId, participantId),
        isNull(wishlistItems.deletedAt),
      ),
    )
    .all();
}
