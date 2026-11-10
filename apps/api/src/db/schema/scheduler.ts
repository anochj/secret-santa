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

export const contactKinds = [
  "onboarding",
  "reveal",
  "wishlist_nudge",
  "deadline_reminder",
  "call_confirmation",
  "relay",
] as const;
export const contactPriorities = ["normal", "important"] as const;
export const contactChannels = ["call", "sms"] as const;
export const contactStatuses = [
  "pending",
  "in_progress",
  "done",
  "failed",
  "canceled",
] as const;

/** Proactive contacts, polled every minute. State must survive restarts. */
export const scheduledContacts = sqliteTable(
  "scheduled_contacts",
  {
    id: id(),
    participantId: integer()
      .notNull()
      .references(() => participants.id),
    kind: text({ enum: contactKinds }).notNull(),
    priority: text({ enum: contactPriorities }).notNull().default("normal"),
    /** e.g. `reveal:event:3:participant:12`. Queuing the same key twice is a no-op. */
    dedupeKey: text().notNull().unique(),
    /** Kind-specific JSON, e.g. the relay message to deliver. */
    payload: text({ mode: "json" }),
    dueAt: text().notNull(),
    status: text({ enum: contactStatuses }).notNull().default("pending"),
    /** Picked by the channel router when the contact is attempted. */
    channel: text({ enum: contactChannels }),
    attempts: integer().notNull().default(0),
    lastError: text(),
    createdAt: createdAt(),
  },
  (t) => [
    index("scheduled_contacts_due").on(t.status, t.dueAt),
    enumCheck("scheduled_contacts_kind", t.kind, contactKinds),
    enumCheck("scheduled_contacts_priority", t.priority, contactPriorities),
    enumCheck("scheduled_contacts_channel", t.channel, contactChannels),
    enumCheck("scheduled_contacts_status", t.status, contactStatuses),
    check("scheduled_contacts_attempts", sql`${t.attempts} >= 0`),
  ],
);
