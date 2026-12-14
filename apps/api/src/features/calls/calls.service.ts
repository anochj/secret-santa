import { createHash } from "node:crypto";
import { z } from "zod";
import extractionPrompt from "../../agents/prompts/call-extraction.md" with {
  type: "text",
};
import type { Db, Queryable } from "../../db/client";
import type { RelayLine } from "../../db/schema";
import type { Llm, Sms } from "../../integrations";
import { listRecentEntries } from "../conversations/conversations.queries";
import { renderMemory } from "../conversations/memory";
import { findRecipientId } from "../pairing/pairing.queries";
import {
  findCurrentParticipantIdByPhone,
  findName,
  findParticipantProfile,
  markRecipientSeen,
  updatePreferences,
  wantsSurprise,
} from "../participants/participants.queries";
import { nameTerms, redactNames } from "../relay/relay";
import { findSenderNames } from "../relay/relay.queries";
import {
  cancelRelayCalls,
  pendingRelayCalls,
  sendRelay,
} from "../relay/relay.service";
import {
  recipientSnapshot,
  removedRecipientItems,
} from "../scheduler/recipient-update.service";
import { insertTopic } from "../scheduler/scheduler.queries";
import { queueWishlistNudge } from "../scheduler/wishlist-nudge.service";
import {
  markWebhookFailed,
  markWebhookProcessed,
  saveWebhook,
} from "../webhooks/webhooks.queries";
import {
  addWishlistItems,
  listWishlist,
  removeWishlistItems,
} from "../wishlist/wishlist.queries";
import {
  buildCallVariables,
  type CallSituation,
  type CallVariables,
  callKeywords,
  unknownCallerVariables,
} from "./call-context";
import {
  countCallMessages,
  findCallByConversationId,
  insertInboundCall,
  insertTranscript,
  updateCall,
} from "./calls.queries";
import { confirmationSms } from "./confirmation";
import {
  buildExtractionInput,
  extractionSchema,
  planExtraction,
} from "./extraction";
import { renderSantaPrompt } from "./santa-prompt";

/**
 * A participant's own call context: their data, and their recipient only
 * once the event is active (decisions 0001, 0012). SMS uses it too and
 * ignores the call fields, hence the inbound default.
 */
export function buildCallContext(
  db: Queryable,
  participantId: number,
  call: CallSituation = { direction: "inbound" },
  /** 0 to 1, picks the opening line. */
  variety = Math.random(),
  /** Texts can carry a link; a call can't read one out, so it only notes it. */
  links: "full" | "noted" = "noted",
): CallVariables {
  const profile = findParticipantProfile(db, participantId);
  if (!profile) return unknownCallerVariables();

  const recipientId = findRecipientId(db, participantId);
  // Nothing is new before the welcome, which reads out the whole list.
  const seen = profile.onboardedAt ? profile.recipientSeenItemId : null;
  const recipientName =
    recipientId === undefined ? undefined : findName(db, recipientId);
  const recipient =
    recipientId !== undefined && recipientName !== undefined
      ? {
          name: recipientName,
          wishlist: listWishlist(db, recipientId).map((item) => ({
            text: describe(item, links),
            isNew: seen !== null && item.id > seen,
          })),
          surpriseMe: wantsSurprise(db, recipientId),
          removed: removedRecipientItems(db, participantId).map(
            (item) => item.description,
          ),
        }
      : null;

  return buildCallVariables({
    profile,
    call,
    variety,
    myWishlist: listWishlist(db, participantId).map((item) =>
      describe(item, links),
    ),
    recipient,
    relayNews: pendingRelayCalls(db, participantId).map((r) => ({
      line: r.line,
      body: r.body,
    })),
    memory: renderMemory(profile.summary, listRecentEntries(db, participantId)),
  });
}

function varietyFrom(conversationId: string): number {
  const hash = createHash("sha256").update(conversationId).digest();
  return hash.readUInt32BE(0) / 2 ** 32;
}

function describe(
  item: { description: string; url: string | null },
  links: "full" | "noted",
) {
  if (!item.url) return item.description;
  return links === "full"
    ? `${item.description} (link: ${item.url})`
    : `${item.description} (link saved)`;
}

const callStartPayload = z.object({
  caller_id: z.string(),
  call_sid: z.string().nullish(),
  conversation_id: z.string(),
});

export type CallStartResponse = {
  type: "conversation_initiation_client_data";
  dynamic_variables: CallVariables;
  conversation_config_override: {
    agent: { prompt: { prompt: string }; language: "en" | "ta" };
    asr?: { keywords: string[] };
  };
};

/**
 * Every call carries the rendered Santa prompt and the caller's language,
 * and known callers get their names as ASR keywords. All three need their
 * Security-tab toggles on. The language is always sent, because
 * speech-to-text listens for it: left to the agent's default, English callers
 * were transcribed in Tamil script.
 */
