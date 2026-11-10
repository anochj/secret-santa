import twilio from "twilio";
import type { Sms } from "./types";

export function createTwilioSms(config: {
  accountSid: string;
  authToken: string;
  from: string;
}): Sms {
  const client = twilio(config.accountSid, config.authToken);
  return {
    async send({ to, body }) {
      const message = await client.messages.create({
        from: config.from,
        to,
        body,
      });
      return { sid: message.sid };
    },
  };
}

/** Checks `X-Twilio-Signature` against the exact public URL Twilio called. */
export function verifyTwilioSignature(input: {
  authToken: string;
  signature: string | undefined;
  url: string;
  params: Record<string, string>;
}): boolean {
  if (!input.signature) return false;
  return twilio.validateRequest(
    input.authToken,
    input.signature,
    input.url,
    input.params,
  );
}
