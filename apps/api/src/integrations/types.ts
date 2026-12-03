import type { z } from "zod";

// Integrations are dumb pipes: no lookups and no rules (decision 0001).
// Nothing here imports an SDK, so callers and fakes don't depend on one.

export interface Sms {
  /** Sends one SMS from the Santa number. Throws if Twilio rejects it. */
  send(input: { to: string; body: string }): Promise<{ sid: string }>;
}

export type DynamicVariables = Record<string, string | number | boolean>;

export interface Voice {
  /**
   * Starts an outbound call through the ElevenLabs agent's Twilio number.
   * The agent needs every variable its prompt uses, so pass a complete set.
   */
  startCall(input: {
    to: string;
    dynamicVariables: DynamicVariables;
    /** Replaces the agent's system prompt (needs the Security tab setting). */
    prompt: string;
    /**
     * Sets the agent's language, which speech-to-text listens for (needs the
     * Security tab setting). Always sent: left to the agent's default, English
     * callers were transcribed in Tamil script.
     */
    language: "en" | "ta";
    /** Words to boost in speech-to-text (needs the Security tab setting). */
    keywords?: string[];
  }): Promise<{ conversationId: string; callSid: string }>;

  /**
   * Replaces every rule in Santa's pronunciation dictionary and points the
   * agent at the new version. An empty list detaches the dictionary.
   */
  setPronunciations(rules: PronunciationRule[]): Promise<void>;
}

/** Santa's voice says `alias` wherever it reads `name`. */
export type PronunciationRule = { name: string; alias: string };

/** Which job is asking, so each job's model comes from env (decision 0017). */
export type LlmJob = "sms" | "extraction";

export type LlmItem =
  | { type: "message"; role: "user" | "assistant"; text: string }
  | { type: "tool_call"; callId: string; name: string; arguments: string }
  | { type: "tool_result"; callId: string; output: string };

export type LlmTool = {
  name: string;
  description: string;
  parameters: z.ZodObject;
};

export type LlmToolCall = { callId: string; name: string; arguments: string };

/** One model turn: either a reply, or tool calls for the caller to run. */
export type LlmTurn = { text: string | null; toolCalls: LlmToolCall[] };

export interface Llm {
  /** Structured output, validated against the schema before it's returned. */
  generateObject<T extends z.ZodObject>(input: {
    job: LlmJob;
    name: string;
    instructions: string;
    input: string;
    schema: T;
  }): Promise<z.infer<T>>;

  /** One tool-calling turn. The caller runs any tools and loops. */
  runTools(input: {
    job: LlmJob;
    instructions: string;
    items: LlmItem[];
    tools: LlmTool[];
  }): Promise<LlmTurn>;
}

export interface WebhookVerifier {
  /**
   * Checks `X-Twilio-Signature`. `pathAndQuery` is joined to PUBLIC_BASE_URL,
   * since behind the tunnel the request's own URL isn't the one Twilio signed.
   */
  twilio(input: {
    signature: string | undefined;
    pathAndQuery: string;
    params: Record<string, string>;
  }): boolean;

  /** Checks the `ElevenLabs-Signature` HMAC on a post-call webhook's raw body. */
  elevenLabsPostCall(input: {
    signature: string | undefined;
    rawBody: string;
  }): boolean;

  /** Checks the shared-secret header ElevenLabs sends on the call-start webhook. */
  elevenLabsCallStart(input: { secret: string | undefined }): boolean;
}

export type Integrations = {
  sms: Sms;
  voice: Voice;
  llm: Llm;
  verify: WebhookVerifier;
};
