import { sql } from "drizzle-orm";
import {
  check,
  index,
  integer,
  sqliteTable,
  text,
} from "drizzle-orm/sqlite-core";
import { createdAt, enumCheck, id } from "./columns";
import { participants } from "./events";

/**
 * What Santa has to bring up with someone (decision 0014). One contact
 * covers every pending topic for that person.
 */
export const topicKinds = [
  "welcome",
  "callback",
  "relay",
  "wishlist_nudge",
  "recipient_update",
  "announcement",
  "deadline_headsup",
  "goodbye",
  "confirmation",
] as const;
export type TopicKind = (typeof topicKinds)[number];

export const urgencies = ["low", "medium", "high"] as const;

/** `exhausted` is a welcome that ran out of attempts (decision 0020). */
export const topicStatuses = [
  "pending",
  "done",
  "canceled",
  "exhausted",
] as const;

/** Per-person topics, polled every minute. State must survive restarts. */
export const scheduledContacts = sqliteTable(
  "scheduled_contacts",
  {
    id: id(),
    participantId: integer()
      .notNull()
      .references(() => participants.id),
    kind: text({ enum: topicKinds }).notNull(),
    urgency: text({ enum: urgencies }).notNull().default("medium"),
    /** e.g. `welcome:participant:12`. Queuing the same key twice is a no-op. */
    dedupeKey: text().notNull().unique(),
    /** Kind-specific JSON, e.g. the relay message to deliver. */
    payload: text({ mode: "json" }),
    /** When the scheduler should next act on it (UTC ISO). */
    dueAt: text().notNull(),
    status: text({ enum: topicStatuses }).notNull().default("pending"),
    /** Steps taken so far; for a welcome, the index into its plan. */
    attempts: integer().notNull().default(0),
    lastAttemptAt: text(),
    lastError: text(),
    createdAt: createdAt(),
  },
  (t) => [
    index("scheduled_contacts_due").on(t.status, t.dueAt),
    index("scheduled_contacts_participant").on(t.participantId, t.status),
    enumCheck("scheduled_contacts_kind", t.kind, topicKinds),
    enumCheck("scheduled_contacts_urgency", t.urgency, urgencies),
    enumCheck("scheduled_contacts_status", t.status, topicStatuses),
    check("scheduled_contacts_attempts", sql`${t.attempts} >= 0`),
  ],
);
