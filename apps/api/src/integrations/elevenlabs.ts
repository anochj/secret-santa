import { z } from "zod";
import type { Voice } from "./types";

const OUTBOUND_CALL_URL =
  "https://api.elevenlabs.io/v1/convai/twilio/outbound-call";

// Both IDs are optional in their schema; a call we can't track is useless.
const outboundCallResponse = z.object({
  success: z.boolean(),
  message: z.string(),
  conversation_id: z.string().nullish(),
  callSid: z.string().nullish(),
});

/** Plain fetch: one endpoint doesn't justify the SDK. */
export function createElevenLabsVoice(config: {
  apiKey: string;
  agentId: string;
  phoneNumberId: string;
  fetch?: typeof fetch;
}): Voice {
  const doFetch = config.fetch ?? fetch;
  return {
    async startCall({ to, dynamicVariables, prompt, language }) {
      const response = await doFetch(OUTBOUND_CALL_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "xi-api-key": config.apiKey,
        },
        body: JSON.stringify({
          agent_id: config.agentId,
          agent_phone_number_id: config.phoneNumberId,
          to_number: to,
          conversation_initiation_client_data: {
            dynamic_variables: dynamicVariables,
            conversation_config_override: {
              agent: { prompt: { prompt }, ...(language ? { language } : {}) },
            },
          },
        }),
      });
      const text = await response.text();
      if (!response.ok) {
        throw new Error(
          `ElevenLabs outbound call failed: ${response.status} ${text}`,
        );
      }
      const body = outboundCallResponse.parse(JSON.parse(text));
      if (!body.success || !body.conversation_id || !body.callSid) {
        throw new Error(`ElevenLabs outbound call failed: ${body.message}`);
      }
      return { conversationId: body.conversation_id, callSid: body.callSid };
    },
  };
}
