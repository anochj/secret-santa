import { Hono } from "hono";
import type { AppDeps } from "../app";
import {
  receiveCallStart,
  receivePostCall,
} from "../features/calls/calls.service";

/** Custom header set on the call-start webhook in the ElevenLabs agent settings. */
export const CALL_START_SECRET_HEADER = "x-santa-secret";

export function elevenLabsRoutes({ db, integrations, background }: AppDeps) {
  return new Hono()
    .post("/call-start", async (c) => {
      const secret = c.req.header(CALL_START_SECRET_HEADER);
      if (!integrations.verify.elevenLabsCallStart({ secret })) {
        return c.json({ error: "unauthorized" }, 401);
      }
      return c.json(receiveCallStart(db, await c.req.text(), new Date()));
    })
    .post("/post-call", async (c) => {
      const rawBody = await c.req.text();
      const signature = c.req.header("elevenlabs-signature");
      if (!integrations.verify.elevenLabsPostCall({ signature, rawBody })) {
        return c.json({ error: "unauthorized" }, 401);
      }
      // Answer fast (ElevenLabs disables slow webhooks); extraction runs after.
      background.run(
        receivePostCall(
          db,
          { llm: integrations.llm, sms: integrations.sms },
          rawBody,
          new Date(),
        ),
        "post-call processing failed",
      );
      return c.json({ ok: true });
    });
}
