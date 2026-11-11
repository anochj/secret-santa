import { describe, expect, test } from "bun:test";
import { z } from "zod";
import { createFakeIntegrations, fakeVerifier } from ".";

describe("fakes", () => {
  test("FakeSms records sends with unique SIDs and can fail once", async () => {
    const { sms } = createFakeIntegrations();
    const a = await sms.send({ to: "+15555550101", body: "hi" });
    const b = await sms.send({ to: "+15555550102", body: "ho" });
    expect(a.sid).not.toBe(b.sid);
    expect(sms.sent.map((m) => m.body)).toEqual(["hi", "ho"]);

    sms.failNext = new Error("21610");
    await expect(sms.send({ to: "+1", body: "x" })).rejects.toThrow("21610");
    await sms.send({ to: "+1", body: "y" });
    expect(sms.sent).toHaveLength(3);
  });

  test("FakeVoice records calls and returns distinct IDs", async () => {
    const { voice } = createFakeIntegrations();
    const first = await voice.startCall({
      to: "+1",
      dynamicVariables: {},
      prompt: "p",
    });
    const second = await voice.startCall({
      to: "+2",
      dynamicVariables: {},
      prompt: "p",
    });
    expect(first.conversationId).not.toBe(second.conversationId);
    expect(voice.calls.map((c) => c.to)).toEqual(["+1", "+2"]);
  });

  test("FakeLlm returns scripted objects through the caller's schema", async () => {
    const { llm } = createFakeIntegrations();
    const schema = z.object({ items: z.array(z.string()) });
    const request = {
      job: "extraction" as const,
      name: "extraction",
      instructions: "extract",
      input: "transcript",
      schema,
    };

    llm.objects.push({ items: ["socks"] }, { items: "not an array" });
    expect(await llm.generateObject(request)).toEqual({ items: ["socks"] });
    await expect(llm.generateObject(request)).rejects.toThrow();
    await expect(llm.generateObject(request)).rejects.toThrow(/no object/);
    expect(llm.objectRequests).toHaveLength(3);
  });

  test("FakeLlm returns scripted turns in order", async () => {
    const { llm } = createFakeIntegrations();
    llm.turns.push(
      {
        text: null,
        toolCalls: [{ callId: "c1", name: "addItem", arguments: "{}" }],
      },
      { text: "Added!", toolCalls: [] },
    );
    const request = {
      job: "sms" as const,
      instructions: "be Santa",
      items: [],
      tools: [],
    };
    expect((await llm.runTools(request)).toolCalls[0]?.name).toBe("addItem");
    expect((await llm.runTools(request)).text).toBe("Added!");
    await expect(llm.runTools(request)).rejects.toThrow(/no turn/);
  });

  test("fakeVerifier accepts or rejects everything by mode", () => {
    const input = {
      signature: "x",
      pathAndQuery: "/",
      params: {},
      rawBody: "",
      secret: "x",
    };
    for (const [mode, expected] of [
      ["valid", true],
      ["invalid", false],
    ] as const) {
      const verify = fakeVerifier(mode);
      expect(verify.twilio(input)).toBe(expected);
      expect(verify.elevenLabsPostCall(input)).toBe(expected);
      expect(verify.elevenLabsCallStart(input)).toBe(expected);
    }
  });
});
