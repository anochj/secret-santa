# Data model

The tables live in `apps/api/src/db/schema/` (one file per feature) and are the spec ([decision 0009](../decisions/0009-drizzle-schema-is-the-spec.md)). This note covers what the PRD table doesn't say.

## Conventions in the schema

- Column names are snake_case, derived from camelCase keys by `casing: "snake_case"`. It's set in both `db/client.ts` and `drizzle.config.ts`, and the two must match.
- `created_at` defaults to `strftime('%Y-%m-%dT%H:%M:%fZ', 'now')`, the same shape as `toISOString()`, so app-written and DB-written times sort together.
- Every enum column has a `CHECK` built from an exported `as const` array (`eventStatuses`, `contactKinds`, …). Import those arrays rather than retyping values.
- Drizzle writes table-qualified names inside `CHECK`s (`"people"."phone"`). SQLite accepts and enforces them; the tests check each named constraint.

## Choices beyond the PRD table

- **Pairs stay inside one event.** `participants` has a unique `(event_id, id)`, and `exclusions` and `pairings` use composite foreign keys onto it, so a pair can't mix participants from two events.
- **Events don't link to each other** ([decision 0011](../decisions/0011-no-event-links.md)). `previous_event_id` was dropped in `0001`.
- **Event status is `draft → paired → active → archived`** ([decision 0012](../decisions/0012-event-lifecycle.md)). There's no `onboarding` status: pairing doesn't wait for onboarding, and pairings stay hidden until `active`.
- **Event details are all optional** (date, deadline, location, budget, `theme`, notes), at every status. Dates are UTC ISO timestamps (convention).
- **`people.language`** is `en` or `ta` (informal Eelam Tamil, calls only), default `en` ([decision 0013](../decisions/0013-participant-language.md)).
- **`participants.contact_preference` is null unless the organizer presets it**; the welcome call's answer overwrites it. `onboarded_at` marks a finished welcome: the reveal happened on a call ([decision 0020](../decisions/0020-welcome-and-contact-rules.md)) or in an SMS welcome ([decision 0026](../decisions/0026-proactive-topics-and-contact-rules.md)).
- **`participants.recipient_seen_item_id`** (`0009`) is the newest of their recipient's wishlist items they've heard about, by ID; items with a higher ID are new. Null before the welcome, 0 for an empty list. `calls.recipient_seen_item_id` is the same snapshot from that call's context. The migration sets it for anyone already welcomed ([scheduler.md](scheduler.md)).
- **`participants.surprise_me_at`** (`0008`) is set when they say they'd rather be surprised than make a wishlist; it stops wishlist nudges ([decision 0026](../decisions/0026-proactive-topics-and-contact-rules.md)).
- **`pairings.gift_status`** starts at `not_bought`, then `bought`, `delivered`.
- **`calls.participant_id` is required.** A call from an unknown number gets no `calls` row, so it can never resolve to anyone's identity. Its raw webhook is still saved.
- **`messages`** require `call_id` exactly when `channel = 'call'`, and allow `sms_sid` only on SMS rows.
- **`webhook_events` dedupe on `(source, kind, external_id)`.** Twilio sends several status callbacks with the same CallSid, so the call-status handler must use `CallSid:CallStatus` as its external ID.
- **`scheduled_contacts` holds per-person topics** (`welcome`, `callback`, `relay`, `wishlist_nudge` since `0008`, `recipient_update` since `0009`, `announcement` since `0010`, `deadline_headsup` and `goodbye` since `0011`, `confirmation` since `0012`) since `0004`–`0005` ([scheduler.md](scheduler.md)). `dedupe_key` is a readable string such as `welcome:participant:12`; `payload` is JSON for kind-specific data.
- **`login_codes` is keyed by phone, not person**, so limits behave the same for every number ([decision 0007](../decisions/0007-sms-otp-admin-auth.md)).
- **Relay messages reference a pairing** ([decision 0010](../decisions/0010-relay-messages-reference-pairing.md)).
- **No SMS opt-out column.** Twilio enforces STOP; a blocked send is a channel failure ([decision 0020](../decisions/0020-welcome-and-contact-rules.md)).
- **`event_organizers`** (`0007`) and **`messages.relay_line`** (`0006`) back decisions [0018](../decisions/0018-shared-instance-roles.md) and [0022](../decisions/0022-agent-context-window.md). The one-non-archived-event-per-phone rule is enforced in the service that adds participants (dashboard branch), not by a constraint.

## Changing the schema

Edit the table file, then run `bun run --filter @secret-santa/api db:generate --name <change>`, read the generated SQL, and commit it with the schema change. SQLite can't alter constraints in place, so drizzle-kit rebuilds the table for constraint changes. Check those migrations carefully. Known problems, all hit in `0001`:

- **The rename prompt needs a TTY.** If one change both drops and adds a column, drizzle-kit asks whether it's a rename and fails in a non-interactive shell. Generate in two steps: the drop first, then the add.
- **Rebuilds copy columns that don't exist yet.** Adding a column with a `CHECK` made drizzle-kit rebuild the table and `SELECT` the new column from the old one. Use `ALTER TABLE … ADD … CONSTRAINT "name" CHECK(…)` instead.
- **Rebuilt `CHECK`s name the temporary table** (`"__new_events"."status"`), which SQLite can't resolve after the rename. Remove the qualifier.
- **The `PRAGMA foreign_keys` lines do nothing.** Drizzle's migrator runs inside a transaction, where SQLite ignores that pragma. A rebuild then fails if other tables have rows pointing at the rebuilt one. That's fine while the database is empty. Once there's real data, park the references first: `0008` copies `calls.scheduled_contact_id` into a side table, sets it to null, rebuilds `scheduled_contacts`, then restores it. `PRAGMA defer_foreign_keys` doesn't help (the DROP's deferred violations still fail at COMMIT), and renaming the old table aside rewrites the children's references even with `legacy_alter_table` on. Test a rebuild against a copy of the real database (`sqlite3 data/santa.db ".backup copy.db"`).

After hand-editing, test the upgrade on a database that has rows: apply `0000`, insert data, then apply the rest.
