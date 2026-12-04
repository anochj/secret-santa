import { beforeEach, describe, expect, test } from "bun:test";
import { eq } from "drizzle-orm";
import type { Db } from "../../db/client";
import {
  calls,
  events,
  messages,
  participants,
  people,
  scheduledContacts,
} from "../../db/schema";
import {
  createFakeIntegrations,
  type FakeIntegrations,
} from "../../integrations/fakes";
import { createTestDb } from "../../test-utils/db";
import { goodbyeSms, headsUpSms } from "./countdown.service";
import { runSchedulerTick } from "./scheduler.service";
import { fromToronto } from "./toronto-time";

let db: Db;
let fakes: FakeIntegrations;
const HOUR = 3_600_000;
const eventDate = fromToronto(2026, 12, 24, 12 * 60);
const deadline = fromToronto(2026, 12, 15, 23 * 60 + 59);
const headsUpAt = fromToronto(2026, 12, 8, 15 * 60);
const goodbyeAt = fromToronto(2026, 12, 23, 15 * 60);
const goodbyeMissedAt = fromToronto(2026, 12, 23, 18 * 60 + 30);

beforeEach(() => {
  db = createTestDb();
  fakes = createFakeIntegrations();
});

/** Asha, welcomed in November, in an active event with both dates set. */
function welcomedAsha(pref: "call" | "sms" | "important_only" = "call") {
  const eventId = db
    .insert(events)
    .values({
      name: "Family Christmas",
      status: "active",
      eventDate: eventDate.toISOString(),
      giftDeadline: deadline.toISOString(),
      location: "Nana's",
    })
    .returning()
    .get().id;
  const person = db
    .insert(people)
    .values({ name: "Asha", phone: "+14165550100" })
    .returning()
    .get();
  const id = db
    .insert(participants)
    .values({
      eventId,
      personId: person.id,
      contactPreference: pref,
      onboardedAt: fromToronto(2026, 11, 20, 14 * 60).toISOString(),
    })
    .returning()
    .get().id;
  return { id, eventId, phone: person.phone };
}
function tick(now: Date, goodbye = true) {
  return runSchedulerTick(
    db,
    {
      voice: fakes.voice,
      sms: fakes.sms,
      limits: { perPersonPerDay: 5, perDay: 300, live: 8 },
      goodbye,
    },
    now,
  );
}
function topics(kind: string) {
  return db
    .select()
    .from(scheduledContacts)
    .all()
    .filter((t) => t.kind === kind);
}
function answerLastCall() {
  const last = db.select().from(calls).all().at(-1);
  if (last) {
    db.update(calls)
      .set({ status: "completed" })
      .where(eq(calls.id, last.id))
      .run();
  }
}

