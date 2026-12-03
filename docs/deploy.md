# Deploying

Production runs on Railway ([decision 0030](decisions/0030-railway-hosting.md)): one service built from the root `Dockerfile`, a volume for the SQLite file, and a deploy on every push to `main` once CI passes. Written 2026-12-03.

## One-time setup

1. **GitHub.** The repo is public at [anochj/secret-santa](https://github.com/anochj/secret-santa), default branch `main`; the earlier Cloudflare version is the `v1-cloudflare` tag. CI ([`.github/workflows/ci.yml`](../.github/workflows/ci.yml)) runs on every PR and push. Everything committed is public, so real names, phone numbers and transcripts stay out of tests and docs.
2. **Railway project.** New project → Deploy from GitHub repo → pick the repo. Railway finds the `Dockerfile` by itself.
3. **Service settings:**
   - **Region:** US East, the closest to Toronto.
   - **Volume:** mount path `/app/data`.
   - **Variables:** every key from `apps/api/.env.example`, with real values ([local-setup.md](local-setup.md) says where each comes from). Leave `PORT` unset, since Railway injects it, keep `DATABASE_PATH=../../data/santa.db`, and set `SIM_MODE=false`. Add `RAILWAY_DEPLOYMENT_DRAINING_SECONDS=30` so a redeploy gives running work time to finish (see SIGTERM below).
   - **Healthcheck path:** `/health`. Railway only calls it while a deploy starts, not afterwards.
   - **Restart policy:** Always, so the scheduler comes back after any crash.
   - **Custom domain:** add it under Networking and create the DNS record Railway shows. Set `PUBLIC_BASE_URL` to `https://<that domain>`, with no trailing slash.
   - **Wait for CI:** turn it on. It appears once `ci.yml` is on `main`.
   - **Backups:** add a daily schedule in the volume's Backups tab.
4. **Providers.** Point the Twilio and ElevenLabs webhooks at the domain ([rehearsal.md](rehearsal.md) §2).
5. **Superadmin.** Open a shell in the running container and add yourself:
   ```bash
   railway ssh
   ```
   ```bash
   cd /app/apps/api && bun run add-superadmin -- "Your name" <your phone>
   ```
   Don't use `railway run` for this. It runs on your machine with production's variables and writes to a local database.

## Shipping a fix

Open a PR, let CI pass, and merge to `main`. Railway waits for CI on `main`, builds and deploys. It takes about a minute, and the app is down for a few seconds at the switch. Logs are on the service's Deployments tab.

## Rolling back

On the Deployments tab, pick the last good deployment and redeploy it. Then revert the bad commit on `main`, or the next merge ships it again. Migrations aren't undone, so the older code runs on the newer schema. That's fine for migrations that only add things; check before rolling back past one that changes or drops columns.

## Gotchas

- **Downtime on every deploy.** Railway stops the old deployment before the new one gets the volume. During an event, merge outside the hours Santa calls.
- **One replica only.** Two would run two schedulers against two databases.
- **SIGTERM.** On a redeploy Railway sends SIGTERM, then SIGKILL once the draining time is up, which is 0 seconds unless set. On SIGTERM the API stops the scheduler, stops taking requests, and waits up to 25 seconds for the running tick and the webhook work it already answered for (SMS replies, post-call extraction), then exits. Without that, a call placed but not yet recorded is placed again after the restart, and an answered SMS never gets its reply. Bun is PID 1 in the container, which gets no default SIGTERM handler, so the handler in `src/index.ts` is the only thing that stops it; the `Dockerfile` starts `bun` directly, not through `bun run`, so the signal reaches it. A crash or SIGKILL can still cut work off.
- **Root user.** The container runs as root so it can write to the volume. `RAILWAY_RUN_UID` is only needed for images that switch to a non-root user.
- **Not bundled.** The API runs from source. A bundled build broke `hono/bun`'s `serveStatic` ([foundation.md](implementation/foundation.md)).
- **Bun version.** It's pinned in both the `Dockerfile` and `ci.yml`; bump them together.
- **Backups.** They restore only into the same project and environment, and wiping the volume deletes them.
