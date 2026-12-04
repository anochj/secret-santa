import {
  and,
  asc,
  count,
  eq,
  gte,
  inArray,
  isNotNull,
  lte,
  max,
} from "drizzle-orm";
import type { Queryable } from "../../db/client";
import {
  calls,
  events,
  participants,
  people,
  scheduledContacts,
  type TopicKind,
  type topicStatuses,
  type urgencies,
} from "../../db/schema";

export type Topic = typeof scheduledContacts.$inferSelect;

/** Queues a topic once; the same dedupe key again is a no-op. */
export function insertTopic(
  db: Queryable,
  input: {
    participantId: number;
    kind: TopicKind;
    dedupeKey: string;
    dueAt: Date;
    urgency?: (typeof urgencies)[number];
    payload?: unknown;
    /** Stamps `created_at` with the caller's clock, when order matters. */
    now?: Date;
  },
): void {
  const { now, ...values } = input;
  db.insert(scheduledContacts)
    .values({
      ...values,
      dueAt: input.dueAt.toISOString(),
      ...(now ? { createdAt: now.toISOString() } : {}),
    })
    .onConflictDoNothing()
    .run();
}

/** Participants with at least one pending topic due by `now`, most overdue first. */
export function listDueParticipantIds(db: Queryable, now: Date): number[] {
  const rows = db
    .select({ participantId: scheduledContacts.participantId })
    .from(scheduledContacts)
    .where(
      and(
        eq(scheduledContacts.status, "pending"),
        lte(scheduledContacts.dueAt, now.toISOString()),
      ),
    )
    .orderBy(asc(scheduledContacts.dueAt))
    .all();
  return [...new Set(rows.map((r) => r.participantId))];
}

export function listPendingTopics(
  db: Queryable,
  participantId: number,
): Topic[] {
  return db
    .select()
    .from(scheduledContacts)
    .where(
      and(
        eq(scheduledContacts.participantId, participantId),
        eq(scheduledContacts.status, "pending"),
      ),
    )
    .orderBy(asc(scheduledContacts.id))
    .all();
}

export function updateTopic(
  db: Queryable,
  topicId: number,
  changes: {
    status?: (typeof topicStatuses)[number];
    dueAt?: string;
    attempts?: number;
    lastAttemptAt?: string;
    lastError?: string | null;
    payload?: unknown;
  },
): void {
  db.update(scheduledContacts)
    .set(changes)
    .where(eq(scheduledContacts.id, topicId))
    .run();
}

/**
 * Takes a due pending topic by pushing its due time to `until`, so nobody
 * else picks it up meanwhile. False if it's no longer pending or no longer
 * due, meaning someone else already took it.
 */
export function claimTopic(
  db: Queryable,
  topicId: number,
  now: Date,
  until: Date,
): boolean {
  const claimed = db
    .update(scheduledContacts)
    .set({ dueAt: until.toISOString() })
    .where(
      and(
        eq(scheduledContacts.id, topicId),
        eq(scheduledContacts.status, "pending"),
        lte(scheduledContacts.dueAt, now.toISOString()),
      ),
    )
    .returning({ id: scheduledContacts.id })
    .all();
  return claimed.length > 0;
}

/** Who to contact and the rules that apply, for one participant. */
export function findContactTarget(db: Queryable, participantId: number) {
  return db
    .select({
      phone: people.phone,
      language: people.language,
      eventName: events.name,
      eventStatus: events.status,
      eventDate: events.eventDate,
      giftDeadline: events.giftDeadline,
      location: events.location,
      quietHoursStart: participants.quietHoursStart,
      quietHoursEnd: participants.quietHoursEnd,
      onboardedAt: participants.onboardedAt,
      surpriseMeAt: participants.surpriseMeAt,
      recipientSeenItemId: participants.recipientSeenItemId,
      contactPreference: participants.contactPreference,
    })
    .from(participants)
    .innerJoin(people, eq(people.id, participants.personId))
    .innerJoin(events, eq(events.id, participants.eventId))
    .where(eq(participants.id, participantId))
    .get();
}

/** Outbound calls started since `since`, for one participant or everyone. */
export function countOutboundCalls(
  db: Queryable,
  since: Date,
  participantId?: number,
): number {
  return (
    db
      .select({ n: count() })
      .from(calls)
      .where(
        and(
          eq(calls.direction, "outbound"),
          gte(calls.createdAt, since.toISOString()),
          participantId === undefined
            ? undefined
            : eq(calls.participantId, participantId),
        ),
      )
      .get()?.n ?? 0
  );
}