describe("deadline heads-up", () => {
  test("queued 10 days out; one call a week before, then a text if missed", async () => {
    welcomedAsha();
    await tick(new Date(deadline.getTime() - 11 * 24 * HOUR));
    expect(topics("deadline_headsup")).toHaveLength(0);
    await tick(new Date(deadline.getTime() - 10 * 24 * HOUR));
    expect(topics("deadline_headsup")[0]).toMatchObject({
      status: "pending",
      dueAt: headsUpAt.toISOString(),
      urgency: "low",
    });

    await tick(headsUpAt);
    expect(fakes.voice.calls).toHaveLength(1);
    expect(fakes.voice.calls[0]?.dynamicVariables.call_reasons).toContain(
      "heads-up about the gift deadline",
    );
    expect(fakes.sms.sent).toHaveLength(0);

    await tick(new Date(headsUpAt.getTime() + 3 * HOUR));
    expect(fakes.sms.sent.map((m) => m.body)).toEqual([
      headsUpSms("Family Christmas", deadline),
    ]);
    expect(fakes.sms.sent[0]?.body).toContain("Tuesday, December 15");
    expect(topics("deadline_headsup")[0]?.status).toBe("done");
  });

  test("an answered call needs no text", async () => {
    welcomedAsha();
    await tick(new Date(deadline.getTime() - 10 * 24 * HOUR));
    await tick(headsUpAt);
    answerLastCall();
    await tick(new Date(headsUpAt.getTime() + 3 * HOUR));
    expect(fakes.sms.sent).toHaveLength(0);
    expect(topics("deadline_headsup")[0]?.status).toBe("done");
  });

  test("a text from them in the window covers it", async () => {
    const asha = welcomedAsha();
    await tick(new Date(deadline.getTime() - 10 * 24 * HOUR));
    db.insert(messages)
      .values({
        participantId: asha.id,
        channel: "sms",
        sender: "participant",
        body: "what's the budget again?",
        createdAt: new Date(headsUpAt.getTime() - 24 * HOUR).toISOString(),
      })
      .run();
    await tick(headsUpAt);
    expect(fakes.voice.calls).toHaveLength(0);
    expect(fakes.sms.sent).toHaveLength(0);
    expect(topics("deadline_headsup")[0]?.status).toBe("done");
  });

  test("a deadline moved away and back gets its heads-up", async () => {
    const asha = welcomedAsha("sms");
    await tick(new Date(deadline.getTime() - 10 * 24 * HOUR));
    db.update(events)
      .set({
        giftDeadline: fromToronto(2026, 12, 18, 23 * 60 + 59).toISOString(),
      })
      .run();
    await tick(new Date(deadline.getTime() - 10 * 24 * HOUR + HOUR));
    // A text while the other deadline was set doesn't cover this one.
    db.insert(messages)
      .values({
        participantId: asha.id,
        channel: "sms",
        sender: "participant",
        body: "thanks!",
        createdAt: new Date(
          deadline.getTime() - 10 * 24 * HOUR + 90 * 60_000,
        ).toISOString(),
      })
      .run();
    db.update(events).set({ giftDeadline: deadline.toISOString() }).run();
    await tick(new Date(deadline.getTime() - 10 * 24 * HOUR + 2 * HOUR));
    await tick(headsUpAt);
    expect(fakes.sms.sent.map((m) => m.body)).toEqual([
      headsUpSms("Family Christmas", deadline),
    ]);
  });

  test("texters get one text, including important-only", async () => {
    for (const pref of ["sms", "important_only"] as const) {
      db = createTestDb();
      fakes = createFakeIntegrations();
      welcomedAsha(pref);
      await tick(new Date(deadline.getTime() - 10 * 24 * HOUR));
      await tick(headsUpAt);
      expect(fakes.voice.calls).toHaveLength(0);
      expect(fakes.sms.sent).toHaveLength(1);
      expect(topics("deadline_headsup")[0]?.status).toBe("done");
    }
  });

  test("a call held by the call gap close to the deadline becomes the text", async () => {
    const asha = welcomedAsha();
    await tick(new Date(deadline.getTime() - 10 * 24 * HOUR));
    // Santa called on the 7th, so the gap holds the heads-up call to the 9th.
    db.insert(calls)
      .values({
        participantId: asha.id,
        direction: "outbound",
        createdAt: new Date(headsUpAt.getTime() - 20 * HOUR).toISOString(),
      })
      .run();
    await tick(headsUpAt);
    expect(fakes.voice.calls).toHaveLength(0);
    // Still down until 2 days before the deadline: it texts instead.
    await tick(fromToronto(2026, 12, 14, 12 * 60));
    expect(fakes.voice.calls).toHaveLength(0);
    expect(fakes.sms.sent).toHaveLength(1);
  });
});

