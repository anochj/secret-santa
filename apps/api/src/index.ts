import { join } from "node:path";
import { serveStatic } from "hono/bun";
import { createApp } from "./app";
import { createDb, migrateDb } from "./db/client";
import { parseEnv } from "./env";
import { runSchedulerTick } from "./features/scheduler/scheduler.service";
import { createIntegrations } from "./integrations";
import { SimState, withSim } from "./integrations/sim";
import { simRoutes } from "./routes/sim.routes";

const env = parseEnv(process.env);

// Paths are relative to src/, one level below apps/api.
const db = createDb(env.DATABASE_PATH);
migrateDb(db, join(import.meta.dir, "../migrations"));

const real = createIntegrations(env);
// Sim mode keeps texts and calls to fake numbers in memory (decision 0025).
const sim = env.SIM_MODE ? new SimState() : undefined;
const integrations = sim ? { ...real, ...withSim(real, sim) } : real;
const smsLimits = {
  perPersonPerDay: env.SMS_REPLIES_PER_PERSON_PER_DAY,
  perDay: env.SMS_REPLIES_PER_DAY,
};
const app = createApp({
  db,
  integrations,
  limits: {
    sms: smsLimits,
    login: {
      perHour: env.LOGIN_CODES_PER_HOUR,
      perDay: env.LOGIN_CODES_PER_DAY,
    },
  },
});

// The built dashboard, same origin as the API (decision 0019). apps/admin
// sits next to apps/api.
app.use("/*", serveStatic({ root: join(import.meta.dir, "../../admin/dist") }));

const server = Bun.serve({ port: env.PORT, fetch: app.fetch });
console.log(`API listening on ${server.url}`);

// In the container Bun is PID 1, which has no default SIGTERM handler, so a
// Railway redeploy would otherwise wait out its kill timeout (decision 0030).
// SQLite and the scheduler's queue are safe to stop at any point.
process.on("SIGTERM", () => process.exit(0));

// The scheduler (decision 0006: setInterval in the API process, no library).
// A tick that runs long is never overlapped by the next one.
const callLimits = {
  perPersonPerDay: env.CALLS_PER_PERSON_PER_DAY,
  perDay: env.CALLS_PER_DAY,
};
let ticking = false;
async function tick() {
  if (ticking) return;
  ticking = true;
  try {
    await runSchedulerTick(
      db,
      { voice: integrations.voice, sms: integrations.sms, limits: callLimits },
      new Date(),
    );
  } catch (error) {
    console.error("scheduler tick failed", error);
  } finally {
    ticking = false;
  }
}
setInterval(tick, 60_000);
void tick();

// The sim CLI's server (decision 0025): localhost only, so the tunnel, which
// points at PORT, can't reach it.
if (sim) {
  const simServer = Bun.serve({
    hostname: "127.0.0.1",
    port: env.SIM_PORT,
    // Sim routes wait for the model and post-call extraction, which can take
    // longer than Bun's 10-second default. 255 is Bun's maximum.
    idleTimeout: 255,
    fetch: simRoutes({
      db,
      integrations,
      limits: { sms: smsLimits },
      state: sim,
      tick,
    }).fetch,
  });
  console.log(`Sim mode on: the sim CLI connects to ${simServer.url}`);
}
