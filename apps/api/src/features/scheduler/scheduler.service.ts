import type { Db } from "../../db/client";
import type { Sms, Voice } from "../../integrations";
import { announcementPayload } from "../announcements/announcements.service";
import { callKeywords } from "../calls/call-context";
import { buildCallContext } from "../calls/calls.service";
import { renderSantaPrompt } from "../calls/santa-prompt";
import { markRecipientSeen } from "../participants/participants.queries";
import {
  cancelRelayCalls,
  deliverRelaySms,
  relayPayload,
} from "../relay/relay.service";
import { countIncomingSms, insertSms } from "../sms/sms.queries";
import { recordSmsWelcome } from "../sms/sms-tools";
import { listWishlist } from "../wishlist/wishlist.queries";
import { routeChannel } from "./channel";
import { goodbyeTimes, HEADS_UP_CALL_LATEST_MS } from "./countdown";
import { goodbyeSms, headsUpSms, queueCountdown } from "./countdown.service";
import { isQuiet, nextAllowed, type QuietHours } from "./quiet-hours";
import {
  finishRecipientUpdate,
  isRecipientUpdateCovered,
  latestRemoval,
  newRecipientItems,
  queueRecipientUpdates,
  recipientSnapshot,
  recipientUpdateSms,
  removedRecipientItems,
} from "./recipient-update.service";
import {
  countLiveCalls,
  countOutboundCalls,
  findContactTarget,
  findLastOutboundCallAt,
  hasTalkedOnCallSince,
  insertOutboundCall,
  listDueParticipantIds,
  listPendingTopics,
  type Topic,
  updateTopic,
} from "./scheduler.queries";
import {
  nextWelcomeStep,
  WELCOMED_BY_TEXT,
  welcomeStep,
  welcomeStepNow,
} from "./welcome-plan";
import { missedWelcomeSms, welcomeSms } from "./welcome-sms";
import {
  type ContactTarget,
  nudgeDeadline,
  quietOf,
} from "./wishlist-nudge.service";
import {
  type NudgeStep,
  WISHLIST_NUDGE_STEPS,
  wishlistNudgeCutoff,
  wishlistNudgeNext,
  wishlistNudgeStep,
} from "./wishlist-nudge-plan";

export type CallLimits = {
  perPersonPerDay: number;
  perDay: number;
  /** Calls on the line at once, inbound included (decision 0031). */
  live: number;
};

const DAY_MS = 24 * 60 * 60 * 1000;
/** After an integration error, try again without using up a step. */
const RETRY_AFTER_ERROR_MS = 30 * 60 * 1000;
/**
 * A call with no post-call webhook stops counting as live after this, so a
 * lost webhook frees its slot then. The agent's 900-second limit plus room
 * for ringing, and for a long tick: a call's `started_at` is when the tick
 * began, not when it dialled.
 */
const LIVE_CALL_MAX_MS = 20 * 60 * 1000;
/** A person at their daily call cap is looked at again an hour later. */
const CAP_DELAY_MS = 60 * 60 * 1000;
/** How long a finished nudge waits for its last call's transcript. */
const NUDGE_SETTLE_MS = DAY_MS;
/** The least time between two calls Santa decides on (decision 0026). */
const CALL_GAP_MS = 2 * DAY_MS;
const HOUR_MS = 60 * 60 * 1000;
/** How long a heads-up call waits for its outcome before the text. */
const HEADS_UP_SETTLE_MS = 3 * HOUR_MS;

/** Wishlist nudges by text (decision 0026). Never a name. */
export const WISHLIST_NUDGE_SMS =
  "Ho ho ho! Your Secret Santa would love a few gift ideas. Text me one or two whenever you get a chance, or tell me if you'd rather be surprised.";
export const WISHLIST_FOLLOW_UP_SMS =
  'Santa here! Your wishlist is still empty. Text me an idea or two for your Secret Santa, or "surprise me" if you\'d rather not make a list.';

