import { describe, expect, test } from "bun:test";
import { FakeSms, FakeVoice } from "./fakes";
import { isFakePhone, SimState, withSim } from "./sim";

describe("isFakePhone", () => {
  test("accepts only 555-0100 to 555-0199 in a North American area code", () => {
    expect(isFakePhone("+14165550100")).toBe(true);
    expect(isFakePhone("+16475550199")).toBe(true);

    expect(isFakePhone("+14165550200")).toBe(false);
    expect(isFakePhone("+14165550099")).toBe(false);
    expect(isFakePhone("+14165551234")).toBe(false);
    expect(isFakePhone("+11235550100")).toBe(false);
    expect(isFakePhone("+441615550100")).toBe(false);
    expect(isFakePhone("4165550100")).toBe(false);
    expect(isFakePhone("+141655501000")).toBe(false);
  });
});

function setup() {
  const real = { sms: new FakeSms(), voice: new FakeVoice() };
  const state = new SimState();
  return { real, state, sim: withSim(real, state) };
}

const call = {
  dynamicVariables: { first_message: "Hi Bob, it's Santa." },
  prompt: "You are Santa.",
  language: "en" as const,
};

describe("withSim", () => {
  test("real numbers always go through the real provider", async () => {
    const { real, state, sim } = setup();
    await sim.sms.send({ to: "+14165551234", body: "hello" });
    await sim.voice.startCall({ to: "+14165551234", ...call });

    expect(real.sms.sent).toHaveLength(1);
    expect(real.voice.calls).toHaveLength(1);
    expect(state.log).toEqual([]);
    expect(state.calls.size).toBe(0);
  });

  test("fake numbers stay in the sim and never reach the provider", async () => {
    const { real, state, sim } = setup();
    const { sid } = await sim.sms.send({ to: "+14165550101", body: "hello" });
    const ids = await sim.voice.startCall({ to: "+14165550101", ...call });

    expect(real.sms.sent).toEqual([]);
    expect(real.voice.calls).toEqual([]);
    expect(sid).toStartWith("SMsim");
    expect(ids.conversationId).toStartWith("sim_");
    expect(state.log.map((e) => e.kind)).toEqual(["sms_out", "call_ringing"]);
    expect(state.calls.get(ids.conversationId)).toEqual({
      phone: "+14165550101",
      prompt: "You are Santa.",
      firstMessage: "Hi Bob, it's Santa.",
      state: "ringing",
      turns: [],
    });
  });

  test("IDs differ between calls, so a restart can't reuse one", async () => {
    const { sim } = setup();
    const a = await sim.voice.startCall({ to: "+14165550101", ...call });
    const b = await sim.voice.startCall({ to: "+14165550101", ...call });
    expect(a.conversationId).not.toBe(b.conversationId);
    expect(a.callSid).not.toBe(b.callSid);
  });
});
