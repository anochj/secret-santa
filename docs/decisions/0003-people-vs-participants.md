# 0003. Split people from participants

- Date: 2026-11-09
- Status: Accepted

## Context
The app runs year after year. Names, phone numbers and pronunciations persist, but contact preferences, quiet hours, conversation memory and pairings belong to one season.

## Decision
`people` holds humans (unique E.164 phone, name, pronunciation alias, admin flag) and persists across years. `participants` is a person inside one event, holding contact preference, quiet hours and the rolling summary. Event-scoped tables (pairings, wishlist items, exclusions, messages) reference participants.

## Alternatives considered
- One table per person with an event column. Rejected: it duplicates identity data each year and makes "avoid last year's pairs" awkward.

## Consequences
The rolling summary is never carried into a new event. Cloning an event copies participants and exclusions, not summaries or wishlists. Phone-to-identity resolution goes phone → person → participant in the *current* event.
