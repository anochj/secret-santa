import { getCookie } from "hono/cookie";
import { createMiddleware } from "hono/factory";
import type { Db } from "../db/client";
import { findViewer, type Viewer } from "../features/auth/auth.service";

export const SESSION_COOKIE = "santa_session";

export type AuthEnv = { Variables: { viewer: Viewer } };

/** Rejects requests without a live session; sets `viewer` for the route. */
export function requireSession(db: Db) {
  return createMiddleware<AuthEnv>(async (c, next) => {
    const viewer = findViewer(db, getCookie(c, SESSION_COOKIE), new Date());
    if (!viewer) return c.json({ error: "unauthorized" }, 401);
    c.set("viewer", viewer);
    await next();
  });
}
