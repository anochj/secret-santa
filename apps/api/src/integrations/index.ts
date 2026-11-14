import type { Env } from "../env";
import { createElevenLabsVoice } from "./elevenlabs";
import { createOpenAiLlm } from "./openai";
import { safeEqual, verifyElevenLabsSignature } from "./signatures";
import { createTwilioSms, verifyTwilioSignature } from "./twilio";
import type { Integrations } from "./types";

export type * from "./types";

/** Builds the real integrations. Tests use `integrations/fakes` instead. */
export function createIntegrations(env: Env): Integrations {
  return {
    sms: createTwilioSms({
      accountSid: env.TWILIO_ACCOUNT_SID,
      authToken: env.TWILIO_AUTH_TOKEN,
      from: env.TWILIO_PHONE_NUMBER,
    }),
    voice: createElevenLabsVoice({
      apiKey: env.ELEVENLABS_API_KEY,
      agentId: env.ELEVENLABS_AGENT_ID,
      phoneNumberId: env.ELEVENLABS_PHONE_NUMBER_ID,
      dictionaryId: env.ELEVENLABS_PRONUNCIATION_DICTIONARY_ID,
    }),
    llm: createOpenAiLlm({
      apiKey: env.OPENAI_API_KEY,
      models: {
        sms: env.LLM_MODEL_SMS,
        extraction: env.LLM_MODEL_EXTRACTION,
      },
    }),
    verify: {
      twilio: ({ signature, pathAndQuery, params }) =>
        verifyTwilioSignature({
          authToken: env.TWILIO_AUTH_TOKEN,
          signature,
          url: `${env.PUBLIC_BASE_URL}${pathAndQuery}`,
          params,
        }),
      elevenLabsPostCall: ({ signature, rawBody }) =>
        verifyElevenLabsSignature({
          header: signature,
          rawBody,
          secret: env.ELEVENLABS_WEBHOOK_SECRET,
          now: new Date(),
        }),
      elevenLabsCallStart: ({ secret }) =>
        secret !== undefined &&
        safeEqual(secret, env.ELEVENLABS_CALL_START_SECRET),
    },
  };
}
