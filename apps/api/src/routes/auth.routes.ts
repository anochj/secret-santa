import { zValidator } from "@hono/zod-validator";
import { Hono } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import { z } from "zod";
import type { AppDeps } from "../app";
import {
  logout,
  requestLoginCode,
  SESSION_TTL_MS,
  verifyLoginCode,
} from "../features/auth/auth.service";
import { requireSession, SESSION_COOKIE } from "../middleware/session-auth";

/**
 * Each verification is one argon2 check (~50 ms of CPU, off the event loop).
 * Past this many at once, answer 429 at once instead of queueing more work,
 * so a flood can't starve webhooks and the scheduler.
 */
const MAX_CONCURRENT_VERIFIES = 8;

export function authRoutes({ db, integrations, limits }: AppDeps) {
  let verifying = 0;
  return new Hono()
    .post(
      "/request-code",
      zValidator("json", z.object({ phone: z.string().max(32) })),
      (c) => {
        // Answer before doing anything, so neither the reply nor its timing
        // says whether the number is known (decision 0007). The work starts
        // on a later turn of the event loop, because its synchronous part
        // (the limit check and the hash) would otherwise run before the
        // response, and only for known numbers.
        const { phone } = c.req.valid("json");
        setTimeout(() => {
          requestLoginCode(
            db,
            { sms: integrations.sms, limits: limits.login },
            phone,
            new Date(),
          ).catch((error) => console.error("login code failed", error));
        }, 0);
        return c.json({ ok: true });
      },
    )
    .post(
      "/verify",
      zValidator(
        "json",
        z.object({ phone: z.string().max(32), code: z.string().max(12) }),
      ),
      async (c) => {
        if (verifying >= MAX_CONCURRENT_VERIFIES) {
          return c.json({ ok: false as const }, 429);
        }
        const { phone, code } = c.req.valid("json");
        verifying++;
        const result = await verifyLoginCode(
          db,
          phone,
          code,
          new Date(),
        ).finally(() => {
          verifying--;
        });
        if (!result.ok) return c.json({ ok: false as const }, 401);
        setCookie(c, SESSION_COOKIE, result.token, {
          httpOnly: true,
          secure: true,
          sameSite: "Strict",
          path: "/",
          maxAge: SESSION_TTL_MS / 1000,
        });
        return c.json({ ok: true as const });
      },
    )
    .post("/logout", (c) => {
      logout(db, getCookie(c, SESSION_COOKIE));
      deleteCookie(c, SESSION_COOKIE, { path: "/" });
      return c.json({ ok: true });
    })
    .get("/me", requireSession(db), (c) => {
      const { roles } = c.get("viewer");
      return c.json({
        superadmin: roles.superadmin,
        organizerEventIds: roles.organizerEventIds,
        participant: roles.participantId !== null,
      });
    });
}
