import type { Roles } from "../auth/auth.queries";

export type EventAccess = "superadmin" | "organizer" | "none";

/**
 * Who may manage an event (decision 0018): the superadmin, any event; an
 * organizer, only their own. Being a participant gives no dashboard access
 * to the event's setup.
 */
export function eventAccess(roles: Roles, eventId: number): EventAccess {
  if (roles.superadmin) return "superadmin";
  return roles.organizerEventIds.includes(eventId) ? "organizer" : "none";
}
