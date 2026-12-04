import { zValidator } from "@hono/zod-validator";
import { Hono } from "hono";
import { z } from "zod";
import type { Db } from "../db/client";
import {
  answerSimCall,
  declineSimCall,
  hangUpSimCall,
  saySimCall,
  simSnapshot,
  simText,
  skipWait,
  startSimCall,
} from "../features/sim/sim.service";
import type { SmsLimits } from "../features/sms/sms.service";
import type { Integrations } from "../integrations";
import type { SimState } from "../integrations/sim";

export type SimDeps = {
  db: Db;
  /** Already wrapped by `withSim`. */
  integrations: Integrations;
  limits: { sms: SmsLimits };
  state: SimState;
  /** One scheduler tick, guarded against overlapping the minute loop. */
  tick: () => Promise<void>;
};

const phone = z.string().max(32);
const callParam = z.object({ id: z.string().max(64) });

/**
 * The sim CLI's API (decision 0025). Served only in sim mode, on a second
 * server bound to 127.0.0.1, so the tunnel never reaches it.
 */
export function simRoutes({ db, integrations, limits, state, tick }: SimDeps) {
  return new Hono()
    .get("/state", (c) => c.json(simSnapshot(db, state)))
    .post(
      "/sms",
      zValidator(
        "json",
        z.object({ from: phone, body: z.string().min(1).max(1600) }),
      ),
      async (c) => {
        const result = await simText(
          db,
          { sms: integrations.sms, llm: integrations.llm, limits: limits.sms },
          state,
          c.req.valid("json"),
          new Date(),
        );
        return result.ok ? c.json(result, 200) : c.json(result, 400);
      },
    )
    .post("/skip", zValidator("json", z.object({ phone })), async (c) => {
      const result = skipWait(db, c.req.valid("json").phone, new Date());
      if (!result.ok) return c.json(result, 400);
      await tick();
      return c.json(result, 200);
    })
    .post("/calls", zValidator("json", z.object({ phone })), (c) => {
      const result = startSimCall(
        db,
        state,
        c.req.valid("json").phone,
        new Date(),
      );
      return result.ok ? c.json(result, 200) : c.json(result, 400);
    })
    .post("/calls/:id/answer", zValidator("param", callParam), (c) => {
      const result = answerSimCall(state, c.req.valid("param").id, new Date());
      return result.ok ? c.json(result, 200) : c.json(result, 400);
    })
    .post("/calls/:id/decline", zValidator("param", callParam), async (c) => {
      const result = await declineSimCall(
        db,
        { llm: integrations.llm, sms: integrations.sms },
        state,
        c.req.valid("param").id,
        new Date(),
      );
      return result.ok ? c.json(result, 200) : c.json(result, 400);
    })
    .post(
      "/calls/:id/say",
      zValidator("param", callParam),
      zValidator("json", z.object({ text: z.string().min(1).max(2000) })),
      async (c) => {
        const result = await saySimCall(
          db,
          { llm: integrations.llm, sms: integrations.sms },
          state,
          {
            conversationId: c.req.valid("param").id,
            text: c.req.valid("json").text,
          },
          new Date(),
        );
        return result.ok ? c.json(result, 200) : c.json(result, 400);
      },
    )
    .post("/calls/:id/hangup", zValidator("param", callParam), async (c) => {
      const result = await hangUpSimCall(
        db,
        { llm: integrations.llm, sms: integrations.sms },
        state,
        c.req.valid("param").id,
        new Date(),
      );
      return result.ok ? c.json(result, 200) : c.json(result, 400);
    });
}

export type SimAppType = ReturnType<typeof simRoutes>;
export type { SimEntry } from "../integrations/sim";
