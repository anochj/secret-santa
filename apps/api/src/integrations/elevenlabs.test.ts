import { describe, expect, test } from "bun:test";
import { createElevenLabsVoice } from "./elevenlabs";

function voiceReturning(status: number, body: unknown) {
  const requests: { url: string; init: RequestInit }[] = [];
  const fakeFetch = (async (url: string, init: RequestInit) => {
    requests.push({ url, init });
    return new Response(JSON.stringify(body), { status });
  }) as unknown as typeof fetch;
  const voice = createElevenLabsVoice({
    apiKey: "key",
    agentId: "agent_1",
    phoneNumberId: "phnum_1",
    dictionaryId: "dict_1",
    fetch: fakeFetch,
  });
  return { voice, requests };
}

describe("createElevenLabsVoice", () => {
  test("sends the agent, number, variables and prompt, and returns both IDs", async () => {
    const { voice, requests } = voiceReturning(200, {
      success: true,
      message: "ok",
      conversation_id: "conv_1",
      callSid: "CA1",
    });

    const ids = await voice.startCall({
      to: "+15555550101",
      dynamicVariables: { name: "Priya", revealed: false },
      prompt: "You are Santa.",
      language: "en",
    });

    expect(ids).toEqual({ conversationId: "conv_1", callSid: "CA1" });
    const [request] = requests;
    expect(request?.url).toBe(
      "https://api.elevenlabs.io/v1/convai/twilio/outbound-call",
    );
    expect(new Headers(request?.init.headers).get("xi-api-key")).toBe("key");
    expect(JSON.parse(String(request?.init.body))).toEqual({
      agent_id: "agent_1",
      agent_phone_number_id: "phnum_1",
      to_number: "+15555550101",
      conversation_initiation_client_data: {
        dynamic_variables: { name: "Priya", revealed: false },
        conversation_config_override: {
          agent: { prompt: { prompt: "You are Santa." }, language: "en" },
        },
      },
    });
  });

  test("passes the language", async () => {
    const { voice, requests } = voiceReturning(200, {
      success: true,
      message: "ok",
      conversation_id: "conv_1",
      callSid: "CA1",
    });
    await voice.startCall({
      to: "+1",
      dynamicVariables: {},
      prompt: "p",
      language: "ta",
    });
    const body = JSON.parse(String(requests[0]?.init.body));
    expect(body.conversation_initiation_client_data).toEqual({
      dynamic_variables: {},
      conversation_config_override: {
        agent: { prompt: { prompt: "p" }, language: "ta" },
      },
    });
  });

  test("passes ASR keywords when given", async () => {
    const { voice, requests } = voiceReturning(200, {
      success: true,
      message: "ok",
      conversation_id: "conv_1",
      callSid: "CA1",
    });
    await voice.startCall({
      to: "+1",
      dynamicVariables: {},
      prompt: "p",
      language: "en",
      keywords: ["Priya", "Bala"],
    });
    const body = JSON.parse(String(requests[0]?.init.body));
    expect(
      body.conversation_initiation_client_data.conversation_config_override,
    ).toEqual({
      agent: { prompt: { prompt: "p" }, language: "en" },
      asr: { keywords: ["Priya", "Bala"] },
    });
  });

  test("throws on an HTTP error, success false, or a missing ID", async () => {
    const call = {
      to: "+15555550101",
      dynamicVariables: {},
      prompt: "p",
      language: "en" as const,
    };
    await expect(
      voiceReturning(422, { detail: [] }).voice.startCall(call),
    ).rejects.toThrow(/422/);
    await expect(
      voiceReturning(200, { success: false, message: "busy" }).voice.startCall(
        call,
      ),
    ).rejects.toThrow(/busy/);
    await expect(
      voiceReturning(200, {
        success: true,
        message: "ok",
        conversation_id: "conv_1",
      }).voice.startCall(call),
    ).rejects.toThrow();
  });
});

/** Answers by method and path, and records each request. */
function voiceWithAgent(conversationConfig: unknown) {
  const requests: { method: string; path: string; body: unknown }[] = [];
  const fakeFetch = (async (url: string, init: RequestInit) => {
    const path = url.replace("https://api.elevenlabs.io/v1", "");
    const method = init.method ?? "GET";
    requests.push({
      method,
      path,
      body: init.body ? JSON.parse(String(init.body)) : undefined,
    });
    const body =
      method === "POST"
        ? { id: "dict_1", version_id: "v2", version_rules_num: 1 }
        : method === "GET"
          ? { agent_id: "agent_1", conversation_config: conversationConfig }
          : { agent_id: "agent_1" };
    return new Response(JSON.stringify(body), { status: 200 });
  }) as unknown as typeof fetch;
  const voice = createElevenLabsVoice({
    apiKey: "key",
    agentId: "agent_1",
    phoneNumberId: "phnum_1",
    dictionaryId: "dict_1",
    fetch: fakeFetch,
  });
  return { voice, requests };
}

describe("setPronunciations", () => {
  const config = {
    agent: { first_message: "{{first_message}}" },
    tts: {
      voice_id: "santa",
      pronunciation_dictionary_locators: [
        { pronunciation_dictionary_id: "dict_1", version_id: "v1" },
        { pronunciation_dictionary_id: "other", version_id: "x" },
      ],
    },
  };

  test("replaces the rules, then points the agent at the new version and keeps the rest", async () => {
    const { voice, requests } = voiceWithAgent(config);
    await voice.setPronunciations([{ name: "Thushy", alias: "Thoo-shee" }]);

    expect(requests.map((r) => `${r.method} ${r.path}`)).toEqual([
      "POST /pronunciation-dictionaries/dict_1/set-rules",
      "GET /convai/agents/agent_1",
      "PATCH /convai/agents/agent_1",
    ]);
    expect(requests[0]?.body).toEqual({
      rules: [
        { string_to_replace: "Thushy", type: "alias", alias: "Thoo-shee" },
      ],
    });
    expect(requests[2]?.body).toEqual({
      conversation_config: {
        agent: { first_message: "{{first_message}}" },
        tts: {
          voice_id: "santa",
          pronunciation_dictionary_locators: [
            { pronunciation_dictionary_id: "other", version_id: "x" },
            { pronunciation_dictionary_id: "dict_1", version_id: "v2" },
          ],
        },
      },
    });
  });

  test("an empty list detaches the dictionary without touching its rules", async () => {
    const { voice, requests } = voiceWithAgent(config);
    await voice.setPronunciations([]);

    expect(requests.map((r) => r.method)).toEqual(["GET", "PATCH"]);
    expect(requests[1]?.body).toEqual({
      conversation_config: {
        ...config,
        tts: {
          voice_id: "santa",
          pronunciation_dictionary_locators: [
            { pronunciation_dictionary_id: "other", version_id: "x" },
          ],
        },
      },
    });
  });

  test("works for an agent with no dictionaries yet", async () => {
    const { voice, requests } = voiceWithAgent({ agent: {} });
    await voice.setPronunciations([{ name: "Thushy", alias: "Thoo-shee" }]);
    expect(requests[2]?.body).toEqual({
      conversation_config: {
        agent: {},
        tts: {
          pronunciation_dictionary_locators: [
            { pronunciation_dictionary_id: "dict_1", version_id: "v2" },
          ],
        },
      },
    });
  });

  test("throws on an HTTP error", async () => {
    const { voice } = voiceReturning(401, { detail: "bad key" });
    await expect(
      voice.setPronunciations([{ name: "A", alias: "B" }]),
    ).rejects.toThrow(/401/);
  });
});
