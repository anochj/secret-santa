import { and, asc, eq, inArray, isNull } from "drizzle-orm";
import type { Queryable } from "../../db/client";
import { wishlistItems } from "../../db/schema";

export type WishlistItem = {
  id: number;
  description: string;
  url: string | null;
  /** UTC ISO. Items added after the giver was last told are new (decision 0026). */
  createdAt: string;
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
      createdAt: wishlistItems.createdAt,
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
  now: Date,
): void {
  if (items.length === 0) return;
  // The caller's clock, so "added since they were told" compares like with like.
  const createdAt = now.toISOString();
  db.insert(wishlistItems)
    .values(items.map((item) => ({ participantId, ...item, createdAt })))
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
