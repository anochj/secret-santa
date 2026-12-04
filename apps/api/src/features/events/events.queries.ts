import {
  and,
  count,
  desc,
  eq,
  inArray,
  isNotNull,
  isNull,
  max,
  ne,
  or,
} from "drizzle-orm";
import type { Queryable } from "../../db/client";
import {
  calls,
  type contactPreferences,
  eventOrganizers,
  events,
  exclusions,
  messages,
  pairings,
  participants,
  people,
  scheduledContacts,
  type TopicKind,
  webhookEvents,
  wishlistItems,
} from "../../db/schema";
import { welcomedByText } from "../scheduler/welcome-plan";
import { attentionReasons } from "./attention";

export type EventDetails = {
  name: string;
  eventDate: string | null;
  giftDeadline: string | null;
  location: string | null;
  budgetCents: number | null;
  theme: string | null;
  notes: string | null;
};

/** Events with their participant counts; `ids` limits it to an organizer's own. */
export function listEvents(db: Queryable, ids: number[] | "all") {
  if (ids !== "all" && ids.length === 0) return [];
  return db
    .select({
      id: events.id,
      name: events.name,
      status: events.status,
      participantCount: count(participants.id),
    })
    .from(events)
    .leftJoin(participants, eq(participants.eventId, events.id))
    .where(ids === "all" ? undefined : inArray(events.id, ids))
    .groupBy(events.id)
    .orderBy(desc(events.id))
    .all();
}

export function findEvent(db: Queryable, eventId: number) {
  return db.select().from(events).where(eq(events.id, eventId)).get();
}

export function insertEvent(db: Queryable, name: string): number {
  return db.insert(events).values({ name }).returning().get().id;
}

export function updateEvent(
  db: Queryable,
  eventId: number,
  changes: Partial<EventDetails> & { status?: "archived" },
): void {
  db.update(events).set(changes).where(eq(events.id, eventId)).run();
}

export function listOrganizers(db: Queryable, eventId: number) {
  return db
    .select({ name: people.name, phone: people.phone })
    .from(eventOrganizers)
    .innerJoin(people, eq(people.id, eventOrganizers.personId))
    .where(eq(eventOrganizers.eventId, eventId))
    .all();
}

export function insertOrganizer(
  db: Queryable,
  eventId: number,
  personId: number,
): void {
  db.insert(eventOrganizers)
    .values({ eventId, personId })
    .onConflictDoNothing()
    .run();
}

export function findPersonByPhone(db: Queryable, phone: string) {
  return db.select().from(people).where(eq(people.phone, phone)).get();
}

export function insertPerson(
  db: Queryable,
  input: {
    name: string;
    phone: string;
    pronunciation: string | null;
    language: "en" | "ta";
  },
): number {
  return db.insert(people).values(input).returning().get().id;
}

export function updatePerson(
  db: Queryable,
  personId: number,
  changes: {
    name?: string;
    phone?: string;
    pronunciation?: string | null;
    language?: "en" | "ta";
  },
): void {
  if (Object.keys(changes).length === 0) return;
  db.update(people).set(changes).where(eq(people.id, personId)).run();
}

/** Whether this person is already in a non-archived event other than `eventId`. */
export function inAnotherLiveEvent(
  db: Queryable,
  personId: number,
  eventId: number,
): boolean {
  return (
    db
      .select({ id: participants.id })
      .from(participants)
      .innerJoin(events, eq(events.id, participants.eventId))
      .where(
        and(
          eq(participants.personId, personId),
          ne(events.status, "archived"),
          ne(events.id, eventId),
        ),
      )
      .get() !== undefined
  );
}

export function findParticipantByPerson(
  db: Queryable,
  eventId: number,
  personId: number,
) {
  return db
    .select({ id: participants.id })
    .from(participants)
    .where(
      and(
        eq(participants.eventId, eventId),
        eq(participants.personId, personId),
      ),
    )
    .get();
}

export function insertParticipant(
  db: Queryable,
  eventId: number,
  personId: number,
  contactPreference: (typeof contactPreferences)[number] | null,
): number {
  return db
    .insert(participants)
    .values({ eventId, personId, contactPreference })
    .returning()
    .get().id;
}

