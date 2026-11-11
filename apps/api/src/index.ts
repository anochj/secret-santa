import { join } from "node:path";
import { serveStatic } from "hono/bun";
import { createApp } from "./app";
import { createDb, migrateDb } from "./db/client";
import { parseEnv } from "./env";
import { runSchedulerTick } from "./features/scheduler/scheduler.service";
import { createIntegrations } from "./integrations";
import { SimState, withSim } from "./integrations/sim";

const env = parseEnv(process.env);

// src/ and dist/ both sit one level below apps/api.
const db = createDb(env.DATABASE_PATH);
migrateDb(db, join(import.meta.dir, "../migrations"));

const real = createIntegrations(env);
// Sim mode keeps texts and calls to fake numbers in memory (decision 0025).
const sim = env.SIM_MODE ? new SimState() : undefined;
const integrations = sim ? { ...real, ...withSim(real, sim) } : real;
const app = createApp({
  db,
  integrations,
  limits: {
    sms: {
      perPersonPerDay: env.SMS_REPLIES_PER_PERSON_PER_DAY,
      perDay: env.SMS_REPLIES_PER_DAY,
    },
    login: {
      perHour: env.LOGIN_CODES_PER_HOUR,
      perDay: env.LOGIN_CODES_PER_DAY,
    },
  },
});

// The built dashboard, same origin as the API (decision 0019). src/ and dist/
// both sit one level below apps/api, next to apps/admin.
app.use("/*", serveStatic({ root: join(import.meta.dir, "../../admin/dist") }));

const server = Bun.serve({ port: env.PORT, fetch: app.fetch });
console.log(`API listening on ${server.url}`);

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
