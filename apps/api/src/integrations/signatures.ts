import { createHmac, timingSafeEqual } from "node:crypto";

/** Constant-time string comparison that tolerates different lengths. */
export function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

/** ElevenLabs' window for post-call signatures, matching their SDK. */
const ELEVENLABS_TOLERANCE_MS = 30 * 60 * 1000;

/**
 * Verifies an `ElevenLabs-Signature` header: `t=<unix seconds>,v0=<hex>`,
 * where hex is HMAC-SHA256(secret, `${t}.${rawBody}`). Mirrors
 * `constructEvent` in @elevenlabs/elevenlabs-js, which the docs point to.
 */
export function verifyElevenLabsSignature(input: {
  header: string | undefined;
  rawBody: string;
  secret: string;
  now: Date;
}): boolean {
  if (!input.header) return false;
  const parts = input.header.split(",");
  const timestamp = parts.find((p) => p.startsWith("t="))?.slice(2);
  const signature = parts.find((p) => p.startsWith("v0="));
  if (!timestamp || !signature || !/^\d+$/.test(timestamp)) return false;

  const ageMs = input.now.getTime() - Number(timestamp) * 1000;
  if (ageMs > ELEVENLABS_TOLERANCE_MS) return false;

  const expected = `v0=${createHmac("sha256", input.secret)
    .update(`${timestamp}.${input.rawBody}`)
    .digest("hex")}`;
  return safeEqual(signature, expected);
}
