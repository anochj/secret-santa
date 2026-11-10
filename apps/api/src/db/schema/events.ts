import { sql } from "drizzle-orm";
import {
  type AnySQLiteColumn,
  check,
  foreignKey,
  index,
  integer,
  sqliteTable,
  text,
  unique,
} from "drizzle-orm/sqlite-core";
import { createdAt, enumCheck, hhmmCheck, id } from "./columns";
import { people } from "./people";

export const eventStatuses = [
  "draft",
  "onboarding",
  "paired",
  "active",
  "archived",
] as const;

export const events = sqliteTable(
  "events",
  {
    id: id(),
    name: text().notNull(),
    status: text({ enum: eventStatuses }).notNull().default("draft"),
    /** UTC ISO. Nullable while the event is a draft. */
    eventDate: text(),
    giftDeadline: text(),
    location: text(),
    budgetCents: integer(),
    /** Free text fed into Santa's prompt. */
    notes: text(),
    /** The event whose pairings must not repeat. Set by clone or the organizer. */
    previousEventId: integer().references((): AnySQLiteColumn => events.id),
    createdAt: createdAt(),
  },
  (t) => [
    enumCheck("events_status", t.status, eventStatuses),
    check("events_budget_non_negative", sql`${t.budgetCents} >= 0`),
    check(
      "events_previous_not_self",
      sql`${t.previousEventId} IS NULL OR ${t.previousEventId} <> ${t.id}`,
    ),
  ],
);

export const contactPreferences = ["call", "sms", "important_only"] as const;

/** A person inside one event (decision 0003). */
export const participants = sqliteTable(
  "participants",
  {
    id: id(),
    eventId: integer()
      .notNull()
      .references(() => events.id),
    personId: integer()
      .notNull()
      .references(() => people.id),
    /** Null until the welcome flow asks. */
    contactPreference: text({ enum: contactPreferences }),
    /** Toronto HH:MM; the window may wrap midnight. */
    quietHoursStart: text().notNull().default("21:00"),
    quietHoursEnd: text().notNull().default("09:00"),
    /** Rolling cross-channel memory. Never copied into a new event. */
    summary: text(),
    onboardedAt: text(),
    createdAt: createdAt(),
  },
  (t) => [
    unique("participants_event_person").on(t.eventId, t.personId),
    // Target for the composite foreign keys that keep pairs inside one event.
    unique("participants_event_id").on(t.eventId, t.id),
    index("participants_person").on(t.personId),
    enumCheck(
      "participants_contact_preference",
      t.contactPreference,
      contactPreferences,
    ),
    hhmmCheck("participants_quiet_start_hhmm", t.quietHoursStart),
    hhmmCheck("participants_quiet_end_hhmm", t.quietHoursEnd),
  ],
);

/** Undirected: each pair is stored once with a_id < b_id. */
export const exclusions = sqliteTable(
  "exclusions",
  {
    id: id(),
    eventId: integer()
      .notNull()
      .references(() => events.id),
    aId: integer().notNull(),
    bId: integer().notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    unique("exclusions_pair").on(t.eventId, t.aId, t.bId),
    check("exclusions_ordered", sql`${t.aId} < ${t.bId}`),
    foreignKey({
      name: "exclusions_a_in_event",
      columns: [t.eventId, t.aId],
      foreignColumns: [participants.eventId, participants.id],
    }),
    foreignKey({
      name: "exclusions_b_in_event",
      columns: [t.eventId, t.bId],
      foreignColumns: [participants.eventId, participants.id],
    }),
  ],
);

export const giftStatuses = ["not_bought", "bought", "delivered"] as const;

/**
 * Giver → receiver. Services read this only as `WHERE giver_id = me`
 * (decision 0001); the receiver index exists for the uniqueness rule.
 */
export const pairings = sqliteTable(
  "pairings",
  {
    id: id(),
    eventId: integer()
      .notNull()
      .references(() => events.id),
    giverId: integer().notNull(),
    receiverId: integer().notNull(),
    giftStatus: text({ enum: giftStatuses }).notNull().default("not_bought"),
    createdAt: createdAt(),
  },
  (t) => [
    unique("pairings_event_giver").on(t.eventId, t.giverId),
    unique("pairings_event_receiver").on(t.eventId, t.receiverId),
    check("pairings_no_self", sql`${t.giverId} <> ${t.receiverId}`),
    enumCheck("pairings_gift_status", t.giftStatus, giftStatuses),
    foreignKey({
      name: "pairings_giver_in_event",
      columns: [t.eventId, t.giverId],
      foreignColumns: [participants.eventId, participants.id],
    }),
    foreignKey({
      name: "pairings_receiver_in_event",
      columns: [t.eventId, t.receiverId],
      foreignColumns: [participants.eventId, participants.id],
    }),
  ],
);
