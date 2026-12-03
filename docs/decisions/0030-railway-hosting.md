# 0030. Host on Railway, deployed from a Dockerfile

- Date: 2026-12-03
- Status: Accepted

## Context
The app moves from the homelab to hosting, and fixes should ship by merging, with no server to patch and no deploy script to run. The shape from [decision 0006](0006-single-process-sqlite.md) (one Bun process, one SQLite file, configured only by env) and the single origin from [decision 0019](0019-cloudflare-tunnel-single-origin.md) stay.

## Decision
- Railway runs one service built from the root `Dockerfile`: US East region, one replica, a volume mounted at `/app/data`, where the default `DATABASE_PATH` already points. Env lives in Railway's variables. A custom domain is `PUBLIC_BASE_URL`, and Railway terminates HTTPS. The API still serves the dashboard.
- GitHub Actions runs the pre-commit checks on every PR and push to `main`. Railway deploys each push to `main` once they pass ("Wait for CI").
- The API runs from source (`bun src/index.ts`) and isn't bundled. Bundling it broke `hono/bun`'s `serveStatic`, which then called itself and crashed the process on the first dashboard request.
- On SIGTERM the API stops the scheduler and new requests, waits up to 25 seconds for running work (a scheduler tick, SMS replies and post-call extraction already answered for), then exits. Railway waits 30 seconds before SIGKILL (`RAILWAY_DEPLOYMENT_DRAINING_SECONDS`; the default is 0). Bun is PID 1 in the container and gets no default SIGTERM handler, so the API handles it itself.
- Settings no file can hold (health check, restart policy, backups) are set in Railway's dashboard and listed in [deploy.md](../deploy.md). There's no `railway.json`: Railway deprecated config as code, and old files only work until 2027-01-01.

## Alternatives considered
- A bare VPS with systemd, Caddy and an SSH deploy job. Rejected: we'd patch the OS and run the proxy, backups and a deploy key ourselves.
- A VPS with Docker Compose. Rejected: the same chores, in containers.
- Fly.io. Close, but it needs auto-stop turned off and one machine pinned by hand. Railway stays on by default and deploys from GitHub with no CLI step.

## Consequences
- Each deploy has a few seconds of downtime, since Railway never runs two deployments on one volume. Draining can add up to 25 seconds when work is running. During an event, merge outside the hours Santa calls.
- Never more than one replica: two schedulers would double every call. Railway refuses replicas on a service with a volume anyway.
- Local development is unchanged and still uses a quick tunnel ([local-setup.md](../local-setup.md)).
- Amends 0006 (Railway instead of the homelab) and 0019 (the tunnel is for local development only; the single origin stays).
