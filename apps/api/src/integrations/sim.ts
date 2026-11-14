import type { Sms, Voice } from "./types";

// Sim mode (decision 0025): texts and calls to fake numbers land here instead
// of Twilio or ElevenLabs, so one person can play a whole event. Like the
// other integrations this is a dumb pipe: it records, it decides nothing.

/**
 * North America reserves 555-0100 to 555-0199 in every area code for fiction,
 * so no real phone has one of these numbers.
 */
export function isFakePhone(phone: string): boolean {
  return /^\+1[2-9]\d{2}55501\d{2}$/.test(phone);
}

/** Everything that went to or from a fake phone, oldest first. */
export type SimEntry = { id: string; at: string; phone: string } & (
  | { kind: "sms_in" | "sms_out"; body: string }
  | { kind: "call_ringing"; conversationId: string }
  | {
      kind: "call_turn";
      conversationId: string;
      role: "santa" | "caller";
      text: string;
    }
  | { kind: "call_ended"; conversationId: string; how: "hung_up" | "declined" }
);

export type SimCallTurn = { role: "agent" | "user"; message: string };

/** A call on a fake phone: ringing (outbound, not answered yet) or live. */
export type SimCall = {
  phone: string;
  prompt: string;
  firstMessage: string;
  state: "ringing" | "live";
  turns: SimCallTurn[];
};

/** An entry before `record` stamps it (Omit applied to each union member). */
type Unstamped<E> = E extends unknown ? Omit<E, "id" | "at"> : never;
type NewEntry = Unstamped<SimEntry>;

/** In-memory only: a restart starts a clean log. */
export class SimState {
  log: SimEntry[] = [];
  calls = new Map<string, SimCall>();

  record(entry: NewEntry, now = new Date()): void {
    this.log.push({
      ...entry,
      id: crypto.randomUUID(),
      at: now.toISOString(),
    } as SimEntry);
  }
}

/**
 * Sends to fake numbers into `state` and everything else through the real
 * provider. IDs are random so they never collide with rows kept from an
 * earlier run.
 */
export function withSim(
  real: { sms: Sms; voice: Voice },
  state: SimState,
): { sms: Sms; voice: Voice } {
  return {
    sms: {
      async send(input) {
        if (!isFakePhone(input.to)) return real.sms.send(input);
        state.record({ kind: "sms_out", phone: input.to, body: input.body });
        return { sid: `SMsim${crypto.randomUUID()}` };
      },
    },
    voice: {
      async startCall(input) {
        if (!isFakePhone(input.to)) return real.voice.startCall(input);
        const conversationId = `sim_${crypto.randomUUID()}`;
        state.calls.set(conversationId, {
          phone: input.to,
          prompt: input.prompt,
          firstMessage: String(input.dynamicVariables.first_message ?? ""),
          state: "ringing",
          turns: [],
        });
        state.record({ kind: "call_ringing", phone: input.to, conversationId });
        return { conversationId, callSid: `CAsim${crypto.randomUUID()}` };
      },
      // The dictionary is the real agent's, fake participants or not.
      setPronunciations: (rules) => real.voice.setPronunciations(rules),
    },
  };
}
