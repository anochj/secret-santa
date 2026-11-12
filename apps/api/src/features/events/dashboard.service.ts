import type { Db } from "../../db/client";
import type { Roles } from "../auth/auth.queries";
import type { EventAccess } from "./access";
import {
  countFailedWebhooks,
  countPairings,
  findEvent,
  listEvents,
  listExclusions,
  listOrganizers,
  listParticipantProgress,
  listWishlistsForEvent,
} from "./events.queries";

/** The events a viewer manages: all for the superadmin, else their own. */
export function eventsForViewer(db: Db, roles: Roles) {
  const rows = listEvents(
    db,
    roles.superadmin ? "all" : roles.organizerEventIds,
  );
  return {
    events: rows.map((row) => ({
      ...row,
      organizers: listOrganizers(db, row.id),
    })),
    // Webhooks aren't tied to an event, so only the superadmin sees failures.
    failedWebhooks: roles.superadmin ? countFailedWebhooks(db) : null,
  };
}

/**
 * One event's setup page. Pairings appear only as a count, because the
 * organizer is usually a participant. Wishlist contents are for the
 * superadmin only (decision 0018); nobody gets message contents.
 */
export function eventView(
  db: Db,
  eventId: number,
  access: EventAccess,
  now: Date,
) {
  const event = findEvent(db, eventId);
  if (!event || access === "none") return undefined;
  const wishlists =
    access === "superadmin" ? listWishlistsForEvent(db, eventId) : [];
  return {
    event,
    organizers: listOrganizers(db, eventId),
    participants: listParticipantProgress(db, eventId, now).map((p) => ({
      ...p,
      wishlist:
        access === "superadmin"
          ? wishlists
              .filter((w) => w.participantId === p.id)
              .map(({ description, url }) => ({ description, url }))
          : null,
    })),
    exclusions: listExclusions(db, eventId),
    pairedCount: countPairings(db, eventId),
  };
}
