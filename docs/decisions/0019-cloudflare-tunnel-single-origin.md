# 0019. Cloudflare Tunnel, and the API serves the frontend

- Date: 2026-11-10
- Status: Accepted; amended by [0030](0030-railway-hosting.md)

## Context
Twilio and ElevenLabs need public HTTPS for webhooks, and the web frontend is public behind SMS code login ([decision 0018](0018-shared-instance-roles.md)). The app runs in the homelab and must stay portable to a VPS ([decision 0006](0006-single-process-sqlite.md)).

## Decision
- A Cloudflare Tunnel exposes the API on a subdomain. No open ports.
- The API process serves the built frontend (`apps/admin/dist`, Vite + React per [decision 0008](0008-vite-react-admin.md)) as static files, so pages, API and session cookie share one origin.
- `PUBLIC_BASE_URL` in env is the tunnel's URL. Twilio signatures are verified against it, never against the request's own URL, since the tunnel changes the host.

## Alternatives considered
- Tailscale Funnel, or the homelab reverse proxy with a port forward. The tunnel needs no open ports and gives a stable hostname.
- The proxy serves the frontend and forwards API paths. Dropped: a second thing to configure, and cross-origin cookies.

## Consequences
On a VPS, the tunnel is swapped for any HTTPS proxy and only `PUBLIC_BASE_URL` changes.