/**
 * Calls, either way, that may still be on the line: started since `since`
 * and not yet closed by their post-call webhook. Each one holds an ElevenLabs
 * concurrency slot.
 */
export function countLiveCalls(db: Queryable, since: Date): number {
  return (
    db
      .select({ n: count() })
      .from(calls)
      .where(
        and(
          inArray(calls.status, ["initiated", "in_progress"]),
          gte(calls.startedAt, since.toISOString()),
        ),
      )
      .get()?.n ?? 0
  );
}

/**
 * True if they talked with Santa on a call, either way, started at or after
 * `since`. Post-call extraction marks a call `completed` only when they
 * themself spoke, not a screener or voicemail.
 */
export function hasTalkedOnCallSince(
  db: Queryable,
  participantId: number,
  since: string,
): boolean {
  const row = db
    .select({ id: calls.id })
    .from(calls)
    .where(
      and(
        eq(calls.participantId, participantId),
        eq(calls.status, "completed"),
        gte(calls.createdAt, since),
      ),
    )
    .get();
  return row !== undefined;
}

/** When Santa last called this participant, if ever. */
export function findLastOutboundCallAt(
  db: Queryable,
  participantId: number,
): string | undefined {
  return (
    db
      .select({ at: max(calls.createdAt) })
      .from(calls)
      .where(
        and(
          eq(calls.direction, "outbound"),
          eq(calls.participantId, participantId),
        ),
      )
      .get()?.at ?? undefined
  );
}

export function insertOutboundCall(
  db: Queryable,
  input: {
    participantId: number;
    conversationId: string;
    callSid: string;
    scheduledContactId: number;
    /** The newest recipient item in the call's context. */
    recipientSeenItemId: number | undefined;
    now: Date;
  },
): void {
  db.insert(calls)
    .values({
      participantId: input.participantId,
      direction: "outbound",
      elevenlabsConversationId: input.conversationId,
      twilioCallSid: input.callSid,
      scheduledContactId: input.scheduledContactId,
      recipientSeenItemId: input.recipientSeenItemId ?? null,
      startedAt: input.now.toISOString(),
      // Stamped by the scheduler, so the daily caps use the same clock.
      createdAt: input.now.toISOString(),
    })
    .onConflictDoNothing()
    .run();
}

/** An event's participants, for queuing their welcomes at Start. */
export function listEventParticipantIds(
  db: Queryable,
  eventId: number,
): number[] {
  return db
    .select({ id: participants.id })
    .from(participants)
    .where(eq(participants.eventId, eventId))
    .all()
    .map((r) => r.id);
}

/** Welcomed participants of active events: the givers whose recipients may add items. */
export function listWelcomedInActiveEvents(db: Queryable): number[] {
  return db
    .select({ id: participants.id })
    .from(participants)
    .innerJoin(events, eq(events.id, participants.eventId))
    .where(
      and(eq(events.status, "active"), isNotNull(participants.onboardedAt)),
    )
    .all()
    .map((r) => r.id);
}

/** Every topic of one kind for a participant, whatever its status. */
export function listTopicsOfKind(
  db: Queryable,
  participantId: number,
  kind: TopicKind,
): Topic[] {
  return db
    .select()
    .from(scheduledContacts)
    .where(
      and(
        eq(scheduledContacts.participantId, participantId),
        eq(scheduledContacts.kind, kind),
      ),
    )
    .all();
}

/**
 * Reopens a canceled topic as new, due at `dueAt`: for a date the organizer
 * moved away from and then back to. `created_at` restarts at `now`, so only
 * conversations from here on cover it. Other statuses are left alone.
 */
export function reopenCanceledTopic(
  db: Queryable,
  dedupeKey: string,
  dueAt: Date,
  now: Date,
): void {
  db.update(scheduledContacts)
    .set({
      status: "pending",
      dueAt: dueAt.toISOString(),
      createdAt: now.toISOString(),
      attempts: 0,
      lastAttemptAt: null,
      lastError: null,
    })
    .where(
      and(
        eq(scheduledContacts.dedupeKey, dedupeKey),
        eq(scheduledContacts.status, "canceled"),
      ),
    )
    .run();
}