function callStartResponse(variables: CallVariables): CallStartResponse {
  const keywords = callKeywords(variables);
  return {
    type: "conversation_initiation_client_data",
    dynamic_variables: variables,
    conversation_config_override: {
      agent: {
        prompt: { prompt: renderSantaPrompt(variables) },
        language: variables.language === "Tamil" ? "ta" : "en",
      },
      ...(keywords.length > 0 ? { asr: { keywords } } : {}),
    },
  };
}

/**
 * ElevenLabs' call-start webhook for inbound calls. The caller is resolved
 * from the phone number Twilio reports; an unknown number gets the fixed
 * line and no `calls` row, so it can never resolve to anyone.
 */
export function receiveCallStart(
  db: Db,
  rawBody: string,
  now: Date,
): CallStartResponse {
  const parsed = parseRaw(rawBody, callStartPayload);
  const saved = saveWebhook(db, {
    source: "elevenlabs",
    kind: "call_start",
    externalId: parsed.ok ? parsed.value.conversation_id : parsed.externalId,
    payload: rawBody,
  });
  if (!parsed.ok) {
    markWebhookFailed(db, saved.id, parsed.error);
    throw parsed.error;
  }
  const payload = parsed.value;

  const response = db.transaction((tx): CallStartResponse => {
    const participantId = findCurrentParticipantIdByPhone(
      tx,
      payload.caller_id,
    );
    if (participantId === undefined) {
      return callStartResponse(unknownCallerVariables());
    }
    insertInboundCall(tx, {
      participantId,
      conversationId: payload.conversation_id,
      callSid: payload.call_sid ?? null,
      recipientSeenItemId: recipientSnapshot(tx, participantId),
      now,
    });
    return callStartResponse(
      buildCallContext(
        tx,
        participantId,
        { direction: "inbound" },
        // From the conversation, so a retried webhook gets the same line.
        varietyFrom(payload.conversation_id),
      ),
    );
  });
  markWebhookProcessed(db, saved.id);
  return response;
}

const postCallPayload = z.object({
  type: z.string(),
  data: z.object({
    conversation_id: z.string(),
    /** On `call_initiation_failure`: `busy`, `no-answer` or `unknown`. */
    failure_reason: z.string().nullish(),
    transcript: z
      .array(
        z.object({
          role: z.string(),
          message: z.string().nullish(),
        }),
      )
      .nullish(),
  }),
});

type PostCallPayload = z.infer<typeof postCallPayload>;

/**
 * ElevenLabs' post-call webhook. Saves the raw payload, skips retries, then
 * processes. Failures stay replayable: `processPostCall` is safe to rerun.
 */
export async function receivePostCall(
  db: Db,
  deps: { llm: Llm; sms: Sms },
  rawBody: string,
  now: Date,
): Promise<void> {
  const parsed = parseRaw(rawBody, postCallPayload);
  const saved = saveWebhook(db, {
    source: "elevenlabs",
    // One kind per payload type, so the audio webhook can't shadow the transcript.
    kind: parsed.ok ? `post_call:${parsed.value.type}` : "post_call",
    externalId: parsed.ok
      ? parsed.value.data.conversation_id
      : parsed.externalId,
    payload: rawBody,
  });
  if (saved.duplicate) return;
  if (!parsed.ok) {
    markWebhookFailed(db, saved.id, parsed.error);
    return;
  }
  try {
    await processPostCall(db, deps, parsed.value, now);
    markWebhookProcessed(db, saved.id);
  } catch (error) {
    markWebhookFailed(db, saved.id, error);
  }
}

/**
 * A call Santa placed that never connected: busy, unanswered or failed.
 * Ending it frees its live-call slot at once (decision 0031). A call that
 * already ended is left alone.
 */
function endFailedCall(db: Db, payload: PostCallPayload, now: Date): void {
  const call = findCallByConversationId(db, payload.data.conversation_id);
  if (!call || call.endedAt !== null) return;
  const reason = payload.data.failure_reason;
  updateCall(db, call.id, {
    status:
      reason === "busy"
        ? "busy"
        : reason === "no-answer"
          ? "no_answer"
          : "failed",
    endedAt: now.toISOString(),
  });
}

/**
 * Stores the transcript once, then runs extraction once (a call with a
 * summary is done). Every write goes to the participant on the call row.
 */
