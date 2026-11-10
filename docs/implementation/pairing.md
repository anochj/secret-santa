# Pairing

Code: `apps/api/src/features/pairing/`. Rules: [decision 0012](../decisions/0012-event-lifecycle.md) (lifecycle) and [0016](../decisions/0016-pairing-one-loop-backtracking.md) (algorithm).

## Files

- `pairing.ts`: the pure search. It takes IDs and exclusions and returns pairs or a failure. It doesn't know about events or status.
- `pairing.queries.ts`: everything pairing reads or writes, plus `findRecipientId`, the only lookup participant-facing code should use for "who do I give to".
- `pairing.service.ts`: `runPairing` and `clearPairingsForChange`.

## Things to know

- **`runPairing` returns only a count.** Pairs never leave the service, so the admin route can't show them by accident.
- **Failures are all-or-nothing.** The status check, the search and the writes share one transaction, so a failed or locked run leaves the old pairings and status as they were.
- **`too_constrained` returns participant IDs.** The admin route should turn them into names. Showing them is safe, since nothing has been paired when it fails.
- **`search_limit` means "loosen exclusions", not "retry".** A retry might succeed, but inputs that hit the cap are pathological.
- **`clearPairingsForChange` is for the participants and exclusions services**, which don't exist yet. Call it inside the same transaction as the change, and refuse the change if it returns `event_locked`. It runs as a savepoint, so it rolls back with the caller.
- **`findRecipientId` hides everything until `active`.** It joins on event status, so a call or SMS during `paired` can't reveal a pairing, whatever code calls it.
- **Queries take `Queryable`** (`db/client.ts`), meaning a `Db` or a transaction, so the same query works inside `db.transaction`.

## Not built yet

- The admin route to trigger pairing. It waits on admin auth.
- Start (`paired → active`). It comes with the scheduler, since Start queues the welcome calls.