/**
 * One scheduler pass, run every minute. For each person with something due,
 * makes at most one contact that covers all their pending topics, never
 * inside quiet hours and within the call caps.
 */
export async function runSchedulerTick(
  db: Db,
  deps: {
    voice: Voice;
    sms: Sms;
    limits: CallLimits;
    /** The goodbye the day before the event; off unless set (GOODBYE_ENABLED). */
    goodbye?: boolean;
  },
  now: Date,
): Promise<void> {
  queueRecipientUpdates(db, now);
  queueCountdown(db, now, deps.goodbye ?? false);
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
  // A wishlist nudge is answered by an item, "surprise me", or talking with
  // Santa on a call after it was queued (decision 0026).
  const answeredNudge = topics.find(
    (t) =>
      t.kind === "wishlist_nudge" &&
      (target.surpriseMeAt !== null ||
        listWishlist(db, participantId).length > 0 ||
        hasTalkedOnCallSince(db, participantId, t.createdAt)),
  );
  if (answeredNudge) {
    updateTopic(db, answeredNudge.id, { status: "done" });
    topics = topics.filter((t) => t !== answeredNudge);
  }
  // A talk or text since it was queued already told them (decision 0026).
  const coveredUpdate = topics.find(
    (t) =>
      t.kind === "recipient_update" &&
      isRecipientUpdateCovered(
        db,
        participantId,
        t,
        target.recipientSeenItemId,
      ),
  );
  if (coveredUpdate) {
    updateTopic(db, coveredUpdate.id, { status: "done" });
    topics = topics.filter((t) => t !== coveredUpdate);
  }
  // The heads-up is covered by any talk or text since it was queued; the
  // goodbye, by talking on a call since its own call (decision 0026).
  const giftDeadline = target.giftDeadline
    ? new Date(target.giftDeadline)
    : null;
  const goodbye = target.eventDate
    ? goodbyeTimes(new Date(target.eventDate))
    : null;
  for (const t of topics) {
    const heard =
      (t.kind === "deadline_headsup" &&
        (hasTalkedOnCallSince(db, participantId, t.createdAt) ||
          countIncomingSms(db, new Date(t.createdAt), participantId) > 0)) ||
      (t.kind === "goodbye" &&
        t.lastAttemptAt !== null &&
        hasTalkedOnCallSince(db, participantId, t.lastAttemptAt));
    // Too late to matter: past the deadline, or the event has begun.
    const stale =
      (t.kind === "deadline_headsup" &&
        (!giftDeadline || now >= giftDeadline)) ||
      (t.kind === "goodbye" && (!goodbye || now >= goodbye.endsAt));
    if (heard || stale) {
      updateTopic(db, t.id, { status: heard ? "done" : "canceled" });
    }
    // A relay call is routed again (decision 0026): if they've switched to
    // texts since it was queued, the text they already got is enough.
    if (
      relayChannel(t) === "call" &&
      routeChannel({
        preference: target.contactPreference,
        priority: t.urgency,
        textsOnly: false,
      }) === "sms"
    ) {
      updateTopic(db, t.id, { status: "canceled" });
    }
  }
  topics = listPendingTopics(db, participantId);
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

  // Relay texts, announcements and call confirmations go out first; they
  // don't wait for a call.
  for (const t of due.filter((t) => relayChannel(t) === "sms")) {
    await deliverRelaySms(db, deps.sms, t, now);
  }
  for (const t of due) {
    if (t.kind === "announcement" || t.kind === "confirmation") {
      await deliverVerbatim(db, deps.sms, t, target.phone, now);
    }
  }

  const pendingWelcome = topics.find((t) => t.kind === "welcome");
  const welcomeIndex = pendingWelcome
    ? welcomeStepNow(pendingWelcome.attempts, now, cutoff)
    : 0;
  const welcomeAction = pendingWelcome ? welcomeStep(welcomeIndex) : undefined;
  let pendingNudge = topics.find((t) => t.kind === "wishlist_nudge");
  let nudgeStep: NudgeStep | undefined;
  if (pendingNudge && due.includes(pendingNudge)) {
    nudgeStep = nudgeStepNow(pendingNudge, target, now);
    if (!nudgeStep) {
      updateTopic(db, pendingNudge.id, { status: "exhausted" });
      pendingNudge = undefined;
    }
  }
  const nudgeChannel =
    pendingNudge && nudgeStep?.channel === "call"
      ? routeChannel({
          preference: target.contactPreference,
          priority: pendingNudge.urgency,
          textsOnly: false,
        })
      : nudgeStep?.channel;

  const pendingUpdate = topics.find((t) => t.kind === "recipient_update");
  const updateChannel =
    pendingUpdate && due.includes(pendingUpdate)
      ? routeChannel({
          preference: target.contactPreference,
          priority: pendingUpdate.urgency,
          textsOnly: false,
        })
      : undefined;

  // Both use the router at medium: call people get a call (and a text if
  // they miss it), texters a text. A late heads-up or goodbye is a text.
  const routed = routeChannel({
    preference: target.contactPreference,
    priority: "medium",
    textsOnly: false,
  });
  const pendingHeadsUp = topics.find((t) => t.kind === "deadline_headsup");
  const headsUpChannel =
    pendingHeadsUp && due.includes(pendingHeadsUp)
      ? pendingHeadsUp.attempts === 0 &&
        giftDeadline !== null &&
        giftDeadline.getTime() - now.getTime() > HEADS_UP_CALL_LATEST_MS
        ? routed
        : "sms"
      : undefined;
  const pendingGoodbye = topics.find((t) => t.kind === "goodbye");
  const goodbyeChannel =
    pendingGoodbye && due.includes(pendingGoodbye)
      ? pendingGoodbye.attempts === 0 && goodbye && now < goodbye.missedAt
        ? routed
        : "sms"
      : undefined;

  let callTopics = due.filter(
    (t) =>
      t.kind === "callback" ||
      relayChannel(t) === "call" ||
      (t === pendingWelcome && welcomeAction?.action === "call") ||
      (t === pendingNudge && nudgeChannel === "call") ||
      (t === pendingUpdate && updateChannel === "call") ||
      (t === pendingHeadsUp && headsUpChannel === "call") ||
      (t === pendingGoodbye && goodbyeChannel === "call"),
  );

  // Relays reach someone not yet welcomed by text only (they were texted
  // already). Once the welcome is exhausted the organizer reaches out
  // instead (decision 0026); before that, a relay call would also count as a
  // welcome try, which the organizer sees, so it would tell a participant
  // who organizes whom their message went to (decision 0001).
  if (!target.onboardedAt) {
    for (const t of callTopics) {
      if (relayChannel(t) === "call") {
        updateTopic(db, t.id, { status: "canceled" });
      }
    }
    callTopics = callTopics.filter((t) => relayChannel(t) !== "call");
  }

  // Santa leaves two days between calls it decides on (decision 0026).
  // Callbacks, welcome retries and urgent relays don't wait.
  const last =
    callTopics.length > 0 ? findLastOutboundCallAt(db, participantId) : null;
  const gapEnds = last ? new Date(Date.parse(last) + CALL_GAP_MS) : null;
  const inGap = gapEnds !== null && gapEnds > now;
  if (gapEnds && inGap && !callTopics.some(skipsCallGap)) {
    postpone(db, callTopics, nextAllowed(gapEnds, quiet));
    callTopics = [];
  }
  // The person's own topics that would have called by themselves. A call
  // that only a relay or their recipient's news set off, or let past the
  // gap, stays theirs: the organizer's dashboard leaves it out, so it can't
  // show whom a relay reached (decision 0001).
  const ownReasons = callTopics.filter(
    (t) => !setOffByOthers(t) && (!inGap || skipsCallGap(t)),
  );
  const callReasons = [...ownReasons, ...callTopics.filter(setOffByOthers)];

  if (callTopics.length > 0) {
    const since = new Date(now.getTime() - DAY_MS);
    // At the live or instance cap the call topics stay due for the next
    // tick; at the person's cap they wait an hour. Either way, due texts
    // still go. The live cap spreads a Start's welcomes over several ticks
    // instead of paying ElevenLabs' burst rate (decision 0031).
    const liveSince = new Date(now.getTime() - LIVE_CALL_MAX_MS);
    if (
      countLiveCalls(db, liveSince) >= deps.limits.live ||
      countOutboundCalls(db, since) >= deps.limits.perDay
    ) {
      callTopics = [];
    } else if (
      countOutboundCalls(db, since, participantId) >=
      deps.limits.perPersonPerDay
    ) {
      postpone(
        db,
        callTopics,
        nextAllowed(new Date(now.getTime() + CAP_DELAY_MS), quiet),
      );
      callTopics = [];
    }
  }

  if (callTopics.length > 0) {
    const variables = buildCallContext(db, participantId, {
      direction: "outbound",
      callbackRequested: due.some((t) => t.kind === "callback"),
      // One call covers every pending topic, due or not, while the plan
      // is still running and before the cutoff.
      wishlistNudge:
        pendingNudge !== undefined &&
        nudgeStepNow(pendingNudge, target, now) !== undefined,
      recipientNews: pendingUpdate !== undefined,
      deadlineHeadsUp: pendingHeadsUp?.attempts === 0,
      goodbye: pendingGoodbye !== undefined && due.includes(pendingGoodbye),
    });
    const recipientSeenItemId = recipientSnapshot(db, participantId);
    // The removals this call's context holds; one made while it dials
    // isn't covered by it.
    const removedInCall = latestRemoval(
      removedRecipientItems(db, participantId),
    );
    let started: { conversationId: string; callSid: string };
    try {
      started = await deps.voice.startCall({
        to: target.phone,
        dynamicVariables: variables,
        prompt: renderSantaPrompt(variables),
        language: target.language,
        keywords: callKeywords(variables),
      });
    } catch (error) {
      // Only the topics behind the call. Due texts go out on the next tick.
      failed(db, callReasons, error, now);
      return;
    }

    db.transaction((tx) => {
      insertOutboundCall(tx, {
        participantId,
        ...started,
        // What the call is for: their own topic if one would have called.
        scheduledContactId: (callReasons[0] as Topic).id,
        recipientSeenItemId,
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
      // The call asks about the wishlist, so a due nudge step is covered
      // even if it was a text.
      if (pendingNudge && due.includes(pendingNudge)) {
        advanceNudge(tx, pendingNudge, target, now);
      }
      // Santa brings up the new items: one try, like a relay. If they miss
      // it, the items stay new until they talk (post-call) or text.
      if (pendingUpdate) {
        finishRecipientUpdate(
          tx,
          pendingUpdate,
          recipientSeenItemId ?? 0,
          removedInCall,
        );
      }
      // A heads-up or goodbye on this call waits for its outcome, then
      // texts if they didn't talk.
      if (pendingHeadsUp && due.includes(pendingHeadsUp)) {
        updateTopic(tx, pendingHeadsUp.id, {
          attempts: pendingHeadsUp.attempts + 1,
          lastAttemptAt: now.toISOString(),
          lastError: null,
          dueAt: new Date(now.getTime() + HEADS_UP_SETTLE_MS).toISOString(),
        });
      }
      if (pendingGoodbye && due.includes(pendingGoodbye) && goodbye) {
        const missedAt = new Date(
          Math.max(goodbye.missedAt.getTime(), now.getTime() + HOUR_MS),
        );
        updateTopic(tx, pendingGoodbye.id, {
          attempts: pendingGoodbye.attempts + 1,
          lastAttemptAt: now.toISOString(),
          lastError: null,
          dueAt: missedAt.toISOString(),
        });
      }
    });
    return;
  }

  if (pendingUpdate && updateChannel === "sms") {
    const items = newRecipientItems(db, participantId);
    const removed = removedRecipientItems(db, participantId);
    const text = recipientUpdateSms(items, removed);
    try {
      await sendText(deps.sms, db, participantId, target.phone, text.body, now);
    } catch (error) {
      failed(db, [pendingUpdate], error, now);
      return;
    }
    db.transaction((tx) => {
      // The whole batch had its one try; only the named items were heard.
      finishRecipientUpdate(
        tx,
        pendingUpdate,
        items.at(-1)?.id ?? 0,
        latestRemoval(removed),
      );
      const lastNamed = text.named.at(-1);
      if (lastNamed || removed.length > 0) {
        markRecipientSeen(tx, participantId, lastNamed?.id ?? 0, now);
      }
    });
  }

  if (pendingHeadsUp && headsUpChannel === "sms" && giftDeadline) {
    await textOnce(
      db,
      deps.sms,
      pendingHeadsUp,
      target.phone,
      headsUpSms(target.eventName, giftDeadline),
      now,
    );
  }
  if (pendingGoodbye && goodbyeChannel === "sms") {
    await textOnce(
      db,
      deps.sms,
      pendingGoodbye,
      target.phone,
      goodbyeSms(target.eventName, target.location),
      now,
    );
  }

  if (pendingNudge && nudgeStep && nudgeChannel === "sms") {
    // Texts aren't missed like calls, so a text-only person gets one
    // follow-up in place of the call retries.
    if (nudgeStep.channel === "call" && pendingNudge.attempts >= 2) {
      updateTopic(db, pendingNudge.id, { status: "exhausted" });
    } else {
      const body =
        pendingNudge.attempts === 0
          ? WISHLIST_NUDGE_SMS
          : WISHLIST_FOLLOW_UP_SMS;
      try {
        await sendText(deps.sms, db, participantId, target.phone, body, now);
      } catch (error) {
        failed(db, [pendingNudge], error, now);
        return;
      }
      advanceNudge(db, pendingNudge, target, now);
    }
  }

  if (
    pendingWelcome &&
    welcomeAction?.action === "sms" &&
    due.includes(pendingWelcome)
  ) {
    try {
      await textWelcomeStep(
        db,
        deps.sms,
        pendingWelcome,
        welcomeAction.message,
        target,
        now,
      );
    } catch (error) {
      failed(db, [pendingWelcome], error, now);
      return;
    }
    advanceWelcome(db, pendingWelcome, welcomeIndex, now, quiet, cutoff);
  }
  return;
}

/**
 * A welcome step's text (decision 0034). The "you didn't pick up" text is
 * skipped if they talked on the call after all. The welcome text counts as
 * their welcome, like one done by the SMS agent (decision 0026), and covers
 * their recipient's list as it stands. Throws if the send fails.
 */
async function textWelcomeStep(
  db: Db,
  sms: Sms,
  welcome: Topic,
  message: "missed" | "welcome",
  target: ContactTarget,
  now: Date,
): Promise<void> {
  const participantId = welcome.participantId;
  if (message === "missed") {
    const answered =
      welcome.lastAttemptAt !== null &&
      hasTalkedOnCallSince(db, participantId, welcome.lastAttemptAt);
    if (answered) return;
    const body = missedWelcomeSms(target.eventName);
    await sendText(sms, db, participantId, target.phone, body, now);
    return;
  }
  const seen = recipientSnapshot(db, participantId);
  const body = welcomeSms(buildCallContext(db, participantId));
  await sendText(sms, db, participantId, target.phone, body, now);
  recordSmsWelcome(db, participantId, now);
  updateTopic(db, welcome.id, { payload: WELCOMED_BY_TEXT });
  if (seen !== undefined) markRecipientSeen(db, participantId, seen, now);
}

/**
 * A topic's text, word for word. An organizer announcement is logged as the
 * organizer's, so the SMS agent knows who a reply answers (decision 0026); a
 * call confirmation as Santa's. A failed send retries later.
 */
async function deliverVerbatim(
  db: Db,
  sms: Sms,
  topic: Topic,
  to: string,
  now: Date,
): Promise<void> {
  const payload = announcementPayload.safeParse(topic.payload);
  if (!payload.success) {
    updateTopic(db, topic.id, { status: "canceled" });
    return;
  }
  const { body } = payload.data;
  let sid: string;
  try {
    ({ sid } = await sms.send({ to, body }));
  } catch (error) {
    failed(db, [topic], error, now);
    return;
  }
  db.transaction((tx) => {
    insertSms(tx, {
      participantId: topic.participantId,
      sender: topic.kind === "announcement" ? "organizer" : "santa",
      body,
      smsSid: sid,
      now,
    });
    updateTopic(tx, topic.id, {
      status: "done",
      lastAttemptAt: now.toISOString(),
      lastError: null,
    });
  });
}

/** Texts a topic's one message, then closes it; a failed send retries later. */
async function textOnce(
  db: Db,
  sms: Sms,
  topic: Topic,
  to: string,
  body: string,
  now: Date,
): Promise<void> {
  try {
    await sendText(sms, db, topic.participantId, to, body, now);
  } catch (error) {
    failed(db, [topic], error, now);
    return;
  }
  updateTopic(db, topic.id, {
    status: "done",
    attempts: topic.attempts + 1,
    lastAttemptAt: now.toISOString(),
    lastError: null,
  });
}

/** Texts the participant and logs it as Santa's. Throws if the send fails. */
async function sendText(
  sms: Sms,
  db: Db,
  participantId: number,
  to: string,
  body: string,
  now: Date,
): Promise<void> {
  const { sid } = await sms.send({ to, body });
  insertSms(db, { participantId, sender: "santa", body, smsSid: sid, now });
}

/** The nudge step to take now; undefined once the plan or the time is up. */
function nudgeStepNow(
  nudge: Topic,
  target: ContactTarget,
  now: Date,
): NudgeStep | undefined {
  if (!target.onboardedAt) return undefined;
  const onboardedAt = new Date(target.onboardedAt);
  const deadline = nudgeDeadline(target);
  // A step held past the cutoff by the call gap, caps or retries is dropped.
  if (now > wishlistNudgeCutoff(onboardedAt, deadline)) return undefined;
  return wishlistNudgeStep(
    nudge.attempts,
    onboardedAt,
    deadline,
    quietOf(target),
  );
}

/**
 * Moves a nudge to its next step. After the last one it stays pending a day
 * longer, so a call they answer is seen (the transcript comes later) and the
 * nudge ends done rather than exhausted.
 */
function advanceNudge(
  db: Parameters<typeof updateTopic>[0],
  nudge: Topic,
  target: ContactTarget,
  now: Date,
): void {
  const attempts = nudge.attempts + 1;
  const next = target.onboardedAt
    ? wishlistNudgeNext(
        attempts,
        new Date(target.onboardedAt),
        nudgeDeadline(target),
        quietOf(target),
        now,
      )
    : undefined;
  updateTopic(db, nudge.id, {
    // Past the plan, so the next look can only settle it.
    attempts: next ? attempts : WISHLIST_NUDGE_STEPS,
    lastAttemptAt: now.toISOString(),
    lastError: null,
    dueAt: (
      next?.dueAt ?? new Date(now.getTime() + NUDGE_SETTLE_MS)
    ).toISOString(),
  });
}

/**
 * Moves a welcome to its next step, or marks it done after the last, which
 * is the welcome by text (decision 0034).
 */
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
      : { status: "done" as const }),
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

/** Topics another participant's action set off. */
function setOffByOthers(topic: Topic): boolean {
  return topic.kind === "relay" || topic.kind === "recipient_update";
}

/** Calls the person asked for, or that can't wait, ignore the call gap. */
function skipsCallGap(topic: Topic): boolean {
  return (
    topic.kind === "callback" ||
    topic.kind === "welcome" ||
    topic.kind === "goodbye" ||
    (relayChannel(topic) === "call" && topic.urgency === "high")
  );
}

function relayChannel(topic: Topic): "sms" | "call" | undefined {
  if (topic.kind !== "relay") return undefined;
  return relayPayload.safeParse(topic.payload).data?.channel;
}
