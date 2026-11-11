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
          agent: { prompt: { prompt: "You are Santa." } },
        },
      },
    });
  });

  test("passes a language override when given", async () => {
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

  test("throws on an HTTP error, success false, or a missing ID", async () => {
    const call = { to: "+15555550101", dynamicVariables: {}, prompt: "p" };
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
