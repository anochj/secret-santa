import { eq } from "drizzle-orm";
import type { Db } from "../../db/client";
import { participants, people } from "../../db/schema";
import { findRecipientId } from "../pairing/pairing.queries";
import {
  addWishlistItems,
  listWishlist,
  removeWishlistItems,
} from "../wishlist/wishlist.queries";
import { describeLink } from "./link-description";
import {
  findParticipantProfile,
  updatePreferences,
} from "./participants.queries";

/**
 * A participant's own page (decision 0018). Everything is keyed by the
 * session's participant, never a request parameter. The recipient appears
 * only once the event is active, and nothing here says who has them.
 */
export function myPage(db: Db, participantId: number) {
  const profile = findParticipantProfile(db, participantId);
  if (!profile) return undefined;
  const recipientId = findRecipientId(db, participantId);
  const recipientName =
    recipientId === undefined ? undefined : findRealName(db, recipientId);
  return {
    name: findRealName(db, participantId) ?? "",
    event: profile.event,
    contactPreference: profile.contactPreference,
    quietHoursStart: profile.quietHoursStart,
    quietHoursEnd: profile.quietHoursEnd,
    wishlist: listWishlist(db, participantId),
    recipient:
      recipientId !== undefined && recipientName !== undefined
        ? {
            name: recipientName,
            wishlist: listWishlist(db, recipientId).map(
              ({ description, url }) => ({ description, url }),
            ),
          }
        : null,
  };
}

function findRealName(db: Db, participantId: number): string | undefined {
  return db
    .select({ name: people.name })
    .from(participants)
    .innerJoin(people, eq(people.id, participants.personId))
    .where(eq(participants.id, participantId))
    .get()?.name;
}

export function setMyPreferences(
  db: Db,
  participantId: number,
  changes: {
    contactPreference?: "call" | "sms" | "important_only";
    quietHoursStart?: string;
    quietHoursEnd?: string;
  },
): void {
  updatePreferences(db, participantId, changes);
}

/** Adds to my own list. A link with no description gets one from the URL. */
export function addMyItem(
  db: Db,
  participantId: number,
  input: { description: string; url: string | null },
  now: Date,
): { ok: true } | { ok: false; message: string } {
  const url = input.url?.trim() || null;
  const description =
    input.description.trim() || (url ? describeLink(url) : "");
  if (!description) {
    return { ok: false, message: "Describe the gift, or paste a link." };
  }
  addWishlistItems(db, participantId, [{ description, url }], now);
  return { ok: true };
}

/** Removes from my own list; another person's item ID matches nothing. */
export function removeMyItem(
  db: Db,
  participantId: number,
  itemId: number,
  now: Date,
): void {
  removeWishlistItems(db, participantId, [itemId], now);
}
