import { describe, expect, test } from "bun:test";
import { createHmac } from "node:crypto";
import { parseEnv } from "../env";
import { createIntegrations } from ".";

const env = parseEnv({
  DATABASE_PATH: ":memory:",
  PUBLIC_BASE_URL: "https://santa.example.com/",
  TWILIO_ACCOUNT_SID: "AC123",
  TWILIO_AUTH_TOKEN: "twilio-token",
  TWILIO_PHONE_NUMBER: "+15555550100",
  ELEVENLABS_API_KEY: "key",
  ELEVENLABS_AGENT_ID: "agent",
  ELEVENLABS_PHONE_NUMBER_ID: "phone",
  ELEVENLABS_WEBHOOK_SECRET: "whsec",
  ELEVENLABS_CALL_START_SECRET: "start-secret",
  ELEVENLABS_PRONUNCIATION_DICTIONARY_ID: "dict",
  OPENAI_API_KEY: "sk",
});

describe("createIntegrations verify", () => {
  const { verify } = createIntegrations(env);

  test("checks Twilio signatures against PUBLIC_BASE_URL plus the path", () => {
    const params = { From: "+15555550101", Body: "hi" };
    const url = "https://santa.example.com/webhooks/twilio/sms";
    const data =
      url +
      Object.keys(params)
        .sort()
        .map((k) => k + params[k as keyof typeof params])
        .join("");
    const signature = createHmac("sha1", "twilio-token")
      .update(data)
      .digest("base64");

    expect(
      verify.twilio({
        signature,
        pathAndQuery: "/webhooks/twilio/sms",
        params,
      }),
    ).toBe(true);
    expect(
      verify.twilio({ signature, pathAndQuery: "/webhooks/twilio/x", params }),
    ).toBe(false);
  });

  test("checks the call-start secret header", () => {
    expect(verify.elevenLabsCallStart({ secret: "start-secret" })).toBe(true);
    expect(verify.elevenLabsCallStart({ secret: "start-secre" })).toBe(false);
    expect(verify.elevenLabsCallStart({ secret: undefined })).toBe(false);
  });
});
