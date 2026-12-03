import { Hono } from "hono";
import type { BackgroundJobs } from "./background-jobs";
import type { Db } from "./db/client";
import type { LoginLimits } from "./features/auth/auth.service";
import type { SmsLimits } from "./features/sms/sms.service";
import type { Integrations } from "./integrations";
import { authRoutes } from "./routes/auth.routes";
import { dashboardRoutes } from "./routes/dashboard.routes";
import { elevenLabsRoutes } from "./routes/elevenlabs.routes";
import { healthRoutes } from "./routes/health.routes";
import { meRoutes } from "./routes/me.routes";
import { twilioRoutes } from "./routes/twilio.routes";

/** Everything routes need, passed in so tests can use an in-memory db and fakes. */
export type AppDeps = {
  db: Db;
  integrations: Integrations;
  limits: { sms: SmsLimits; login: LoginLimits };
  /** Webhook work that runs after the reply, so shutdown can wait for it. */
  background: BackgroundJobs;
};

export function createApp(deps: AppDeps) {
  return new Hono()
    .route("/health", healthRoutes)
    .route("/api/auth", authRoutes(deps))
    .route("/api/me", meRoutes(deps))
    .route("/api", dashboardRoutes(deps))
    .route("/webhooks/elevenlabs", elevenLabsRoutes(deps))
    .route("/webhooks/twilio", twilioRoutes(deps));
}

/** Route types for the dashboard's typed `hc` client. */
export type AppType = ReturnType<typeof createApp>;
