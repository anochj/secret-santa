import { Hono } from "hono";
import { healthRoutes } from "./routes/health.routes";

/** Builds the Hono app. Dependencies (db, integrations) will be passed in here. */
export function createApp() {
  return new Hono().route("/health", healthRoutes);
}

/** Route types for the admin dashboard's typed `hc` client. */
export type AppType = ReturnType<typeof createApp>;
