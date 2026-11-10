import { describe, expect, test } from "bun:test";
import { createHmac } from "node:crypto";
import { verifyElevenLabsSignature } from "./signatures";
import { verifyTwilioSignature } from "./twilio";

describe("verifyTwilioSignature", () => {
  // The worked example from Twilio's webhook security docs.
  const authToken = "12345";
  const url = "https://mycompany.com/myapp.php?foo=1&bar=2";
  const params = {
    CallSid: "CA1234567890ABCDE",
    Caller: "+12349013030",
    Digits: "1234",
    From: "+12349013030",
    To: "+18005551212",
  };
  const signature = "0/KCTR6DLpKmkAf8muzZqo1nDgQ=";

  test("accepts Twilio's documented example", () => {
    expect(verifyTwilioSignature({ authToken, signature, url, params })).toBe(
      true,
    );
  });

  test("rejects a tampered param, the wrong URL, the wrong token or no header", () => {
    expect(
      verifyTwilioSignature({
        authToken,
        signature,
        url,
        params: { ...params, Digits: "9999" },
      }),
    ).toBe(false);
    // Behind the tunnel the request's own URL differs from the public one.
    expect(
      verifyTwilioSignature({
        authToken,
        signature,
        url: "http://localhost:3000/myapp.php?foo=1&bar=2",
        params,
      }),
    ).toBe(false);
    expect(
      verifyTwilioSignature({ authToken: "54321", signature, url, params }),
    ).toBe(false);
    expect(
      verifyTwilioSignature({ authToken, signature: undefined, url, params }),
    ).toBe(false);
  });
});

describe("verifyElevenLabsSignature", () => {
  const secret = "wsec_test";
  const rawBody = JSON.stringify({ type: "post_call_transcription", data: {} });
  const now = new Date("2026-11-10T12:00:00Z");
  const t = Math.floor(now.getTime() / 1000);

  function sign(timestamp: number, body: string, key = secret) {
    const hex = createHmac("sha256", key)
      .update(`${timestamp}.${body}`)
      .digest("hex");
    return `t=${timestamp},v0=${hex}`;
  }

  test("accepts a fresh signature over the raw body", () => {
    expect(
      verifyElevenLabsSignature({
        header: sign(t, rawBody),
        rawBody,
        secret,
        now,
      }),
    ).toBe(true);
  });

  test("rejects a tampered body, the wrong secret or a stale timestamp", () => {
    const header = sign(t, rawBody);
    expect(
      verifyElevenLabsSignature({
        header,
        rawBody: `${rawBody} `,
        secret,
        now,
      }),
    ).toBe(false);
    expect(
      verifyElevenLabsSignature({
        header: sign(t, rawBody, "other"),
        rawBody,
        secret,
        now,
      }),
    ).toBe(false);
    expect(
      verifyElevenLabsSignature({
        header: sign(t - 31 * 60, rawBody),
        rawBody,
        secret,
        now,
      }),
    ).toBe(false);
  });

  test("rejects missing or malformed headers", () => {
    for (const header of [undefined, "", "v0=abc", `t=${t}`, "t=x,v0=abc"]) {
      expect(verifyElevenLabsSignature({ header, rawBody, secret, now })).toBe(
        false,
      );
    }
  });
});
