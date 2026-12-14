import { sql } from "drizzle-orm";
import {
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

/**
 * draft → paired → active → archived (decision 0012). Pairings exist from
 * `paired` but stay hidden from every channel until `active`.
 */
export const eventStatuses = ["draft", "paired", "active", "archived"] as const;
export type EventStatus = (typeof eventStatuses)[number];

export const events = sqliteTable(
  "events",
  {
    id: id(),
    name: text().notNull(),
    status: text({ enum: eventStatuses }).notNull().default("draft"),
    /** UTC ISO. Optional at every status; Santa says "not decided yet". */
    eventDate: text(),
    giftDeadline: text(),
    location: text(),
    budgetCents: integer(),
    /** Santa mentions it explicitly when set. */
    theme: text(),
    /** Free text fed into Santa's prompt. */
    notes: text(),
    createdAt: createdAt(),
  },
  (t) => [
    enumCheck("events_status", t.status, eventStatuses),
    check("events_budget_non_negative", sql`${t.budgetCents} >= 0`),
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
    /** When they said they'd rather be surprised than make a wishlist (decision 0026). */
    surpriseMeAt: text(),
    /**
     * The newest of their recipient's wishlist items they've heard about, by
     * ID: from the context of a call they talked on or a text they got. Null
     * before the welcome; 0 when the list was empty (decision 0026).
     */
    recipientSeenItemId: integer(),
    /**
     * When they last heard their recipient's list: removals after it are news
     * for them (decision 0026). Null when never recorded.
     */
    recipientHeardAt: text(),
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

/**
 * Who runs which event (decision 0018). Organizers manage only their own
 * events and needn't be participants.
 */
export const eventOrganizers = sqliteTable(
  "event_organizers",
  {
    id: id(),
    eventId: integer()
      .notNull()
      .references(() => events.id),
    personId: integer()
      .notNull()
      .references(() => people.id),
    createdAt: createdAt(),
  },
  (t) => [
    unique("event_organizers_event_person").on(t.eventId, t.personId),
    index("event_organizers_person").on(t.personId),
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
