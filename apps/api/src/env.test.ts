import { describe, expect, test } from "bun:test";
import { parseEnv } from "./env";

const valid = {
  DATABASE_PATH: "x.db",
  PUBLIC_BASE_URL: "https://santa.example.com/",
  TWILIO_ACCOUNT_SID: "AC123",
  TWILIO_AUTH_TOKEN: "token",
  TWILIO_PHONE_NUMBER: "+15555550100",
  ELEVENLABS_API_KEY: "key",
  ELEVENLABS_AGENT_ID: "agent",
  ELEVENLABS_PHONE_NUMBER_ID: "phone",
  ELEVENLABS_WEBHOOK_SECRET: "whsec",
  ELEVENLABS_CALL_START_SECRET: "start",
  ELEVENLABS_PRONUNCIATION_DICTIONARY_ID: "dict",
  OPENAI_API_KEY: "sk",
};

describe("parseEnv", () => {
  test("applies defaults, coerces the port and trims the base URL", () => {
    const env = parseEnv(valid);
    expect(env.PORT).toBe(3000);
    expect(env.PUBLIC_BASE_URL).toBe("https://santa.example.com");
    expect(env.LLM_MODEL_SMS).toBe("gpt-6.1-terra");
    expect(env.LLM_MODEL_EXTRACTION).toBe("gpt-6-luna");
    expect(env.SMS_REPLIES_PER_PERSON_PER_DAY).toBe(200);
    expect(env.SMS_REPLIES_PER_DAY).toBe(2000);
    expect(env.CALLS_PER_PERSON_PER_DAY).toBe(5);
    expect(env.CALLS_PER_DAY).toBe(300);
    expect(env.LIVE_CALLS).toBe(8);
    expect(env.GOODBYE_ENABLED).toBe(false);
    expect(env.LOGIN_CODES_PER_HOUR).toBe(5);
    expect(env.LOGIN_CODES_PER_DAY).toBe(20);
    expect(env.SIM_MODE).toBe(false);
    expect(env.SIM_PORT).toBe(3001);
    expect(parseEnv({ ...valid, SIM_MODE: "1" }).SIM_MODE).toBe(true);
    expect(parseEnv({ ...valid, PORT: "8080" }).PORT).toBe(8080);
  });

  test("fails at startup naming each missing key", () => {
    for (const key of Object.keys(valid)) {
      const { [key as keyof typeof valid]: _, ...rest } = valid;
      expect(() => parseEnv(rest)).toThrow(new RegExp(key));
    }
  });

  test("fails on invalid values", () => {
    expect(() => parseEnv({ ...valid, PORT: "abc" })).toThrow(/PORT/);
    expect(() => parseEnv({ ...valid, PUBLIC_BASE_URL: "nope" })).toThrow(
      /PUBLIC_BASE_URL/,
    );
    expect(() =>
      parseEnv({ ...valid, TWILIO_PHONE_NUMBER: "4165550100" }),
    ).toThrow(/TWILIO_PHONE_NUMBER/);
    expect(() => parseEnv({ ...valid, TWILIO_ACCOUNT_SID: "XY1" })).toThrow(
      /TWILIO_ACCOUNT_SID/,
    );
  });
});