export async function processPostCall(
  db: Db,
  deps: { llm: Llm; sms: Sms },
  payload: PostCallPayload,
  now: Date,
): Promise<void> {
  if (payload.type === "call_initiation_failure") {
    endFailedCall(db, payload, now);
    return;
  }
  if (payload.type !== "post_call_transcription") return;
  const call = findCallByConversationId(db, payload.data.conversation_id);
  if (!call) return;

  const turns = (payload.data.transcript ?? []).flatMap((turn) => {
    const body = turn.message?.trim();
    if (!body) return [];
    const sender = turn.role === "agent" ? "santa" : "participant";
    return [{ sender, body } as const];
  });

  db.transaction((tx) => {
    if (countCallMessages(tx, call.id) > 0) return;
    insertTranscript(tx, {
      callId: call.id,
      participantId: call.participantId,
      turns,
    });
    // Extraction decides whether they really spoke; with no turns from
    // their side it was no answer.
    updateCall(tx, call.id, {
      endedAt: now.toISOString(),
      ...(turns.some((t) => t.sender === "participant")
        ? {}
        : { status: "no_answer" as const }),
    });
  });
  if (call.summary !== null) return;

  const profile = findParticipantProfile(db, call.participantId);
  if (!profile) return;
  const wishlist = listWishlist(db, call.participantId);

  const extraction = await deps.llm.generateObject({
    job: "extraction",
    name: "call_extraction",
    instructions: extractionPrompt,
    input: buildExtractionInput({
      now,
      language: profile.language,
      wishlist,
      contactPreference: profile.contactPreference,
      quietHours: `${profile.quietHoursStart} to ${profile.quietHoursEnd}`,
      summary: profile.summary,
      transcript: turns,
    }),
    schema: extractionSchema,
  });

  const plan = db.transaction((tx) => {
    const plan = planExtraction({
      extraction,
      wishlist,
      canReveal: findRecipientId(tx, call.participantId) !== undefined,
      alreadyOnboarded: profile.onboardedAt !== null,
      now,
    });
    addWishlistItems(tx, call.participantId, plan.add);
    removeWishlistItems(tx, call.participantId, plan.removeIds, now);
    updatePreferences(tx, call.participantId, plan.preferences);
    updateCall(tx, call.id, {
      summary: plan.callSummary || "Call with Santa.",
      // A screener or voicemail leaves turns, but isn't them (decision 0026).
      status: plan.answered ? "completed" : "no_answer",
    });
    if (plan.callbackAt) {
      // Quiet hours still win; the scheduler holds it until they end.
      insertTopic(tx, {
        participantId: call.participantId,
        kind: "callback",
        dedupeKey: `callback:call:${call.id}`,
        dueAt: plan.callbackAt,
      });
    }
    // They heard their recipient's list as it was when the call started.
    if (plan.answered && call.recipientSeenItemId !== null) {
      markRecipientSeen(
        tx,
        call.participantId,
        call.recipientSeenItemId,
        new Date(call.startedAt ?? now),
      );
    }
    if (plan.preferences.onboardedAt)
      queueWishlistNudge(tx, call.participantId);
    // Santa read out the relays that were in this call's context: the ones
    // queued by the time the call started, not any that arrived during it.
    if (turns.length > 0 && call.startedAt) {
      cancelRelayCalls(tx, call.participantId, {
        queuedBy: call.startedAt,
        status: "done",
      });
    }
    return plan;
  });

  // Relays go out after the writes, along the caller's own pairing. A call
  // can't be asked to rephrase, so names are redacted rather than rejected.
  const names = findSenderNames(db, call.participantId);
  const terms = nameTerms([names?.name ?? null, names?.pronunciation ?? null]);
  const sent: { to: RelayLine; message: string }[] = [];
  for (const relay of plan.relays) {
    const message = redactNames(relay.message, terms);
    const result = await sendRelay(
      db,
      deps.sms,
      {
        from: call.participantId,
        to: relay.to,
        body: message,
        urgency: relay.urgency,
      },
      now,
    );
    // A repeat of a message already passed on isn't news for the confirmation.
    if (result.ok && !result.duplicate)
      sent.push({ to: relay.to, message: message.trim() });
  }

  // A text listing what Santa wrote down, so they can correct a mistake.
  // The scheduler sends it on its next tick, held for quiet hours.
  // Only for a call they actually took part in, not voicemail or a screener.
  const recipientId =
    plan.textRecipientList && plan.answered
      ? findRecipientId(db, call.participantId)
      : undefined;
  const body = confirmationSms({
    plan,
    removed: wishlist
      .filter((item) => plan.removeIds.includes(item.id))
      .map((item) => item.description),
    relays: sent,
    recipientList:
      recipientId === undefined ? undefined : listWishlist(db, recipientId),
  });
  if (body) {
    insertTopic(db, {
      participantId: call.participantId,
      kind: "confirmation",
      dedupeKey: `confirmation:call:${call.id}`,
      dueAt: now,
      payload: { body },
      now,
    });
  }
}

type Parsed<T> =
  | { ok: true; value: T }
  | { ok: false; error: Error; externalId: string };

/** Unparseable payloads are still saved, keyed by their hash. */
function parseRaw<T>(rawBody: string, schema: z.ZodType<T>): Parsed<T> {
  try {
    return { ok: true, value: schema.parse(JSON.parse(rawBody)) };
  } catch (error) {
    const hash = createHash("sha256").update(rawBody).digest("hex");
    return {
      ok: false,
      error: error instanceof Error ? error : new Error(String(error)),
      externalId: `unparsed:${hash}`,
    };
  }
}
