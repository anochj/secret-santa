import { z } from "zod";
import type { Db, Queryable } from "../../db/client";
import { type RelayLine, relayLines } from "../../db/schema";
import type { Sms } from "../../integrations";
import { findParticipantProfile } from "../participants/participants.queries";
import { routeChannel } from "../scheduler/channel";
import { isQuiet, nextAllowed } from "../scheduler/quiet-hours";
import {
  claimTopic,
  findContactTarget,
  insertTopic,
  listPendingTopics,
  type Topic,
  updateTopic,
} from "../scheduler/scheduler.queries";
import { insertSms } from "../sms/sms.queries";
import {
  callDelayMs,
  containsName,
  containsPhone,
  nameTerms,
  RELAY_MAX_CHARS,
  relaySmsText,
  relayUrgency,
  type Urgency,
} from "./relay";
import {
  findPairingAsGiver,
  findPairingAsReceiver,
  findRecentRelay,
  findRelayMessage,
  findSenderNames,
  hasRelaySince,
  insertRelayMessage,
  markRelayDelivered,
} from "./relay.queries";

/** What a relay topic carries. `line` is from the receiver's side. */
export const relayPayload = z.object({
  relayId: z.number(),
  channel: z.enum(["sms", "call"]),
  line: z.enum(relayLines),
});
export type RelayPayload = z.infer<typeof relayPayload>;

export type SendRelayResult =
  | { ok: true; duplicate?: true }
  | {
      ok: false;
      reason: "not_active" | "contains_name" | "contains_phone" | "too_long";
    };

const RETRY_AFTER_ERROR_MS = 30 * 60 * 1000;
/** A "Perfect!" after Santa sent something once made the agent send it again. */
const DUPLICATE_WINDOW_MS = 60 * 60 * 1000;

/**
 * Sends an anonymous message along the sender's own pairing (decision 0021).
 * `to` is the line from the sender's side. Nothing returned or sent says who
 * is on the other end: replying to `my_santa` finds the giver internally and
 * the giver never leaves this function.
 */
export async function sendRelay(
  db: Db,
  sms: Sms,
  input: { from: number; to: RelayLine; body: string; urgency: Urgency },
  now: Date,
): Promise<SendRelayResult> {
  const pairing =
    input.to === "my_giftee"
      ? findPairingAsGiver(db, input.from)
      : findPairingAsReceiver(db, input.from);
  if (!pairing) return { ok: false, reason: "not_active" };

  const names = findSenderNames(db, input.from);
  const body = input.body.trim();
  if (
    !body ||
    containsName(
      body,
      nameTerms([names?.name ?? null, names?.pronunciation ?? null]),
    )
  ) {
    return { ok: false, reason: "contains_name" };
  }
  const senderPhone = findContactTarget(db, input.from)?.phone;
  if (senderPhone && containsPhone(body, senderPhone)) {
    return { ok: false, reason: "contains_phone" };
  }
  if (body.length > RELAY_MAX_CHARS) return { ok: false, reason: "too_long" };

  const direction =
    input.to === "my_giftee" ? "giver_to_receiver" : "receiver_to_giver";
  const repeat = findRecentRelay(db, {
    pairingId: pairing.pairingId,
    direction,
    body,
    since: new Date(now.getTime() - DUPLICATE_WINDOW_MS),
  });
  // A repeat only if nothing came back since: "Yes please!" to a new
  // question is a new answer.
  const opposite =
    direction === "giver_to_receiver"
      ? "receiver_to_giver"
      : "giver_to_receiver";
  if (
    repeat &&
    !hasRelaySince(db, {
      pairingId: pairing.pairingId,
      direction: opposite,
      since: repeat.createdAt,
    })
  ) {
    return { ok: true, duplicate: true };
  }

  const receiverId = pairing.otherId;
  const receiver = findContactTarget(db, receiverId);
  if (!receiver) return { ok: false, reason: "not_active" };
  const deadline =
    findParticipantProfile(db, input.from)?.event.giftDeadline ?? null;
  const urgency = relayUrgency(input.urgency, deadline, now);
  // The receiver hears it on the opposite line from the sender's.
  const line: RelayLine = input.to === "my_giftee" ? "my_santa" : "my_giftee";

  const smsTopic = db.transaction((tx) => {
    const relayId = insertRelayMessage(tx, {
      pairingId: pairing.pairingId,
      direction,
      body,
      now,
    });
    // Sending on a line answers whatever was waiting on it.
    cancelRelayCalls(tx, input.from, { line: input.to });

    insertTopic(tx, {
      participantId: receiverId,
      kind: "relay",
      dedupeKey: `relay:${relayId}:sms`,
      dueAt: now,
      urgency,
      payload: { relayId, channel: "sms", line } satisfies RelayPayload,
      now,
    });
    // The router decides, like every topic (decision 0026). The scheduler
    // asks it again when the call comes due, in case their preference changed.
    const wantsCall =
      routeChannel({
        preference: receiver.contactPreference,
        priority: urgency,
        textsOnly: false,
      }) === "call";
    if (wantsCall) {
      insertTopic(tx, {
        participantId: receiverId,
        kind: "relay",
        dedupeKey: `relay:${relayId}:call`,
        dueAt: new Date(now.getTime() + callDelayMs(urgency)),
        urgency,
        payload: { relayId, channel: "call", line } satisfies RelayPayload,
        now,
      });
    }
    return listPendingTopics(tx, receiverId).find(
      (t) => t.dedupeKey === `relay:${relayId}:sms`,
    );
  });

  if (smsTopic) await deliverRelaySms(db, sms, smsTopic, now);
  return { ok: true };
}

