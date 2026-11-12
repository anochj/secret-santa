import type { Db } from "../../db/client";
import type { Sms, Voice } from "../../integrations";
import { buildCallContext } from "../calls/calls.service";
import { renderSantaPrompt } from "../calls/santa-prompt";
import {
  cancelRelayCalls,
  deliverRelaySms,
  relayPayload,
} from "../relay/relay.service";
import { insertSms } from "../sms/sms.queries";
import { isQuiet, nextAllowed, type QuietHours } from "./quiet-hours";
import {
  countOutboundCalls,
  findContactTarget,
  findLastOutboundCallAt,
  insertOutboundCall,
  isWelcomeExhausted,
  listDueParticipantIds,
  listPendingTopics,
  type Topic,
  updateTopic,
} from "./scheduler.queries";
import { nextWelcomeStep, welcomeStep, welcomeStepNow } from "./welcome-plan";

export type CallLimits = { perPersonPerDay: number; perDay: number };

const DAY_MS = 24 * 60 * 60 * 1000;
/** After an integration error, try again without using up a step. */
const RETRY_AFTER_ERROR_MS = 30 * 60 * 1000;
/** A person at their daily call cap is looked at again an hour later. */
const CAP_DELAY_MS = 60 * 60 * 1000;
/** The least time between two calls Santa decides on (decision 0026). */
const CALL_GAP_MS = 2 * DAY_MS;

/**
 * Never includes the pairing (decision 0014). Asks to be saved as a contact,
 * since phones screen or silence unsaved numbers (decision 0023).
 */
export function missedWelcomeSms(eventName: string): string {
  return `Ho ho ho! Santa tried calling you about ${eventName}. Call me back on this number whenever you're free! Save it as Santa in your contacts so my calls get through.`;
}
export const FINAL_WELCOME_SMS =
  "Ho ho ho! I couldn't catch you by phone. Call me any time, or text me \"who do I have?\" to find out who you're buying for.";

/**
 * One scheduler pass, run every minute. For each person with something due,
 * makes at most one contact that covers all their pending topics, never
 * inside quiet hours and within the call caps.
 */
export async function runSchedulerTick(
  db: Db,
  deps: { voice: Voice; sms: Sms; limits: CallLimits },
  now: Date,
): Promise<void> {
  // Everyone is looked at, even past the instance call cap: their calls wait,
  // but texts (relays, the missed-welcome SMS) still go out.
  for (const participantId of listDueParticipantIds(db, now)) {
    await contactParticipant(db, deps, participantId, now);
  }
}

