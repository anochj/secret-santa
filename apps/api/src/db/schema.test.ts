import { beforeEach, describe, expect, test } from "bun:test";
import { createTestDb } from "../test-utils/db";
import type { Db } from "./client";
import {
  calls,
  events,
  exclusions,
  messages,
  pairings,
  participants,
  people,
  scheduledContacts,
  webhookEvents,
} from "./schema";

let db: Db;
beforeEach(() => {
  db = createTestDb();
});

let phoneCounter = 0;
function addPerson(
  phone = `+1416555${String(phoneCounter++).padStart(4, "0")}`,
) {
  return db.insert(people).values({ name: "Test", phone }).returning().get();
}

function addEvent() {
  return db.insert(events).values({ name: "Christmas" }).returning().get();
}

function addParticipant(eventId: number) {
  const person = addPerson();
  return db
    .insert(participants)
    .values({ eventId, personId: person.id })
    .returning()
    .get();
}

test("migrations create all 13 tables", () => {
  const rows = db.$client
    .query(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '__drizzle%'",
    )
    .all();
  expect(rows).toHaveLength(13);
});

test("created_at defaults to the same ISO shape as toISOString()", () => {
  const person = addPerson();
  expect(person.createdAt).toMatch(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/);
});

describe("people", () => {
  test("phone must be E.164", () => {
    expect(addPerson("+14165550199").phone).toBe("+14165550199");
    for (const bad of ["4165550199", "+1416-555-0199", "+0416555019", "+1"]) {
      expect(() => addPerson(bad)).toThrow("people_phone_e164");
    }
  });

  test("language defaults to English and is en or ta", () => {
    expect(addPerson().language).toBe("en");
    expect(() =>
      db.$client.run(
        "INSERT INTO people (name, phone, language) VALUES ('T', '+14165559999', 'fr')",
      ),
    ).toThrow("people_language");
  });

  test("phone is unique", () => {
    addPerson("+14165550199");
    expect(() => addPerson("+14165550199")).toThrow("UNIQUE");
  });
});

describe("events", () => {
  test("status starts as draft and has no onboarding step", () => {
    expect(addEvent().status).toBe("draft");
    expect(() =>
      db.$client.run(
        "INSERT INTO events (name, status) VALUES ('X', 'onboarding')",
      ),
    ).toThrow("events_status");
  });
});

describe("participants", () => {
  test("quiet hours default to 21:00–09:00 and must be HH:MM", () => {
    const event = addEvent();
    const p = addParticipant(event.id);
    expect([p.quietHoursStart, p.quietHoursEnd]).toEqual(["21:00", "09:00"]);

    const person = addPerson();
    for (const bad of ["9pm", "24:00", "9:00", "12:60"]) {
      expect(() =>
        db
          .insert(participants)
          .values({
            eventId: event.id,
            personId: person.id,
            quietHoursStart: bad,
          })
          .run(),
      ).toThrow("participants_quiet_start_hhmm");
    }
  });

  test("contact preference is one of the allowed values", () => {
    const event = addEvent();
    const person = addPerson();
    expect(() =>
      db.$client.run(
        "INSERT INTO participants (event_id, person_id, contact_preference) VALUES (?, ?, 'email')",
        [event.id, person.id],
      ),
    ).toThrow("participants_contact_preference");
  });

  test("a person joins an event once", () => {
    const event = addEvent();
    const person = addPerson();
    db.insert(participants)
      .values({ eventId: event.id, personId: person.id })
      .run();
    expect(() =>
      db
        .insert(participants)
        .values({ eventId: event.id, personId: person.id })
        .run(),
    ).toThrow("UNIQUE");
  });

  test("foreign keys are enforced", () => {
    expect(() =>
      db.insert(participants).values({ eventId: 999, personId: 999 }).run(),
    ).toThrow("FOREIGN KEY");
  });
});

