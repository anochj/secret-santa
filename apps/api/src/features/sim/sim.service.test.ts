import { beforeEach, describe, expect, test } from "bun:test";
import { eq } from "drizzle-orm";
import type { Db } from "../../db/client";
import {
  type EventStatus,
  events,
  participants,
  people,
  scheduledContacts,
  webhookEvents,
} from "../../db/schema";
import {
  createFakeIntegrations,
  type FakeIntegrations,
} from "../../integrations/fakes";
import { SimState, withSim } from "../../integrations/sim";
import { createTestDb } from "../../test-utils/db";
import { insertTopic } from "../scheduler/scheduler.queries";
import { simSnapshot, simText, skipWait } from "./sim.service";

const REAL = "+14165551234";
const BOB = "+14165550101";
const now = new Date("2026-12-01T18:00:00Z");
const limits = { perPersonPerDay: 200, perDay: 2000 };

let db: Db;
let fakes: FakeIntegrations;
let state: SimState;
let deps: Parameters<typeof simText>[1];

beforeEach(() => {
  db = createTestDb();
  fakes = createFakeIntegrations();
  state = new SimState();
  deps = { ...withSim(fakes, state), llm: fakes.llm, limits };
});

function addEvent(status: EventStatus = "active") {
  return db
    .insert(events)
    .values({ name: "Sim Party", status })
    .returning()
    .get().id;
}
function addParticipant(eventId: number, name: string, phone: string) {
  const person = db.insert(people).values({ name, phone }).returning().get();
  return db
    .insert(participants)
    .values({ eventId, personId: person.id })
    .returning()
    .get().id;
}

describe("simText", () => {
  test("refuses a real number, before anything is saved", async () => {
    addParticipant(addEvent(), "Anoch", REAL);
    const result = await simText(
      db,
      deps,
      state,
      { from: REAL, body: "hi" },
      now,
    );

    expect(result.ok).toBe(false);
    expect(state.log).toEqual([]);
    expect(db.select().from(webhookEvents).all()).toEqual([]);
    expect(fakes.llm.turnRequests).toEqual([]);
  });

  test("a fake participant's text gets Santa's reply in the sim log", async () => {
    addParticipant(addEvent(), "Bob", BOB);
    fakes.llm.turns.push({ text: "Got it, Bob!", toolCalls: [] });

    const result = await simText(
      db,
      deps,
      state,
      { from: BOB, body: "add socks" },
      now,
    );

    expect(result.ok).toBe(true);
    expect(
      state.log.map((e) => ("body" in e ? [e.kind, e.body] : [e.kind])),
    ).toEqual([
      ["sms_in", "add socks"],
      ["sms_out", "Got it, Bob!"],
    ]);
    expect(fakes.sms.sent).toEqual([]);
  });
});

describe("simSnapshot", () => {
  test("lists only fake participants in current events, with pending topics", () => {
    const eventId = addEvent();
    addParticipant(eventId, "Anoch", REAL);
    const bob = addParticipant(eventId, "Bob", BOB);
    addParticipant(addEvent("archived"), "Old", "+14165550102");
    insertTopic(db, {
      participantId: bob,
      kind: "welcome",
      dedupeKey: "welcome:participant:bob",
      dueAt: now,
    });

    expect(simSnapshot(db, state).participants).toEqual([
      {
        name: "Bob",
        phone: BOB,
        eventName: "Sim Party",
        eventStatus: "active",
        pending: [{ kind: "welcome", dueAt: now.toISOString() }],
      },
    ]);
  });
});

describe("skipWait", () => {
  test("brings a fake participant's pending topics forward to now", () => {
    const bob = addParticipant(addEvent(), "Bob", BOB);
    insertTopic(db, {
      participantId: bob,
      kind: "callback",
      dedupeKey: "callback:bob",
      dueAt: new Date("2026-12-05T15:00:00Z"),
    });

    expect(skipWait(db, BOB, now)).toEqual({ ok: true, topics: 1 });
    const topic = db
      .select()
      .from(scheduledContacts)
      .where(eq(scheduledContacts.participantId, bob))
      .get();
    expect(topic?.dueAt).toBe(now.toISOString());
  });

  test("refuses a real number and leaves its topics alone", () => {
    const me = addParticipant(addEvent(), "Anoch", REAL);
    const later = new Date("2026-12-05T15:00:00Z");
    insertTopic(db, {
      participantId: me,
      kind: "callback",
      dedupeKey: "callback:me",
      dueAt: later,
    });

    expect(skipWait(db, REAL, now).ok).toBe(false);
    expect(db.select().from(scheduledContacts).get()?.dueAt).toBe(
      later.toISOString(),
    );
  });
});
