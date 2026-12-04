import { z } from "zod";
import type { Db } from "../../db/client";
import type { Llm, LlmTool, Sms } from "../../integrations";
import { isFakePhone, type SimState } from "../../integrations/sim";
import { receiveCallStart, receivePostCall } from "../calls/calls.service";
import { findCurrentParticipantIdByPhone } from "../participants/participants.queries";
import { receiveInboundSms, type SmsLimits } from "../sms/sms.service";
import { findWebhookError } from "../webhooks/webhooks.queries";
import { listSimParticipants, makeTopicsDue } from "./sim.queries";

// The fake participants' side of sim mode (decision 0025). Every entry point
// refuses a real number, so the sim can never act as a real person.

type SimFailure = { ok: false; error: string };
export type SimResult<T = object> = ({ ok: true } & T) | SimFailure;

const NOT_FAKE: SimFailure = {
  ok: false,
  error: "Only 555-0100 to 555-0199 numbers can be played in the sim.",
};

/** What the sim CLI shows: fake participants, the log, and open calls. */
export function simSnapshot(db: Db, state: SimState) {
  return {
    participants: listSimParticipants(db).filter((p) => isFakePhone(p.phone)),
    log: state.log,
    calls: [...state.calls].map(([conversationId, call]) => ({
      conversationId,
      phone: call.phone,
      state: call.state,
    })),
  };
}

/** A fake participant texts Santa, through the same path as Twilio's webhook. */
export async function simText(
  db: Db,
  deps: { sms: Sms; llm: Llm; limits: SmsLimits },
  state: SimState,
  input: { from: string; body: string },
  now: Date,
): Promise<SimResult> {
  if (!isFakePhone(input.from)) return NOT_FAKE;
  state.record({ kind: "sms_in", phone: input.from, body: input.body }, now);
  await receiveInboundSms(
    db,
    deps,
    {
      MessageSid: `SMsim${crypto.randomUUID()}`,
      From: input.from,
      Body: input.body,
    },
    now,
  );
  return { ok: true };
}

/**
 * Brings a fake participant's pending topics forward to now, so the next
 * scheduler tick acts on them. Quiet hours and caps still apply.
 */
export function skipWait(
  db: Db,
  phone: string,
  now: Date,
): SimResult<{ topics: number }> {
  if (!isFakePhone(phone)) return NOT_FAKE;
  const participantId = findCurrentParticipantIdByPhone(db, phone);
  if (participantId === undefined) {
    return { ok: false, error: "That number isn't in a current event." };
  }
  return { ok: true, topics: makeTopicsDue(db, participantId, now) };
}

// Calls are text: an OpenAI model plays Santa with the prompt the real call
// would get. Identity still comes only from the conversation ID, as with
// ElevenLabs: inbound calls go through `receiveCallStart`, outbound ones were
// recorded by the scheduler, and hanging up runs the real post-call path.

/** Stands in for ElevenLabs' `end_call` system tool (decision 0015). */
const END_CALL: LlmTool = {
  name: "end_call",
  description:
    "Hang up. Use it once you've said goodbye, or straight away on voicemail.",
  parameters: z.object({}),
};

const NO_CALL: SimFailure = { ok: false, error: "No such call." };

function speak(
  state: SimState,
  conversationId: string,
  role: "agent" | "user",
  message: string,
  now: Date,
): void {
  const call = state.calls.get(conversationId);
  if (!call) return;
  call.turns.push({ role, message });
  state.record(
    {
      kind: "call_turn",
      phone: call.phone,
      conversationId,
      role: role === "agent" ? "santa" : "caller",
      text: message,
    },
    now,
  );
}

/** A fake participant calls Santa, through the same path as ElevenLabs' call-start webhook. */
export function startSimCall(
  db: Db,
  state: SimState,
  phone: string,
  now: Date,
): SimResult<{ conversationId: string }> {
  if (!isFakePhone(phone)) return NOT_FAKE;
  const conversationId = `sim_${crypto.randomUUID()}`;
  const started = receiveCallStart(
    db,
    JSON.stringify({
      caller_id: phone,
      called_number: "sim",
      agent_id: "sim",
      call_sid: null,
      conversation_id: conversationId,
    }),
    now,
  );
  const firstMessage = started.dynamic_variables.first_message;
  state.calls.set(conversationId, {
    phone,
    prompt: started.conversation_config_override.agent.prompt.prompt,
    firstMessage,
    state: "live",
    turns: [],
  });
  speak(state, conversationId, "agent", firstMessage, now);
  return { ok: true, conversationId };
}

