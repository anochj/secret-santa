import { index, sqliteTable, text, unique } from "drizzle-orm/sqlite-core";
import { createdAt, enumCheck, id } from "./columns";

export const webhookSources = ["twilio", "elevenlabs"] as const;

/** Raw payloads, saved before any processing (decision 0004). */
export const webhookEvents = sqliteTable(
  "webhook_events",
  {
    id: id(),
    source: text({ enum: webhookSources }).notNull(),
    /** Which hook, e.g. `sms`, `call_status`, `call_start`, `post_call`. */
    kind: text().notNull(),
    /**
     * Retry dedupe key, unique per source and kind. Twilio repeats the CallSid
     * on every status callback, so call_status uses `CallSid:CallStatus`.
     */
    externalId: text().notNull(),
    payload: text().notNull(),
    receivedAt: createdAt(),
    /** Null until handled; unprocessed rows are replayable. */
    processedAt: text(),
    error: text(),
  },
  (t) => [
    unique("webhook_events_dedupe").on(t.source, t.kind, t.externalId),
    index("webhook_events_unprocessed").on(t.processedAt),
    enumCheck("webhook_events_source", t.source, webhookSources),
  ],
);
