import { beforeEach, describe, expect, test } from "bun:test";
import { eq } from "drizzle-orm";
import type { Db } from "../../db/client";
import {
  type EventStatus,
  events,
  exclusions,
  pairings,
  participants,
  people,
} from "../../db/schema";
import { createTestDb } from "../../test-utils/db";
import { findRecipientId } from "./pairing.queries";
import { clearPairingsForChange, runPairing } from "./pairing.service";

let db: Db;
let phoneCounter = 0;
beforeEach(() => {
  db = createTestDb();
});

function addEvent(status: EventStatus = "draft") {
  return db
    .insert(events)
    .values({ name: "Christmas", status })
    .returning()
    .get().id;
}

function addParticipants(eventId: number, count: number): number[] {
  return Array.from({ length: count }, () => {
    const person = db
      .insert(people)
      .values({
        name: "Test",
        phone: `+1416555${String(phoneCounter++).padStart(4, "0")}`,
      })
      .returning()
      .get();
    return db
      .insert(participants)
      .values({ eventId, personId: person.id })
      .returning()
      .get().id;
  });
}

function exclude(eventId: number, a: number, b: number) {
  const [aId, bId] = a < b ? [a, b] : [b, a];
  db.insert(exclusions).values({ eventId, aId, bId }).run();
}

function pairsOf(eventId: number) {
  return db
    .select({ giverId: pairings.giverId, receiverId: pairings.receiverId })
    .from(pairings)
    .where(eq(pairings.eventId, eventId))
    .all();
}

function statusOf(eventId: number) {
  return db
    .select({ status: events.status })
    .from(events)
    .where(eq(events.id, eventId))
    .get()?.status;
}

describe("runPairing", () => {
  test("pairs a draft event into one loop and returns only a count", () => {
    const eventId = addEvent();
    const ids = addParticipants(eventId, 5);
    exclude(eventId, ids[0] ?? 0, ids[1] ?? 0);

    expect(runPairing(db, eventId)).toEqual({ ok: true, paired: 5 });
    expect(statusOf(eventId)).toBe("paired");

    const rows = pairsOf(eventId);
    expect(rows.map((r) => r.giverId).sort()).toEqual([...ids].sort());
    expect(rows.map((r) => r.receiverId).sort()).toEqual([...ids].sort());
    for (const { giverId, receiverId } of rows) {
      expect([giverId, receiverId].sort()).not.toEqual([ids[0], ids[1]].sort());
    }
  });

  test("re-pairing a paired event replaces the pairings", () => {
    const eventId = addEvent();
    addParticipants(eventId, 6);
    expect(runPairing(db, eventId).ok).toBe(true);
    expect(runPairing(db, eventId)).toEqual({ ok: true, paired: 6 });
    expect(pairsOf(eventId)).toHaveLength(6);
  });

  test("only this event's participants are paired", () => {
    const eventId = addEvent();
    const otherId = addEvent();
    const ids = addParticipants(eventId, 4);
    addParticipants(otherId, 4);

    runPairing(db, eventId);
    for (const row of pairsOf(eventId)) {
      expect(ids).toContain(row.giverId);
      expect(ids).toContain(row.receiverId);
    }
    expect(pairsOf(otherId)).toHaveLength(0);
    expect(statusOf(otherId)).toBe("draft");
  });

  for (const status of ["active", "archived"] as const) {
    test(`refuses once the event is ${status}, leaving pairings alone`, () => {
      const eventId = addEvent();
      addParticipants(eventId, 4);
      runPairing(db, eventId);
      const before = pairsOf(eventId);
      db.update(events).set({ status }).where(eq(events.id, eventId)).run();

      expect(runPairing(db, eventId)).toEqual({
        ok: false,
        error: { kind: "event_locked", status },
      });
      expect(pairsOf(eventId)).toEqual(before);
    });
  }

  test("a failed pairing changes nothing", () => {
    const eventId = addEvent();
    const ids = addParticipants(eventId, 4);
    runPairing(db, eventId);
    const before = pairsOf(eventId);
    // A late joiner excluded from all but one person can't fit in a loop.
    const [late = 0] = addParticipants(eventId, 1);
    for (const id of ids.slice(1)) exclude(eventId, late, id);

    expect(runPairing(db, eventId)).toEqual({
      ok: false,
      error: { kind: "too_constrained", participantIds: [late] },
    });
    expect(pairsOf(eventId)).toEqual(before);
    expect(statusOf(eventId)).toBe("paired");
  });

  test("passes on pairing failures and unknown events", () => {
    const small = addEvent();
    addParticipants(small, 2);
    expect(runPairing(db, small)).toEqual({
      ok: false,
      error: { kind: "too_few_participants", count: 2 },
    });
    expect(statusOf(small)).toBe("draft");

    expect(runPairing(db, 999)).toEqual({
      ok: false,
      error: { kind: "event_not_found" },
    });
  });
});

describe("clearPairingsForChange", () => {
  test("while paired: deletes pairings and returns the event to draft", () => {
    const eventId = addEvent();
    addParticipants(eventId, 4);
    runPairing(db, eventId);

    expect(clearPairingsForChange(db, eventId)).toEqual({
      ok: true,
      cleared: true,
    });
    expect(pairsOf(eventId)).toHaveLength(0);
    expect(statusOf(eventId)).toBe("draft");
  });

  test("in draft: nothing to clear", () => {
    const eventId = addEvent();
    expect(clearPairingsForChange(db, eventId)).toEqual({
      ok: true,
      cleared: false,
    });
  });

  test("after Start: refuses, so the change must be refused too", () => {
    const eventId = addEvent();
    addParticipants(eventId, 4);
    runPairing(db, eventId);
    db.update(events)
      .set({ status: "active" })
      .where(eq(events.id, eventId))
      .run();

    expect(clearPairingsForChange(db, eventId)).toEqual({
      ok: false,
      error: { kind: "event_locked", status: "active" },
    });
    expect(pairsOf(eventId)).toHaveLength(4);
  });

  test("rolls back with the caller's transaction", () => {
    const eventId = addEvent();
    addParticipants(eventId, 4);
    runPairing(db, eventId);

    expect(() =>
      db.transaction((tx) => {
        clearPairingsForChange(tx, eventId);
        throw new Error("the caller's change failed");
      }),
    ).toThrow("the caller's change failed");
    expect(pairsOf(eventId)).toHaveLength(4);
    expect(statusOf(eventId)).toBe("paired");
  });
});

describe("findRecipientId (secrecy)", () => {
  test("hides every recipient until the event is started", () => {
    const eventId = addEvent();
    const ids = addParticipants(eventId, 4);
    runPairing(db, eventId);
    for (const id of ids) expect(findRecipientId(db, id)).toBeUndefined();

    db.update(events)
      .set({ status: "active" })
      .where(eq(events.id, eventId))
      .run();
    for (const { giverId, receiverId } of pairsOf(eventId)) {
      expect(findRecipientId(db, giverId)).toBe(receiverId);
    }
  });

  test("returns nothing for someone who isn't a giver", () => {
    expect(findRecipientId(db, 999)).toBeUndefined();
  });
});
