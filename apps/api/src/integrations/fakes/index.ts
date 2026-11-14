import type { z } from "zod";
import type {
  DynamicVariables,
  Integrations,
  Llm,
  LlmItem,
  LlmJob,
  LlmTool,
  LlmTurn,
  PronunciationRule,
  Sms,
  Voice,
  WebhookVerifier,
} from "../types";

/** Records every SMS. Set `failNext` to make the next send throw. */
export class FakeSms implements Sms {
  sent: { to: string; body: string; sid: string }[] = [];
  failNext: Error | null = null;

  async send(input: { to: string; body: string }) {
    if (this.failNext) {
      const error = this.failNext;
      this.failNext = null;
      throw error;
    }
    const sid = `SM${String(this.sent.length + 1).padStart(32, "0")}`;
    this.sent.push({ ...input, sid });
    return { sid };
  }
}

/**
 * Records every outbound call and pronunciation sync. Set `failNext` to make
 * the next one throw.
 */
export class FakeVoice implements Voice {
  calls: {
    to: string;
    dynamicVariables: DynamicVariables;
    prompt: string;
    language?: string;
    keywords?: string[];
    conversationId: string;
    callSid: string;
  }[] = [];
  failNext: Error | null = null;

  async startCall(input: {
    to: string;
    dynamicVariables: DynamicVariables;
    prompt: string;
    language?: string;
    keywords?: string[];
  }) {
    if (this.failNext) {
      const error = this.failNext;
      this.failNext = null;
      throw error;
    }
    const n = this.calls.length + 1;
    const ids = { conversationId: `conv_${n}`, callSid: `CA${n}` };
    this.calls.push({ ...input, ...ids });
    return ids;
  }

  /** Each sync's full rule list, oldest first. */
  pronunciations: PronunciationRule[][] = [];

  async setPronunciations(rules: PronunciationRule[]) {
    if (this.failNext) {
      const error = this.failNext;
      this.failNext = null;
      throw error;
    }
    this.pronunciations.push(rules);
  }
}

/**
 * Returns scripted responses in order and records each request. Objects are
 * parsed with the caller's schema, so a bad script fails like a bad model.
 */
export class FakeLlm implements Llm {
  objects: unknown[] = [];
  turns: LlmTurn[] = [];
  objectRequests: {
    job: LlmJob;
    name: string;
    instructions: string;
    input: string;
  }[] = [];
  turnRequests: {
    job: LlmJob;
    instructions: string;
    items: LlmItem[];
    tools: LlmTool[];
  }[] = [];

  async generateObject<T extends z.ZodObject>(input: {
    job: LlmJob;
    name: string;
    instructions: string;
    input: string;
    schema: T;
  }) {
    const { schema, ...request } = input;
    this.objectRequests.push(request);
    if (this.objects.length === 0)
      throw new Error("FakeLlm: no object scripted");
    return schema.parse(this.objects.shift()) as z.infer<T>;
  }

  async runTools(input: {
    job: LlmJob;
    instructions: string;
    items: LlmItem[];
    tools: LlmTool[];
  }) {
    this.turnRequests.push({ ...input, items: [...input.items] });
    const turn = this.turns.shift();
    if (!turn) throw new Error("FakeLlm: no turn scripted");
    return turn;
  }
}

/** Accepts or rejects every webhook, by mode. */
export function fakeVerifier(mode: "valid" | "invalid"): WebhookVerifier {
  const ok = () => mode === "valid";
  return { twilio: ok, elevenLabsPostCall: ok, elevenLabsCallStart: ok };
}

export type FakeIntegrations = Integrations & {
  sms: FakeSms;
  voice: FakeVoice;
  llm: FakeLlm;
};

export function createFakeIntegrations(
  verify: "valid" | "invalid" = "valid",
): FakeIntegrations {
  return {
    sms: new FakeSms(),
    voice: new FakeVoice(),
    llm: new FakeLlm(),
    verify: fakeVerifier(verify),
  };
}
