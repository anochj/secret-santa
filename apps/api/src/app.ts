import { Hono } from "hono";
import type { Db } from "./db/client";
import type { Integrations } from "./integrations";
import { healthRoutes } from "./routes/health.routes";

/** Everything routes need, passed in so tests can use an in-memory db and fakes. */
export type AppDeps = { db: Db; integrations: Integrations };

/** Builds the Hono app. Routes get `deps` as they're added. */
export function createApp(_deps: AppDeps) {
  return new Hono().route("/health", healthRoutes);
}

/** Route types for the dashboard's typed `hc` client. */
export type AppType = ReturnType<typeof createApp>;
