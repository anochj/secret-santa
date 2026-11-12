import { zValidator } from "@hono/zod-validator";
import { Hono } from "hono";
import { createMiddleware } from "hono/factory";
import { z } from "zod";
import type { AppDeps } from "../app";
import { contactPreferences } from "../db/schema";
import {
  addMyItem,
  myPage,
  removeMyItem,
  setMyPreferences,
} from "../features/participants/my-page.service";
import { type AuthEnv, requireSession } from "../middleware/session-auth";

const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);

type MeEnv = { Variables: AuthEnv["Variables"] & { participantId: number } };

/**
 * The signed-in participant's own page. The participant comes from the
 * session only (decision 0001); no route takes a participant ID.
 */
export function meRoutes({ db }: AppDeps) {
  const requireParticipant = createMiddleware<MeEnv>(async (c, next) => {
    const id = c.get("viewer").roles.participantId;
    if (id === null) {
      return c.json(
        { ok: false, message: "You're not in a Secret Santa." },
        404,
      );
    }
    c.set("participantId", id);
    await next();
  });

  return new Hono<MeEnv>()
    .use(requireSession(db), requireParticipant)
    .get("/", (c) => {
      const page = myPage(db, c.get("participantId"));
      return page
        ? c.json(page)
        : c.json({ ok: false, message: "Not found." }, 404);
    })
    .patch(
      "/preferences",
      zValidator(
        "json",
        z.object({
          contactPreference: z.enum(contactPreferences).optional(),
          quietHoursStart: hhmm.optional(),
          quietHoursEnd: hhmm.optional(),
        }),
      ),
      (c) => {
        setMyPreferences(db, c.get("participantId"), c.req.valid("json"));
        return c.json({ ok: true });
      },
    )
    .post(
      "/wishlist",
      zValidator(
        "json",
        z.object({
          description: z.string().max(300),
          url: z.url().max(2000).nullable(),
        }),
      ),
      (c) => {
        const result = addMyItem(
          db,
          c.get("participantId"),
          c.req.valid("json"),
          new Date(),
        );
        return c.json(result, result.ok ? 200 : 400);
      },
    )
    .delete(
      "/wishlist/:itemId",
      zValidator("param", z.object({ itemId: z.coerce.number().int() })),
      (c) => {
        removeMyItem(
          db,
          c.get("participantId"),
          c.req.valid("param").itemId,
          new Date(),
        );
        return c.json({ ok: true });
      },
    );
}
