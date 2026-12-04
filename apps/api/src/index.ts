import { join } from "node:path";
import { serveStatic } from "hono/bun";
import { createApp } from "./app";
import { createBackgroundJobs } from "./background-jobs";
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
const background = createBackgroundJobs();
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
  background,
});

// The built dashboard, same origin as the API (decision 0019). apps/admin
// sits next to apps/api.
const adminDist = join(import.meta.dir, "../../admin/dist");
// Link previews need absolute URLs and only the API knows its domain, so the
// page's %PUBLIC_BASE_URL% placeholders are filled in once here.
const indexFile = Bun.file(join(adminDist, "index.html"));
if (await indexFile.exists()) {
  const indexHtml = (await indexFile.text()).replaceAll(
    "%PUBLIC_BASE_URL%",
    env.PUBLIC_BASE_URL,
  );
  app.get("/", (c) => c.html(indexHtml));
  app.get("/index.html", (c) => c.html(indexHtml));
}
app.use("/*", serveStatic({ root: adminDist }));

const server = Bun.serve({ port: env.PORT, fetch: app.fetch });
console.log(`API listening on ${server.url}`);

// The scheduler (decision 0006: setInterval in the API process, no library).
// A tick that runs long is never overlapped by the next one.
const callLimits = {
  perPersonPerDay: env.CALLS_PER_PERSON_PER_DAY,
  perDay: env.CALLS_PER_DAY,
  live: env.LIVE_CALLS,
};
let ticking = false;
async function tick() {
  if (ticking) return;
  ticking = true;
  try {
    await runSchedulerTick(
      db,
      {
        voice: integrations.voice,
        sms: integrations.sms,
        limits: callLimits,
        goodbye: env.GOODBYE_ENABLED,
      },
      new Date(),
    );
  } catch (error) {
    console.error("scheduler tick failed", error);
  } finally {
    ticking = false;
  }
}
const scheduler = setInterval(
  () => background.run(tick(), "scheduler tick failed"),
  60_000,
);
background.run(tick(), "scheduler tick failed");

// Railway sends SIGTERM on every redeploy and SIGKILL once its draining time
// is up (30 seconds, set in docs/deploy.md). Bun is PID 1 in the container,
// which gets no default SIGTERM handler, so the API handles it: no new ticks
// or requests, then finish the running ones (decision 0030). A call placed
// but not yet recorded, or an SMS answered but not yet replied to, would
// otherwise be lost.
const SHUTDOWN_GRACE_MS = 25_000;
process.once("SIGTERM", async () => {
  clearInterval(scheduler);
  const deadline = Date.now() + SHUTDOWN_GRACE_MS;
  await Promise.race([server.stop(), Bun.sleep(SHUTDOWN_GRACE_MS)]);
  const finished = await background.drain(deadline - Date.now());
  if (!finished) console.error("shutdown: background work still running");
  process.exit(0);
});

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
