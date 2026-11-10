import { Hono } from "hono";
import type { Db } from "./db/client";
import type { SmsLimits } from "./features/sms/sms.service";
import type { Integrations } from "./integrations";
import { elevenLabsRoutes } from "./routes/elevenlabs.routes";
import { healthRoutes } from "./routes/health.routes";
import { twilioRoutes } from "./routes/twilio.routes";

/** Everything routes need, passed in so tests can use an in-memory db and fakes. */
export type AppDeps = {
  db: Db;
  integrations: Integrations;
  limits: { sms: SmsLimits };
};

export function createApp(deps: AppDeps) {
  return new Hono()
    .route("/health", healthRoutes)
    .route("/webhooks/elevenlabs", elevenLabsRoutes(deps))
    .route("/webhooks/twilio", twilioRoutes(deps));
}

/** Route types for the dashboard's typed `hc` client. */
export type AppType = ReturnType<typeof createApp>;