/**
 * Texts one relay to its receiver, or holds it until their quiet hours end.
 * Used right after sending and by the scheduler.
 */
export async function deliverRelaySms(
  db: Db,
  sms: Sms,
  topic: Topic,
  now: Date,
): Promise<void> {
  const payload = relayPayload.parse(topic.payload);
  const relay = findRelayMessage(db, payload.relayId);
  const receiver = findContactTarget(db, topic.participantId);
  if (!relay || !receiver) {
    updateTopic(db, topic.id, { status: "canceled" });
    return;
  }
  const quiet = {
    start: receiver.quietHoursStart,
    end: receiver.quietHoursEnd,
  };
  if (isQuiet(now, quiet)) {
    updateTopic(db, topic.id, { dueAt: nextAllowed(now, quiet).toISOString() });
    return;
  }

  // Sending right after it's queued can overlap a scheduler tick, which
  // sees the same due topic; whichever claims it first sends it. If the
  // process dies mid-send, it goes out again once the claim runs out.
  const retryAt = new Date(now.getTime() + RETRY_AFTER_ERROR_MS);
  if (!claimTopic(db, topic.id, now, retryAt)) return;

  const body = relaySmsText(payload.line, relay.body);
  try {
    const { sid } = await sms.send({ to: receiver.phone, body });
    db.transaction((tx) => {
      insertSms(tx, {
        participantId: topic.participantId,
        sender: "santa",
        body,
        smsSid: sid,
        relayLine: payload.line,
        now,
      });
      markRelayDelivered(tx, relay.id, now);
      updateTopic(tx, topic.id, {
        status: "done",
        lastAttemptAt: now.toISOString(),
        lastError: null,
      });
    });
  } catch (error) {
    updateTopic(db, topic.id, {
      dueAt: retryAt.toISOString(),
      lastError: error instanceof Error ? error.message : String(error),
    });
  }
}

/** Pending relay calls a participant has to hear, oldest first. */
export function pendingRelayCalls(
  db: Queryable,
  participantId: number,
): {
  topic: Topic;
  line: RelayLine;
  body: string;
  deliveredAt: string | null;
}[] {
  return listPendingTopics(db, participantId).flatMap((topic) => {
    if (topic.kind !== "relay") return [];
    const payload = relayPayload.safeParse(topic.payload);
    if (!payload.success || payload.data.channel !== "call") return [];
    const relay = findRelayMessage(db, payload.data.relayId);
    return relay
      ? [
          {
            topic,
            line: payload.data.line,
            body: relay.body,
            deliveredAt: relay.deliveredAt,
          },
        ]
      : [];
  });
}

/**
 * Closes pending relay calls: with `line`, the ones they've just answered;
 * with `queuedBy`, only those queued by then (the ones a call's context
 * included); with `deliveredBy`, only those whose text reached them by then;
 * otherwise all of them.
 */
export function cancelRelayCalls(
  db: Queryable,
  participantId: number,
  options: {
    line?: RelayLine;
    queuedBy?: string;
    deliveredBy?: string;
    status?: "done" | "canceled";
  } = {},
): void {
  for (const pending of pendingRelayCalls(db, participantId)) {
    if (options.line !== undefined && pending.line !== options.line) continue;
    if (
      options.queuedBy !== undefined &&
      pending.topic.createdAt > options.queuedBy
    ) {
      continue;
    }
    if (
      options.deliveredBy !== undefined &&
      (pending.deliveredAt === null ||
        pending.deliveredAt > options.deliveredBy)
    ) {
      continue;
    }
    updateTopic(db, pending.topic.id, { status: options.status ?? "canceled" });
  }
}