async function contactParticipant(
  db: Db,
  deps: { voice: Voice; sms: Sms; limits: CallLimits },
  participantId: number,
  now: Date,
): Promise<void> {
  const target = findContactTarget(db, participantId);
  let topics = listPendingTopics(db, participantId);
  if (!target || target.eventStatus === "archived") {
    for (const t of topics) updateTopic(db, t.id, { status: "canceled" });
    return;
  }

  // A welcome is done once the reveal happened on a call (decision 0020).
  const welcome = topics.find((t) => t.kind === "welcome");
  if (welcome && target.onboardedAt) {
    updateTopic(db, welcome.id, { status: "done" });
    topics = topics.filter((t) => t !== welcome);
  }
  const due = topics.filter((t) => t.dueAt <= now.toISOString());
  if (due.length === 0) return;

  const quiet: QuietHours = {
    start: target.quietHoursStart,
    end: target.quietHoursEnd,
  };
  // The welcome plan stops here (decision 0026).
  const deadline = target.giftDeadline ?? target.eventDate;
  const cutoff = deadline ? new Date(deadline) : null;
  if (isQuiet(now, quiet)) {
    postpone(db, due, nextAllowed(now, quiet));
    return;
  }

  // Relay texts go out first; they don't wait for a call.
  for (const t of due.filter((t) => relayChannel(t) === "sms")) {
    await deliverRelaySms(db, deps.sms, t, now);
  }

  const pendingWelcome = topics.find((t) => t.kind === "welcome");
  const welcomeIndex = pendingWelcome
    ? welcomeStepNow(pendingWelcome.attempts, now, cutoff)
    : 0;
  const welcomeAction = pendingWelcome ? welcomeStep(welcomeIndex) : undefined;
  let callTopics = due.filter(
    (t) =>
      t.kind === "callback" ||
      relayChannel(t) === "call" ||
      (t === pendingWelcome && welcomeAction?.action === "call"),
  );

  // Someone Santa never reached for the welcome gets texts only; the
  // organizer reaches out instead (decision 0026). Relays were texted already.
  if (!target.onboardedAt && isWelcomeExhausted(db, participantId)) {
    for (const t of callTopics) {
      if (relayChannel(t) === "call") {
        updateTopic(db, t.id, { status: "canceled" });
      }
    }
    callTopics = callTopics.filter((t) => relayChannel(t) !== "call");
  }

  // Santa leaves two days between calls it decides on (decision 0026).
  // Callbacks, welcome retries and urgent relays don't wait.
  if (callTopics.length > 0 && !callTopics.some(skipsCallGap)) {
    const last = findLastOutboundCallAt(db, participantId);
    const gapEnds = last && new Date(Date.parse(last) + CALL_GAP_MS);
    if (gapEnds && gapEnds > now) {
      postpone(db, callTopics, nextAllowed(gapEnds, quiet));
      callTopics = [];
    }
  }

  if (callTopics.length > 0) {
    const since = new Date(now.getTime() - DAY_MS);
    // At the instance cap the due topics stay due for the next tick.
    if (countOutboundCalls(db, since) >= deps.limits.perDay) return;
    if (
      countOutboundCalls(db, since, participantId) >=
      deps.limits.perPersonPerDay
    ) {
      postpone(
        db,
        due,
        nextAllowed(new Date(now.getTime() + CAP_DELAY_MS), quiet),
      );
      return;
    }

    const variables = buildCallContext(db, participantId, {
      direction: "outbound",
      callbackRequested: due.some((t) => t.kind === "callback"),
    });
    let started: { conversationId: string; callSid: string };
    try {
      started = await deps.voice.startCall({
        to: target.phone,
        dynamicVariables: variables,
        prompt: renderSantaPrompt(variables),
        ...(target.language === "ta" ? { language: "ta" } : {}),
      });
    } catch (error) {
      failed(db, due, error, now);
      return;
    }

    db.transaction((tx) => {
      insertOutboundCall(tx, {
        participantId,
        ...started,
        scheduledContactId: (due[0] as Topic).id,
        now,
      });
      for (const t of due) {
        if (t.kind === "callback") updateTopic(tx, t.id, { status: "done" });
      }
      // Santa reads out every pending relay on this call.
      cancelRelayCalls(tx, participantId, { status: "done" });
      // The call covers the welcome too, even if a callback triggered it.
      if (pendingWelcome && welcomeAction?.action === "call") {
        advanceWelcome(tx, pendingWelcome, welcomeIndex, now, quiet, cutoff);
      }
    });
    return;
  }

  if (
    pendingWelcome &&
    welcomeAction?.action === "sms" &&
    due.includes(pendingWelcome)
  ) {
    const body =
      welcomeAction.message === "missed"
        ? missedWelcomeSms(target.eventName)
        : FINAL_WELCOME_SMS;
    try {
      const { sid } = await deps.sms.send({ to: target.phone, body });
      insertSms(db, { participantId, sender: "santa", body, smsSid: sid, now });
    } catch (error) {
      failed(db, [pendingWelcome], error, now);
      return;
    }
    advanceWelcome(db, pendingWelcome, welcomeIndex, now, quiet, cutoff);
  }
  return;
}

/** Moves a welcome to its next step, or marks it exhausted after the last. */
function advanceWelcome(
  db: Parameters<typeof updateTopic>[0],
  welcome: Topic,
  /** The step just taken. */
  index: number,
  now: Date,
  quiet: QuietHours,
  cutoff: Date | null,
): void {
  const next = nextWelcomeStep(index + 1, now, quiet, cutoff);
  updateTopic(db, welcome.id, {
    attempts: next?.index ?? index + 1,
    lastAttemptAt: now.toISOString(),
    lastError: null,
    ...(next
      ? { dueAt: next.dueAt.toISOString() }
      : { status: "exhausted" as const }),
  });
}

function postpone(db: Db, topics: Topic[], until: Date): void {
  for (const t of topics) updateTopic(db, t.id, { dueAt: until.toISOString() });
}

function failed(db: Db, topics: Topic[], error: unknown, now: Date): void {
  const message = error instanceof Error ? error.message : String(error);
  const retryAt = new Date(now.getTime() + RETRY_AFTER_ERROR_MS).toISOString();
  for (const t of topics) {
    updateTopic(db, t.id, { dueAt: retryAt, lastError: message });
  }
}

/** Calls the person asked for, or that can't wait, ignore the call gap. */
function skipsCallGap(topic: Topic): boolean {
  return (
    topic.kind === "callback" ||
    topic.kind === "welcome" ||
    (relayChannel(topic) === "call" && topic.urgency === "high")
  );
}

function relayChannel(topic: Topic): "sms" | "call" | undefined {
  if (topic.kind !== "relay") return undefined;
  return relayPayload.safeParse(topic.payload).data?.channel;
}
