import { Hono } from "hono";
import type { AppDeps } from "../app";
import { createSmsReceiver } from "../features/sms/sms.service";

/** Santa replies through the REST API, so Twilio gets an empty TwiML answer. */
const EMPTY_TWIML =
  "<?xml version='1.0' encoding='UTF-8'?><Response></Response>";

export function twilioRoutes({ db, integrations, limits }: AppDeps) {
  const receiveSms = createSmsReceiver(db, {
    sms: integrations.sms,
    llm: integrations.llm,
    limits: limits.sms,
  });
  return new Hono().post("/sms", async (c) => {
    const form = await c.req.parseBody();
    const params = Object.fromEntries(
      Object.entries(form).filter(
        (entry): entry is [string, string] => typeof entry[1] === "string",
      ),
    );
    const url = new URL(c.req.url);
    const valid = integrations.verify.twilio({
      signature: c.req.header("x-twilio-signature"),
      pathAndQuery: url.pathname + url.search,
      params,
    });
    if (!valid) return c.text("unauthorized", 401);

    // Answer within Twilio's timeout; the agent replies by SMS when it's done.
    receiveSms(params, new Date()).catch((error) =>
      console.error("inbound SMS failed", error),
    );
    return c.body(EMPTY_TWIML, 200, { "Content-Type": "text/xml" });
  });
}
