# 0012. Event lifecycle: draft → paired → active → archived

- Date: 2026-11-10
- Status: Accepted

## Context
The PRD ordered the season as onboarding, then pairing, then a separate reveal. Anoch wants to pair first, then press one Start button so each person's first call from Santa both welcomes them and tells them who they have. Pairings then exist before anyone has heard them, so they must stay hidden until Start, or re-pairing would be unsafe.

## Decision
- **`draft`**: setup. Pairing runs here once the event has at least 3 participants. Onboarding isn't required.
- **`paired`**: pairings exist but no channel can see them. Call context and SMS tools leave the recipient out unless the event is `active`. Pairing can run again and replaces the old pairings in one transaction. Adding or removing a participant or changing an exclusion deletes the pairings and returns the event to `draft`.
- **`active`**: set by Start, which only works from `paired`. Start unlocks recipients and queues the welcome calls. Pairings are locked from here; changes after Start (a dropout, a late joiner) are handled by hand and are out of P0.
- **`archived`**: the event is over.

Event date, gift deadline, location, budget, theme and notes are optional at every status, including Start. Santa uses what's set and says the rest isn't decided yet.

Santa reveals a pairing in a call only after confirming the person's name, asking whether they're somewhere private, and getting their onboarding answers. A voicemail never answers those, so it never hears the pairing.

The dashboard never shows pairings, because the organizer is also a participant. The pairing route returns only how many people were paired.

## Alternatives considered
- An `onboarding` status before pairing, as in the PRD. Dropped: it means two outreach rounds and doesn't let the welcome call carry the reveal.
- Block Start until the date and deadline are set. Dropped: they may change up to the last minute.
- Mark individual pairings as revealed. Not needed: hiding by event status gives the same lock with one rule.

## Consequences
Every read path that returns a recipient must check `status = 'active'`, and tests must cover a call or SMS during `paired`. Services that change participants or exclusions must clear the pairings while the event is `paired`.
