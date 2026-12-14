import type { Queryable } from "../../db/client";
import { goodbyeTimes, headsUpPlan } from "./countdown";
import {
  findContactTarget,
  insertTopic,
  listPendingTopics,
  listWelcomedInActiveEvents,
  reopenCanceledTopic,
  updateTopic,
} from "./scheduler.queries";

/**
 * Run each scheduler tick: keeps each welcomed participant's goodbye and
 * deadline heads-up in step with the event's dates (decision 0026). Keys
 * carry the date, so moving it cancels the old topic and queues a new one;
 * moving it back reopens the old one. With the goodbye off, pending goodbyes
 * are canceled and none are queued.
 */
export function queueCountdown(
  db: Queryable,
  now: Date,
  goodbyeOn: boolean,
): void {
  for (const participantId of listWelcomedInActiveEvents(db)) {
    const target = findContactTarget(db, participantId);
    if (!target?.onboardedAt) continue;
    const pending = listPendingTopics(db, participantId);

    const goodbyeKey =
      goodbyeOn && target.eventDate
        ? `goodbye:participant:${participantId}:${target.eventDate}`
        : null;
    const times =
      goodbyeOn && target.eventDate
        ? goodbyeTimes(new Date(target.eventDate))
        : null;
    for (const t of pending) {
      if (t.kind === "goodbye" && t.dedupeKey !== goodbyeKey) {
        updateTopic(db, t.id, { status: "canceled" });
      }
    }
    if (goodbyeKey && times) {
      if (now < times.endsAt) {
        insertTopic(db, {
          participantId,
          kind: "goodbye",
          dedupeKey: goodbyeKey,
          dueAt: times.at,
          urgency: "medium",
          now,
        });
        // A date moved away from and back again.
        reopenCanceledTopic(db, goodbyeKey, times.at, now);
      }
    }

    const plan = headsUpPlan({
      giftDeadline: target.giftDeadline ? new Date(target.giftDeadline) : null,
      goodbyeAt: times?.at ?? null,
      onboardedAt: new Date(target.onboardedAt),
    });
    const headsUpKey = plan
      ? `deadline_headsup:participant:${participantId}:${target.giftDeadline}`
      : null;
    for (const t of pending) {
      if (t.kind === "deadline_headsup" && t.dedupeKey !== headsUpKey) {
        updateTopic(db, t.id, { status: "canceled" });
      }
    }
    if (plan && headsUpKey && now >= plan.queueAt && now < plan.deadline) {
      insertTopic(db, {
        participantId,
        kind: "deadline_headsup",
        dedupeKey: headsUpKey,
        dueAt: plan.dueAt,
        urgency: "low",
        now,
      });
      reopenCanceledTopic(db, headsUpKey, plan.dueAt, now);
    }
  }
}

function spokenDay(date: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Toronto",
    weekday: "long",
    month: "long",
    day: "numeric",
  }).format(date);
}

/** The heads-up by text. Never a name (decision 0014). */
export function headsUpSms(eventName: string, deadline: Date): string {
  return `Santa here! A heads-up: gifts for ${eventName} are due ${spokenDay(deadline)}. Text me if you'd like to see the wishlist of the person you're buying for again.`;
}

/** The goodbye by text, for texters and a missed goodbye call. */
export function goodbyeSms(eventName: string, location: string | null): string {
  const where = location ? ` at ${location}` : "";
  return `Ho ho ho! ${eventName} is tomorrow${where}. I'll still be here before the event, but I had fun being your Santa this year! Have fun tomorrow!`;
}
