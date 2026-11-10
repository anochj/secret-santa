# Data model

The tables live in `apps/api/src/db/schema/` (one file per feature) and are the spec ([decision 0009](../decisions/0009-drizzle-schema-is-the-spec.md)). This note covers what the PRD table doesn't say.

## Conventions in the schema

- Column names are snake_case, derived from camelCase keys by `casing: "snake_case"`. It's set in both `db/client.ts` and `drizzle.config.ts`, and the two must match.
- `created_at` defaults to `strftime('%Y-%m-%dT%H:%M:%fZ', 'now')`, the same shape as `toISOString()`, so app-written and DB-written times sort together.
- Every enum column has a `CHECK` built from an exported `as const` array (`eventStatuses`, `contactKinds`, …). Import those arrays rather than retyping values.
- Drizzle writes table-qualified names inside `CHECK`s (`"people"."phone"`). SQLite accepts and enforces them; the tests check each named constraint.

## Choices beyond the PRD table

- **Pairs stay inside one event.** `participants` has a unique `(event_id, id)`, and `exclusions` and `pairings` use composite foreign keys onto it, so a pair can't mix participants from two events.
- **`events.previous_event_id`** says which event's pairings must not repeat. It's set explicitly (by clone or the organizer) rather than guessed from dates, so test events and skipped years don't confuse pairing.
- **Event dates are UTC ISO timestamps** (convention), nullable while an event is a draft.
- **`participants.contact_preference` is null until the welcome flow asks**, and `onboarded_at` marks a finished welcome. Pairing waits on `onboarded_at`.
- **`pairings.gift_status`** starts at `not_bought`, then `bought`, `delivered`.
- **`calls.participant_id` is required.** A call from an unknown number gets no `calls` row, so it can never resolve to anyone's identity. Its raw webhook is still saved.
- **`messages`** require `call_id` exactly when `channel = 'call'`, and allow `sms_sid` only on SMS rows.
- **`webhook_events` dedupe on `(source, kind, external_id)`.** Twilio sends several status callbacks with the same CallSid, so the call-status handler must use `CallSid:CallStatus` as its external ID.
- **`scheduled_contacts.dedupe_key`** is a readable string such as `reveal:event:3:participant:12`. `channel` is filled when the router picks one; `payload` is JSON for kind-specific data.
- **`login_codes` is keyed by phone, not person**, so limits behave the same for admin and non-admin numbers ([decision 0007](../decisions/0007-sms-otp-admin-auth.md)).
- **Relay messages reference a pairing** ([decision 0010](../decisions/0010-relay-messages-reference-pairing.md)).
- **No SMS opt-out column yet.** See [open-questions.md](../open-questions.md).

## Changing the schema

Edit the table file, then run `bun run --filter @secret-santa/api db:generate --name <change>`, read the generated SQL, and commit it with the schema change. SQLite can't alter constraints in place, so drizzle-kit rebuilds the table for constraint changes. Check those migrations carefully.
