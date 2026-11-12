import type { Queryable } from "../../db/client";
import { listWishlist } from "../wishlist/wishlist.queries";
import type { QuietHours } from "./quiet-hours";
import { findContactTarget, insertTopic } from "./scheduler.queries";
import { wishlistNudgeStep } from "./wishlist-nudge-plan";

export type ContactTarget = NonNullable<ReturnType<typeof findContactTarget>>;

/**
 * Queues the wishlist nudge once someone is welcomed, if their list is empty
 * and the event leaves time for one (decision 0026). Its `created_at` is the
 * welcome, so only calls after it count as answering the nudge.
 */
export function queueWishlistNudge(db: Queryable, participantId: number): void {
  const target = findContactTarget(db, participantId);
  if (!target?.onboardedAt || target.surpriseMeAt) return;
  if (listWishlist(db, participantId).length > 0) return;
  const onboardedAt = new Date(target.onboardedAt);
  const first = wishlistNudgeStep(
    0,
    onboardedAt,
    nudgeDeadline(target),
    quietOf(target),
  );
  if (!first) return;
  insertTopic(db, {
    participantId,
    kind: "wishlist_nudge",
    dedupeKey: `wishlist_nudge:participant:${participantId}`,
    dueAt: first.dueAt,
    urgency: "medium",
    now: onboardedAt,
  });
}

/** The gift deadline, or the event date when there's none. */
export function nudgeDeadline(target: ContactTarget): Date | null {
  const deadline = target.giftDeadline ?? target.eventDate;
  return deadline ? new Date(deadline) : null;
}

export function quietOf(target: ContactTarget): QuietHours {
  return { start: target.quietHoursStart, end: target.quietHoursEnd };
}