export function findParticipantInEvent(
  db: Queryable,
  eventId: number,
  participantId: number,
) {
  return db
    .select({ id: participants.id, personId: participants.personId })
    .from(participants)
    .where(
      and(
        eq(participants.id, participantId),
        eq(participants.eventId, eventId),
      ),
    )
    .get();
}

/**
 * Topics only the person themselves or the organizer can set off. Relays and
 * recipient updates start when someone else acts (their giftee or Santa), so
 * any trace of them on the dashboard would let a participant who is also an
 * organizer or the superadmin act and watch whose row changes.
 */
const OWN_TOPIC_KINDS = [
  "welcome",
  "callback",
  "wishlist_nudge",
  "announcement",
  "deadline_headsup",
  "goodbye",
] as const satisfies TopicKind[];

/** Inbound calls, and Santa's calls for the person's own topics. */
const notTriggeredByOthers = or(
  isNull(calls.scheduledContactId),
  inArray(scheduledContacts.kind, OWN_TOPIC_KINDS),
);

/**
 * One row per participant with what the organizer may see: who they are,
 * and progress counts. No wishlist contents, messages or pairings, and
 * nothing that moves when another participant acts (decision 0001): no
 * last-contact time, and no relay or recipient-update calls or errors.
 */
export function listParticipantProgress(
  db: Queryable,
  eventId: number,
  now: Date,
) {
  const rows = db
    .select({
      id: participants.id,
      name: people.name,
      phone: people.phone,
      pronunciation: people.pronunciation,
      language: people.language,
      contactPreference: participants.contactPreference,
      quietHoursStart: participants.quietHoursStart,
      quietHoursEnd: participants.quietHoursEnd,
      onboardedAt: participants.onboardedAt,
      surpriseMeAt: participants.surpriseMeAt,
    })
    .from(participants)
    .innerJoin(people, eq(people.id, participants.personId))
    .where(eq(participants.eventId, eventId))
    .orderBy(people.name)
    .all();

  return rows.map((row) => {
    const wishlistCount =
      db
        .select({ n: count() })
        .from(wishlistItems)
        .where(
          and(
            eq(wishlistItems.participantId, row.id),
            isNull(wishlistItems.deletedAt),
          ),
        )
        .get()?.n ?? 0;
    const topic = (kind: "welcome" | "wishlist_nudge") =>
      db
        .select({
          attempts: scheduledContacts.attempts,
          status: scheduledContacts.status,
          payload: scheduledContacts.payload,
        })
        .from(scheduledContacts)
        .where(
          and(
            eq(scheduledContacts.participantId, row.id),
            eq(scheduledContacts.kind, kind),
          ),
        )
        .get();
    const welcome = topic("welcome");
    const recentCalls = db
      .select({ at: calls.createdAt, status: calls.status })
      .from(calls)
      .leftJoin(
        scheduledContacts,
        eq(scheduledContacts.id, calls.scheduledContactId),
      )
      .where(
        and(
          eq(calls.participantId, row.id),
          eq(calls.direction, "outbound"),
          notTriggeredByOthers,
        ),
      )
      .orderBy(desc(calls.createdAt))
      .limit(4)
      .all();
    // Their texts and calls where they spoke. A screener's or voicemail's
    // words are stored as theirs, so call turns don't count by themselves.
    const lastText = db
      .select({ at: max(messages.createdAt) })
      .from(messages)
      .where(
        and(
          eq(messages.participantId, row.id),
          eq(messages.sender, "participant"),
          eq(messages.channel, "sms"),
        ),
      )
      .get()?.at;
    const lastTalk = db
      .select({ at: max(calls.createdAt) })
      .from(calls)
      .leftJoin(
        scheduledContacts,
        eq(scheduledContacts.id, calls.scheduledContactId),
      )
      .where(
        and(
          eq(calls.participantId, row.id),
          eq(calls.status, "completed"),
          notTriggeredByOthers,
        ),
      )
      .get()?.at;
    const lastHeardAt =
      [lastText, lastTalk]
        .filter((at): at is string => typeof at === "string")
        .sort()
        .at(-1) ?? null;
    const problem = db
      .select({ error: scheduledContacts.lastError })
      .from(scheduledContacts)
      .where(
        and(
          eq(scheduledContacts.participantId, row.id),
          eq(scheduledContacts.status, "pending"),
          isNotNull(scheduledContacts.lastError),
          inArray(scheduledContacts.kind, OWN_TOPIC_KINDS),
        ),
      )
      .get()?.error;
    const { surpriseMeAt, ...shown } = row;
    return {
      ...shown,
      onboarded: row.onboardedAt !== null,
      wishlistCount,
      welcomeAttempts: welcome?.attempts ?? 0,
      welcomeStatus: welcome?.status ?? null,
      // So the organizer can tell they may never have talked with Santa.
      welcomedByText:
        row.onboardedAt !== null && welcomedByText(welcome?.payload),
      problem: problem ?? null,
      attention: attentionReasons({
        onboarded: row.onboardedAt !== null,
        welcomeStatus: welcome?.status ?? null,
        nudgeStatus: topic("wishlist_nudge")?.status ?? null,
        wishlistCount,
        surpriseMe: surpriseMeAt !== null,
        recentCalls,
        lastHeardAt,
        now,
      }),
    };
  });
}

