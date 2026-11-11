import type { Db } from "../../db/client";
import type { Llm, Sms } from "../../integrations";
import { isFakePhone, type SimState } from "../../integrations/sim";
import { findCurrentParticipantIdByPhone } from "../participants/participants.queries";
import { receiveInboundSms, type SmsLimits } from "../sms/sms.service";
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