describe("exclusions", () => {
  test("pairs are stored once, with a_id < b_id", () => {
    const event = addEvent();
    const a = addParticipant(event.id);
    const b = addParticipant(event.id);
    db.insert(exclusions)
      .values({ eventId: event.id, aId: a.id, bId: b.id })
      .run();
    expect(() =>
      db
        .insert(exclusions)
        .values({ eventId: event.id, aId: b.id, bId: a.id })
        .run(),
    ).toThrow("exclusions_ordered");
    expect(() =>
      db
        .insert(exclusions)
        .values({ eventId: event.id, aId: a.id, bId: b.id })
        .run(),
    ).toThrow("UNIQUE");
  });

  test("both participants must belong to the exclusion's event", () => {
    const event = addEvent();
    const other = addEvent();
    const a = addParticipant(event.id);
    const outsider = addParticipant(other.id);
    expect(() =>
      db
        .insert(exclusions)
        .values({ eventId: event.id, aId: a.id, bId: outsider.id })
        .run(),
    ).toThrow("FOREIGN KEY");
  });
});

describe("pairings", () => {
  test("no self pairing", () => {
    const event = addEvent();
    const a = addParticipant(event.id);
    expect(() =>
      db
        .insert(pairings)
        .values({ eventId: event.id, giverId: a.id, receiverId: a.id })
        .run(),
    ).toThrow("pairings_no_self");
  });

  test("each participant gives once and receives once per event", () => {
    const event = addEvent();
    const [a, b, c] = [1, 2, 3].map(() => addParticipant(event.id));
    if (!a || !b || !c) throw new Error("setup");
    db.insert(pairings)
      .values({ eventId: event.id, giverId: a.id, receiverId: b.id })
      .run();
    expect(() =>
      db
        .insert(pairings)
        .values({ eventId: event.id, giverId: a.id, receiverId: c.id })
        .run(),
    ).toThrow("UNIQUE");
    expect(() =>
      db
        .insert(pairings)
        .values({ eventId: event.id, giverId: c.id, receiverId: b.id })
        .run(),
    ).toThrow("UNIQUE");
  });

  test("giver and receiver must belong to the pairing's event", () => {
    const event = addEvent();
    const other = addEvent();
    const a = addParticipant(event.id);
    const outsider = addParticipant(other.id);
    expect(() =>
      db
        .insert(pairings)
        .values({ eventId: event.id, giverId: a.id, receiverId: outsider.id })
        .run(),
    ).toThrow("FOREIGN KEY");
  });
});

describe("messages", () => {
  test("call turns need a call; SMS rows can't have one", () => {
    const event = addEvent();
    const p = addParticipant(event.id);
    const call = db
      .insert(calls)
      .values({ participantId: p.id, direction: "inbound" })
      .returning()
      .get();
    const base = {
      participantId: p.id,
      sender: "santa" as const,
      body: "Ho ho",
    };

    expect(() =>
      db
        .insert(messages)
        .values({ ...base, channel: "call" })
        .run(),
    ).toThrow("messages_call_id_iff_call");
    expect(() =>
      db
        .insert(messages)
        .values({ ...base, channel: "sms", callId: call.id })
        .run(),
    ).toThrow("messages_call_id_iff_call");
    db.insert(messages)
      .values({ ...base, channel: "call", callId: call.id })
      .run();
  });

  test("a retried SMS webhook can't insert the same SID twice", () => {
    const event = addEvent();
    const p = addParticipant(event.id);
    const row = {
      participantId: p.id,
      channel: "sms" as const,
      sender: "participant" as const,
      body: "socks please",
      smsSid: "SM123",
    };
    db.insert(messages).values(row).run();
    expect(() => db.insert(messages).values(row).run()).toThrow("UNIQUE");
  });
});

test("webhook events dedupe per source, kind and external ID", () => {
  const row = {
    source: "twilio" as const,
    kind: "call_status",
    externalId: "CA1:ringing",
    payload: "{}",
  };
  db.insert(webhookEvents).values(row).run();
  expect(() => db.insert(webhookEvents).values(row).run()).toThrow("UNIQUE");
  db.insert(webhookEvents)
    .values({ ...row, externalId: "CA1:completed" })
    .run();
});

test("scheduled contacts dedupe by key", () => {
  const event = addEvent();
  const p = addParticipant(event.id);
  const row = {
    participantId: p.id,
    kind: "reveal" as const,
    dedupeKey: `reveal:event:${event.id}:participant:${p.id}`,
    dueAt: new Date().toISOString(),
  };
  db.insert(scheduledContacts).values(row).run();
  expect(() => db.insert(scheduledContacts).values(row).run()).toThrow(
    "UNIQUE",
  );
});