describe("goodbye", () => {
  test("a call at 15:00 the day before, ignoring the call gap; a text at 18:30 if missed", async () => {
    const asha = welcomedAsha();
    db.insert(calls)
      .values({
        participantId: asha.id,
        direction: "outbound",
        createdAt: new Date(goodbyeAt.getTime() - 24 * HOUR).toISOString(),
      })
      .run();
    await tick(goodbyeAt);
    const goodbyeCall = fakes.voice.calls.find((c) =>
      String(c.dynamicVariables.call_reasons).includes(
        "this is your last call",
      ),
    );
    expect(goodbyeCall).toBeDefined();

    await tick(goodbyeMissedAt);
    expect(fakes.sms.sent.map((m) => m.body)).toContain(
      goodbyeSms("Family Christmas", "Nana's"),
    );
    expect(topics("goodbye")[0]?.status).toBe("done");
  });

  test("answering it means no text", async () => {
    welcomedAsha();
    await tick(goodbyeAt);
    answerLastCall();
    await tick(goodbyeMissedAt);
    expect(fakes.sms.sent.map((m) => m.body)).not.toContain(
      goodbyeSms("Family Christmas", "Nana's"),
    );
    expect(topics("goodbye")[0]?.status).toBe("done");
  });

  test("texters get the goodbye text at 15:00", async () => {
    welcomedAsha("sms");
    await tick(goodbyeAt);
    expect(fakes.voice.calls).toHaveLength(0);
    expect(fakes.sms.sent.map((m) => m.body)).toContain(
      "Ho ho ho! Family Christmas is tomorrow at Nana's. I'll still be here before the event, but I had fun being your Santa this year! Have fun tomorrow!",
    );
  });

  test("moving the event date moves it; clearing the date cancels it", async () => {
    welcomedAsha("sms");
    await tick(fromToronto(2026, 12, 1, 12 * 60));
    db.update(events)
      .set({ eventDate: fromToronto(2026, 12, 27, 12 * 60).toISOString() })
      .run();
    await tick(fromToronto(2026, 12, 1, 13 * 60));
    expect(topics("goodbye").map((t) => [t.status, t.dueAt])).toEqual([
      ["canceled", goodbyeAt.toISOString()],
      ["pending", fromToronto(2026, 12, 26, 15 * 60).toISOString()],
    ]);

    db.update(events).set({ eventDate: null }).run();
    await tick(fromToronto(2026, 12, 1, 14 * 60));
    expect(topics("goodbye").map((t) => t.status)).toEqual([
      "canceled",
      "canceled",
    ]);

    // Back to the first date: its goodbye is on again.
    db.update(events).set({ eventDate: eventDate.toISOString() }).run();
    await tick(fromToronto(2026, 12, 1, 15 * 60));
    expect(topics("goodbye").map((t) => [t.status, t.dueAt])).toEqual([
      ["pending", goodbyeAt.toISOString()],
      ["canceled", fromToronto(2026, 12, 26, 15 * 60).toISOString()],
    ]);
    await tick(goodbyeAt);
    expect(fakes.sms.sent.map((m) => m.body)).toContain(
      goodbyeSms("Family Christmas", "Nana's"),
    );
  });

  test("nothing once the event day has started", async () => {
    welcomedAsha();
    await tick(fromToronto(2026, 12, 24, 9 * 60));
    expect(topics("goodbye")).toHaveLength(0);
    expect(fakes.voice.calls).toHaveLength(0);
  });

  test("turned off: none queued, a pending one canceled, nothing sent", async () => {
    welcomedAsha();
    await tick(fromToronto(2026, 12, 1, 12 * 60));
    expect(topics("goodbye").map((t) => t.status)).toEqual(["pending"]);

    await tick(fromToronto(2026, 12, 1, 13 * 60), false);
    expect(topics("goodbye").map((t) => t.status)).toEqual(["canceled"]);
    await tick(goodbyeAt, false);
    await tick(goodbyeMissedAt, false);
    expect(fakes.voice.calls).toHaveLength(0);
    expect(fakes.sms.sent.map((m) => m.body)).not.toContain(
      goodbyeSms("Family Christmas", "Nana's"),
    );
  });

  test("turned off, a deadline near the event still gets its heads-up", async () => {
    const asha = welcomedAsha("sms");
    // The deadline two days before the event would be covered by the goodbye.
    db.update(events)
      .set({
        giftDeadline: fromToronto(2026, 12, 22, 23 * 60 + 59).toISOString(),
      })
      .where(eq(events.id, asha.eventId))
      .run();
    await tick(fromToronto(2026, 12, 13, 12 * 60));
    expect(topics("deadline_headsup")).toHaveLength(0);
    await tick(fromToronto(2026, 12, 13, 12 * 60), false);
    expect(topics("deadline_headsup")).toHaveLength(1);
  });
});
