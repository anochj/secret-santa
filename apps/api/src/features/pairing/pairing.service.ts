import type { Db, Queryable } from "../../db/client";
import type { EventStatus } from "../../db/schema";
import { cryptoRng, type PairingFailure, pair, type Rng } from "./pairing";
import {
  deletePairings,
  findEventStatus,
  insertPairings,
  listExclusions,
  listParticipantIds,
  setEventStatus,
} from "./pairing.queries";

export type EventError =
  | { kind: "event_not_found" }
  /** Pairings are locked once the event is started (decision 0012). */
  | { kind: "event_locked"; status: EventStatus };

/** Only a count: the organizer is also a participant, so pairs never leave the service. */
export type RunPairingResult =
  | { ok: true; paired: number }
  | { ok: false; error: EventError | PairingFailure };

/**
 * Pairs everyone in a draft or paired event, replacing earlier pairings, and
 * moves it to `paired`. All-or-nothing: on any failure nothing changes.
 */
export function runPairing(
  db: Db,
  eventId: number,
  rng: Rng = cryptoRng,
): RunPairingResult {
  return db.transaction((tx) => {
    const status = findEventStatus(tx, eventId);
    if (!status) return { ok: false, error: { kind: "event_not_found" } };
    if (status !== "draft" && status !== "paired") {
      return { ok: false, error: { kind: "event_locked", status } };
    }

    const result = pair(
      listParticipantIds(tx, eventId),
      listExclusions(tx, eventId),
      rng,
    );
    if (!result.ok) return { ok: false, error: result.failure };

    deletePairings(tx, eventId);
    insertPairings(tx, eventId, result.pairs);
    setEventStatus(tx, eventId, "paired");
    return { ok: true, paired: result.pairs.length };
  });
}

export type ClearPairingsResult =
  | { ok: true; cleared: boolean }
  | { ok: false; error: EventError };

/**
 * For services that change an event's participants or exclusions, called in
 * the same transaction before the change. While `paired`, the pairings no
 * longer fit, so they're deleted and the event goes back to `draft`. After
 * Start the change must be refused instead (decision 0012). Inside the
 * caller's transaction this runs as a savepoint.
 */
export function clearPairingsForChange(
  db: Queryable,
  eventId: number,
): ClearPairingsResult {
  return db.transaction((tx) => {
    const status = findEventStatus(tx, eventId);
    if (!status) return { ok: false, error: { kind: "event_not_found" } };
    if (status === "draft") return { ok: true, cleared: false };
    if (status !== "paired") {
      return { ok: false, error: { kind: "event_locked", status } };
    }
    deletePairings(tx, eventId);
    setEventStatus(tx, eventId, "draft");
    return { ok: true, cleared: true };
  });
}
