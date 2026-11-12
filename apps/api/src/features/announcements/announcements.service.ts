import { z } from "zod";
import type { Db } from "../../db/client";
import { findEvent } from "../events/events.queries";
import {
  insertTopic,
  listEventParticipantIds,
} from "../scheduler/scheduler.queries";

/** Longest announcement, so the text stays a few SMS segments. */
export const ANNOUNCEMENT_MAX_LENGTH = 600;

export const announcementPayload = z.object({ body: z.string() });

/**
 * The organizer's words exactly, marked as theirs so nobody takes them for
 * Santa's, and one-way (decision 0026).
 */
export function announcementSms(body: string): string {
  return `From your organizer: ${body}`;
}

export type AnnouncementResult =
  | { ok: true; queued: number }
  | { ok: false; status: 400 | 404 | 409; message: string };

/**
 * Queues an organizer's announcement for everyone in the event, or one
 * person. Each goes out as a text on the next scheduler tick, held for that
 * person's quiet hours. Only once the event has started, since Santa hasn't
 * introduced itself before then.
 */
export function queueAnnouncement(
  db: Db,
  eventId: number,
  input: { body: string; participantId: number | null },
  now: Date,
): AnnouncementResult {
  const event = findEvent(db, eventId);
  if (!event) return { ok: false, status: 404, message: "Event not found." };
  if (event.status !== "active") {
    return {
      ok: false,
      status: 409,
      message: "Announcements go out once the event has started.",
    };
  }
  const body = input.body.trim();
  if (!body || body.length > ANNOUNCEMENT_MAX_LENGTH) {
    return {
      ok: false,
      status: 400,
      message: `Write a message of up to ${ANNOUNCEMENT_MAX_LENGTH} characters.`,
    };
  }
  const everyone = listEventParticipantIds(db, eventId);
  const to =
    input.participantId === null
      ? everyone
      : everyone.filter((id) => id === input.participantId);
  if (to.length === 0) {
    return { ok: false, status: 404, message: "Participant not found." };
  }

  const id = crypto.randomUUID();
  db.transaction((tx) => {
    for (const participantId of to) {
      insertTopic(tx, {
        participantId,
        kind: "announcement",
        dedupeKey: `announcement:${id}:participant:${participantId}`,
        dueAt: now,
        payload: { body },
        now,
      });
    }
  });
  return { ok: true, queued: to.length };
}