/** Picks up one of Santa's calls to a fake participant. */
export function answerSimCall(
  state: SimState,
  conversationId: string,
  now: Date,
): SimResult {
  const call = state.calls.get(conversationId);
  if (call?.state !== "ringing") return NO_CALL;
  call.state = "live";
  speak(state, conversationId, "agent", call.firstMessage, now);
  return { ok: true };
}

/**
 * Lets one of Santa's calls ring out. Like a real call nobody answers, it
 * sends a `call_initiation_failure` through the post-call path, which ends
 * the call and frees its live-call slot (decision 0031). The scheduler
 * retries as usual.
 */
export async function declineSimCall(
  db: Db,
  deps: { llm: Llm; sms: Sms },
  state: SimState,
  conversationId: string,
  now: Date,
): Promise<SimResult> {
  const call = state.calls.get(conversationId);
  if (call?.state !== "ringing") return NO_CALL;
  state.calls.delete(conversationId);
  state.record(
    { kind: "call_ended", phone: call.phone, conversationId, how: "declined" },
    now,
  );
  await receivePostCall(
    db,
    deps,
    JSON.stringify({
      type: "call_initiation_failure",
      data: { conversation_id: conversationId, failure_reason: "no-answer" },
    }),
    now,
  );
  return { ok: true };
}

/** The fake participant says something; Santa answers, and may hang up. */
export async function saySimCall(
  db: Db,
  deps: { llm: Llm; sms: Sms },
  state: SimState,
  input: { conversationId: string; text: string },
  now: Date,
): Promise<SimResult<{ reply: string | null; hungUp: boolean }>> {
  const call = state.calls.get(input.conversationId);
  if (call?.state !== "live") return NO_CALL;
  speak(state, input.conversationId, "user", input.text, now);

  let turn: Awaited<ReturnType<Llm["runTools"]>>;
  try {
    turn = await deps.llm.runTools({
      // The SMS model; the sim has no model of its own.
      job: "sms",
      instructions: call.prompt,
      items: call.turns.map((t) => ({
        type: "message",
        role: t.role === "agent" ? "assistant" : "user",
        text: t.message,
      })),
      tools: [END_CALL],
    });
  } catch (error) {
    // Unsaid, so saying it again doesn't send it twice.
    call.turns.pop();
    return { ok: false, error: `Santa's model failed: ${String(error)}` };
  }
  const reply = turn.text?.trim() || null;
  if (reply) speak(state, input.conversationId, "agent", reply, now);

  const hungUp = turn.toolCalls.some((t) => t.name === END_CALL.name);
  if (hungUp) {
    const ended = await hangUpSimCall(
      db,
      deps,
      state,
      input.conversationId,
      now,
    );
    if (!ended.ok) return ended;
  }
  return { ok: true, reply, hungUp };
}

/** Ends a live call and sends its transcript through the real post-call path. */
export async function hangUpSimCall(
  db: Db,
  deps: { llm: Llm; sms: Sms },
  state: SimState,
  conversationId: string,
  now: Date,
): Promise<SimResult> {
  const call = state.calls.get(conversationId);
  if (call?.state !== "live") return NO_CALL;
  state.calls.delete(conversationId);
  state.record(
    { kind: "call_ended", phone: call.phone, conversationId, how: "hung_up" },
    now,
  );
  await receivePostCall(
    db,
    deps,
    JSON.stringify({
      type: "post_call_transcription",
      data: { conversation_id: conversationId, transcript: call.turns },
    }),
    now,
  );
  // receivePostCall saves a failure on the webhook row rather than throwing,
  // as a real webhook must still get its 200. The sim says so instead. The
  // row stays unprocessed, so it can be replayed like any failed webhook.
  const error = findWebhookError(db, {
    source: "elevenlabs",
    kind: "post_call:post_call_transcription",
    externalId: conversationId,
  });
  if (error) {
    return {
      ok: false,
      error: `The call ended, but post-call processing failed: ${error}`,
    };
  }
  return { ok: true };
}