export function listExclusions(db: Queryable, eventId: number) {
  return db
    .select({ id: exclusions.id, aId: exclusions.aId, bId: exclusions.bId })
    .from(exclusions)
    .where(eq(exclusions.eventId, eventId))
    .all();
}

export function insertExclusion(
  db: Queryable,
  eventId: number,
  a: number,
  b: number,
): void {
  const [aId, bId] = a < b ? [a, b] : [b, a];
  db.insert(exclusions)
    .values({ eventId, aId, bId })
    .onConflictDoNothing()
    .run();
}

export function deleteExclusion(
  db: Queryable,
  eventId: number,
  exclusionId: number,
): boolean {
  return (
    db
      .delete(exclusions)
      .where(
        and(eq(exclusions.id, exclusionId), eq(exclusions.eventId, eventId)),
      )
      .returning({ id: exclusions.id })
      .get() !== undefined
  );
}

/** How many pairs exist: a count only, never who (decision 0012). */
export function countPairings(db: Queryable, eventId: number): number {
  return (
    db
      .select({ n: count() })
      .from(pairings)
      .where(eq(pairings.eventId, eventId))
      .get()?.n ?? 0
  );
}

/**
 * Removes a participant and everything of theirs, before Start only. The
 * caller has already cleared pairings. Order follows the foreign keys.
 */
export function deleteParticipantCascade(
  db: Queryable,
  eventId: number,
  participantId: number,
): void {
  db.delete(messages).where(eq(messages.participantId, participantId)).run();
  db.delete(calls).where(eq(calls.participantId, participantId)).run();
  db.delete(scheduledContacts)
    .where(eq(scheduledContacts.participantId, participantId))
    .run();
  db.delete(wishlistItems)
    .where(eq(wishlistItems.participantId, participantId))
    .run();
  db.delete(exclusions)
    .where(
      and(
        eq(exclusions.eventId, eventId),
        or(
          eq(exclusions.aId, participantId),
          eq(exclusions.bId, participantId),
        ),
      ),
    )
    .run();
  db.delete(participants).where(eq(participants.id, participantId)).run();
}

/** Superadmin only: wishlist contents for an event's participants. */
export function listWishlistsForEvent(db: Queryable, eventId: number) {
  return db
    .select({
      participantId: wishlistItems.participantId,
      description: wishlistItems.description,
      url: wishlistItems.url,
    })
    .from(wishlistItems)
    .innerJoin(participants, eq(participants.id, wishlistItems.participantId))
    .where(
      and(eq(participants.eventId, eventId), isNull(wishlistItems.deletedAt)),
    )
    .orderBy(wishlistItems.id)
    .all();
}

/** Webhooks that failed and wait for a replay, for the superadmin. */
export function countFailedWebhooks(db: Queryable): number {
  return (
    db
      .select({ n: count() })
      .from(webhookEvents)
      .where(
        and(isNull(webhookEvents.processedAt), isNotNull(webhookEvents.error)),
      )
      .get()?.n ?? 0
  );
}
