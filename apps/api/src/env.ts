import { z } from "zod";

const secret = z.string().min(1);

const envSchema = z.object({
  PORT: z.coerce.number().int().positive().default(3000),
  // Relative paths resolve against the working directory, which is apps/api
  // when started through `bun run`.
  DATABASE_PATH: z.string().min(1),
  // The public URL: the Railway domain, or the tunnel locally (decisions 0019,
  // 0030). Twilio signatures are checked against it, not the request's own
  // URL. Trailing slash dropped so paths join cleanly.
  PUBLIC_BASE_URL: z.url().transform((url) => url.replace(/\/+$/, "")),

  TWILIO_ACCOUNT_SID: z.string().startsWith("AC"),
  TWILIO_AUTH_TOKEN: secret,
  TWILIO_PHONE_NUMBER: z.string().regex(/^\+[1-9]\d{6,14}$/, "E.164"),

  ELEVENLABS_API_KEY: secret,
  ELEVENLABS_AGENT_ID: secret,
  // The Twilio number as imported into ElevenLabs, for outbound calls.
  ELEVENLABS_PHONE_NUMBER_ID: secret,
  // HMAC secret for post-call webhooks.
  ELEVENLABS_WEBHOOK_SECRET: secret,
  // Sent by ElevenLabs as a custom header on the call-start webhook.
  ELEVENLABS_CALL_START_SECRET: secret,
  // Santa's one pronunciation dictionary, created once by hand; the API
  // rewrites its rules when people change (decision 0027).
  ELEVENLABS_PRONUNCIATION_DICTIONARY_ID: secret,

  OPENAI_API_KEY: secret,
  // One model per job, so swapping is config (decision 0017).
  LLM_MODEL_SMS: z.string().min(1).default("gpt-6.1-terra"),
  LLM_MODEL_EXTRACTION: z.string().min(1).default("gpt-6-luna"),

  // SMS agent replies per rolling 24 hours (decision 0020).
  SMS_REPLIES_PER_PERSON_PER_DAY: z.coerce
    .number()
    .int()
    .positive()
    .default(200),
  SMS_REPLIES_PER_DAY: z.coerce.number().int().positive().default(2000),
  // Outbound calls per rolling 24 hours (decision 0020).
  CALLS_PER_PERSON_PER_DAY: z.coerce.number().int().positive().default(5),
  CALLS_PER_DAY: z.coerce.number().int().positive().default(300),
  // Calls on the line at once, inbound included (decision 0031). Below the
  // ElevenLabs plan's concurrency (Creator: 10), so callbacks have room.
  LIVE_CALLS: z.coerce.number().int().positive().default(8),
  // The goodbye call or text the day before the event (decision 0026). Off
  // unless set.
  GOODBYE_ENABLED: z.stringbool().default(false),
  // Login codes per phone (decision 0020).
  LOGIN_CODES_PER_HOUR: z.coerce.number().int().positive().default(5),
  LOGIN_CODES_PER_DAY: z.coerce.number().int().positive().default(20),

  // Sim mode (decision 0025): texts and calls to 555-01xx numbers stay in
  // memory, and a second server on 127.0.0.1:SIM_PORT lets the sim CLI play
  // those fake participants. Never on while a real event is live.
  SIM_MODE: z.stringbool().default(false),
  SIM_PORT: z.coerce.number().int().positive().default(3001),
});

export type Env = z.infer<typeof envSchema>;

/** Parses env vars and throws a readable error listing every bad variable. */
export function parseEnv(source: Record<string, string | undefined>): Env {
  const result = envSchema.safeParse(source);
  if (!result.success) {
    throw new Error(`Invalid environment:\n${z.prettifyError(result.error)}`);
  }
  return result.data;
}
