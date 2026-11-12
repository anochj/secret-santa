import { sql } from "drizzle-orm";
import {
  check,
  index,
  integer,
  sqliteTable,
  text,
} from "drizzle-orm/sqlite-core";
import { createdAt, enumCheck, id } from "./columns";
import { pairings, participants } from "./events";
import { scheduledContacts } from "./scheduler";

export const callDirections = ["inbound", "outbound"] as const;
export const callStatuses = [
  "initiated",
  "in_progress",
  "completed",
  "no_answer",
  "busy",
  "voicemail",
  "failed",
] as const;

/** The ElevenLabs conversation ID here is how a call's caller is identified. */
export const calls = sqliteTable(
  "calls",
  {
    id: id(),
    participantId: integer()
      .notNull()
      .references(() => participants.id),
    direction: text({ enum: callDirections }).notNull(),
    twilioCallSid: text().unique(),
    elevenlabsConversationId: text().unique(),
    status: text({ enum: callStatuses }).notNull().default("initiated"),
    /** The queued contact an outbound call came from, for retry and fallback. */
    scheduledContactId: integer().references(() => scheduledContacts.id),
    /** The newest recipient item ID in this call's context, if they had one. */
    recipientSeenItemId: integer(),
    startedAt: text(),
    endedAt: text(),
    /** Short post-call summary; a call is one entry in agent context (decision 0022). */
    summary: text(),
    createdAt: createdAt(),
  },
  (t) => [
    index("calls_participant").on(t.participantId),
    enumCheck("calls_direction", t.direction, callDirections),
    enumCheck("calls_status", t.status, callStatuses),
  ],
);

export const messageChannels = ["sms", "call"] as const;

/** Which anonymous line a relay row belongs to, from this participant's side (decision 0022). */
export const relayLines = ["my_santa", "my_giftee"] as const;
export type RelayLine = (typeof relayLines)[number];
/** `organizer` is an announcement, texted word for word (decision 0026). */
export const messageSenders = ["participant", "santa", "organizer"] as const;

/** One log for SMS and call turns, shared across channels. */
export const messages = sqliteTable(
  "messages",
  {
    id: id(),
    participantId: integer()
      .notNull()
      .references(() => participants.id),
    channel: text({ enum: messageChannels }).notNull(),
    sender: text({ enum: messageSenders }).notNull(),
    body: text().notNull(),
    /** Set for call turns (the transcript), null for SMS. */
    callId: integer().references(() => calls.id),
    /** Twilio message SID; unique so a retried webhook can't double-insert. */
    smsSid: text().unique(),
    /** Set on relay deliveries, so agents can tell the two lines apart. */
    relayLine: text({ enum: relayLines }),
    createdAt: createdAt(),
  },
  (t) => [
    index("messages_participant").on(t.participantId, t.id),
    enumCheck("messages_relay_line", t.relayLine, relayLines),
    enumCheck("messages_channel", t.channel, messageChannels),
    enumCheck("messages_sender", t.sender, messageSenders),
    check(
      "messages_call_id_iff_call",
      sql`(${t.channel} = 'call') = (${t.callId} IS NOT NULL)`,
    ),
    check(
      "messages_sms_sid_only_sms",
      sql`${t.smsSid} IS NULL OR ${t.channel} = 'sms'`,
    ),
  ],
);

export const relayDirections = [
  "giver_to_receiver",
  "receiver_to_giver",
] as const;

/**
 * Anonymous messages along one pairing. Referencing the pairing (rather than
 * free sender/recipient columns) makes "only along a pairing" structural.
 */
export const relayMessages = sqliteTable(
  "relay_messages",
  {
    id: id(),
    pairingId: integer()
      .notNull()
      .references(() => pairings.id),
    direction: text({ enum: relayDirections }).notNull(),
    body: text().notNull(),
    createdAt: createdAt(),
    deliveredAt: text(),
  },
  (t) => [
    index("relay_messages_pairing").on(t.pairingId),
    enumCheck("relay_messages_direction", t.direction, relayDirections),
  ],
);
