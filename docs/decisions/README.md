# Decision records

One file per significant decision: `NNNN-short-slug.md`, numbered in order and never renumbered. If a decision is reversed, write a new record that supersedes it and set the old one's status to `Superseded by NNNN`.

Records 0001–0007 capture decisions already made in the PRD (2026-11-09), so the reasoning survives when the PRD changes.

## Index

| # | Decision | Status |
| --- | --- | --- |
| [0001](0001-secrecy-by-architecture.md) | Secrecy enforced by architecture, not prompting | Accepted; amended by 0018, 0021 |
| [0002](0002-no-tools-during-voice-calls.md) | No tool calls during voice calls | Superseded by 0015 |
| [0003](0003-people-vs-participants.md) | Split people (across years) from participants (per event) | Accepted |
| [0004](0004-persist-webhooks-before-processing.md) | Persist raw webhooks before processing; dedupe by external ID | Accepted |
| [0005](0005-layered-feature-folders.md) | Feature folders, three layers, injected dependencies | Accepted |
| [0006](0006-single-process-sqlite.md) | One Bun process + SQLite, configured only by env | Accepted; amended by 0030 |
| [0007](0007-sms-otp-admin-auth.md) | Admin login by SMS one-time code | Accepted; amended by 0018 |
| [0008](0008-vite-react-admin.md) | Admin dashboard on Vite + React, run under Bun | Accepted; amended by 0029 |
| [0009](0009-drizzle-schema-is-the-spec.md) | The Drizzle schema is the data spec; no `schema.sql` | Accepted |
| [0010](0010-relay-messages-reference-pairing.md) | Relay messages reference a pairing, not a sender and recipient | Accepted |
| [0011](0011-no-event-links.md) | Events don't link to each other: no repeat rule, no clone | Accepted |
| [0012](0012-event-lifecycle.md) | Event lifecycle: draft → paired → active → archived | Accepted |
| [0013](0013-participant-language.md) | Per-person language: English or informal Eelam Tamil | Accepted |
| [0014](0014-smart-scheduler-in-p0.md) | A smart scheduler is part of P0 | Accepted; amended by 0020 |
| [0015](0015-call-control-tools.md) | No data tools during calls; built-in call control allowed | Accepted; amended by 0024 |
| [0016](0016-pairing-one-loop-backtracking.md) | Pairing is one random loop, found by backtracking | Accepted |
| [0017](0017-openai-only.md) | OpenAI is the only LLM provider | Accepted |
| [0018](0018-shared-instance-roles.md) | One shared instance with per-event organizers | Accepted |
| [0019](0019-cloudflare-tunnel-single-origin.md) | Cloudflare Tunnel, and the API serves the frontend | Accepted; amended by 0030 |
| [0020](0020-welcome-and-contact-rules.md) | Welcome calls, contact method and contact limits | Accepted |
| [0021](0021-relays-in-mvp.md) | Relays are part of the MVP | Accepted |
| [0022](0022-agent-context-window.md) | Agent context: rolling summary plus the last 20 entries | Accepted |
| [0023](0023-prompt-override-and-screening.md) | Send Santa's prompt on every call; answer call screeners formally | Accepted; amended by 0024 |
| [0024](0024-prompt-sections-and-tone.md) | Santa's prompt is built from sections in code; lighter tone | Accepted |
| [0025](0025-sim-mode.md) | Sim mode: one real phone plus fake participants | Accepted |
| [0026](0026-proactive-topics-and-contact-rules.md) | Proactive topics and contact rules | Accepted |
| [0027](0027-pronunciation-dictionary-and-keywords.md) | Pronunciation through an ElevenLabs dictionary, names as ASR keywords | Accepted |
| [0028](0028-dashboard-relay-timing-risk.md) | Keep "not answering" and the delivery error, accept the timing risk | Accepted |
| [0029](0029-shadcn-tailwind-dashboard.md) | Dashboard styled with shadcn/ui on Tailwind v4 | Accepted |
| [0030](0030-railway-hosting.md) | Host on Railway, deployed from a Dockerfile | Accepted |
| [0031](0031-live-call-cap.md) | Cap calls on the line at once | Accepted |
| [0032](0032-goodbye-off-by-default.md) | Goodbye off by default | Accepted |
| [0033](0033-phone-edits-after-start.md) | Organizers can change a phone number after Start | Accepted |
| [0034](0034-two-welcome-calls.md) | Two welcome calls, then the welcome by text | Accepted |
| [0036](0036-budget-nudge.md) | Santa nudges on over-budget wishlist items, then adds them | Accepted |

## Template

```markdown
# NNNN. Title

- Date: YYYY-MM-DD
- Status: Proposed | Accepted | Superseded by NNNN

## Context
What forced the decision, and the constraints.

## Decision
What we're doing.

## Alternatives considered
What else was on the table and why it lost.

## Consequences
What becomes easier or harder; what future changes must respect.
```
