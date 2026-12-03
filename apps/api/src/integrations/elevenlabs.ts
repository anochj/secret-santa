import { z } from "zod";
import type { Voice } from "./types";

const API = "https://api.elevenlabs.io/v1";
const OUTBOUND_CALL_URL = `${API}/convai/twilio/outbound-call`;

// Both IDs are optional in their schema; a call we can't track is useless.
const outboundCallResponse = z.object({
  success: z.boolean(),
  message: z.string(),
  conversation_id: z.string().nullish(),
  callSid: z.string().nullish(),
});

const setRulesResponse = z.object({ version_id: z.string() });

// Only the part we change is checked; the rest is sent back untouched.
const agentResponse = z.object({
  conversation_config: z.looseObject({
    tts: z
      .looseObject({
        pronunciation_dictionary_locators: z
          .array(z.looseObject({ pronunciation_dictionary_id: z.string() }))
          .nullish(),
      })
      .nullish(),
  }),
});

/** Plain fetch: a handful of endpoints doesn't justify the SDK. */
export function createElevenLabsVoice(config: {
  apiKey: string;
  agentId: string;
  phoneNumberId: string;
  /** Santa's pronunciation dictionary (decision 0027). */
  dictionaryId: string;
  fetch?: typeof fetch;
}): Voice {
  const doFetch = config.fetch ?? fetch;

  async function request(
    method: "GET" | "POST" | "PATCH",
    path: string,
    body?: unknown,
  ): Promise<unknown> {
    const response = await doFetch(`${API}${path}`, {
      method,
      headers: {
        "Content-Type": "application/json",
        "xi-api-key": config.apiKey,
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    const text = await response.text();
    if (!response.ok) {
      throw new Error(
        `ElevenLabs ${method} ${path} failed: ${response.status} ${text}`,
      );
    }
    return JSON.parse(text);
  }

  return {
    async startCall({ to, dynamicVariables, prompt, language, keywords }) {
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
              ...(keywords?.length ? { asr: { keywords } } : {}),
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

    /**
     * Each rule change makes a new dictionary version, and the agent names
     * the version it uses, so the agent is re-pointed every time. The docs
     * don't say whether PATCH merges, so the agent's whole config is read
     * and sent back with only the locators changed.
     */
    async setPronunciations(rules) {
      const id = config.dictionaryId;
      let locator: {
        pronunciation_dictionary_id: string;
        version_id: string;
      } | null = null;
      if (rules.length > 0) {
        const set = setRulesResponse.parse(
          await request("POST", `/pronunciation-dictionaries/${id}/set-rules`, {
            rules: rules.map((rule) => ({
              string_to_replace: rule.name,
              type: "alias",
              alias: rule.alias,
            })),
          }),
        );
        locator = {
          pronunciation_dictionary_id: id,
          version_id: set.version_id,
        };
      }
      const agentPath = `/convai/agents/${config.agentId}`;
      const { conversation_config } = agentResponse.parse(
        await request("GET", agentPath),
      );
      const tts = conversation_config.tts ?? {};
      const others = (tts.pronunciation_dictionary_locators ?? []).filter(
        (l) => l.pronunciation_dictionary_id !== id,
      );
      await request("PATCH", agentPath, {
        conversation_config: {
          ...conversation_config,
          tts: {
            ...tts,
            pronunciation_dictionary_locators: locator
              ? [...others, locator]
              : others,
          },
        },
      });
    },
  };
}
