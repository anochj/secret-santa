import { beforeEach, describe, expect, test } from "bun:test";
import { eq } from "drizzle-orm";
import type { Db } from "../../db/client";
import {
  calls,
  type EventStatus,
  events,
  pairings,
  participants,
  people,
  scheduledContacts,
  wishlistItems,
} from "../../db/schema";
import {
  createFakeIntegrations,
  type FakeIntegrations,
} from "../../integrations/fakes";
import { createTestDb } from "../../test-utils/db";
import { buildCallContext } from "../calls/calls.service";
import { startEvent } from "../events/events.service";
import { markRecipientSeen } from "../participants/participants.queries";
import { removeWishlistItems } from "../wishlist/wishlist.queries";
import { insertTopic } from "./scheduler.queries";
import {
  type CallLimits,
  runSchedulerTick,
  WISHLIST_FOLLOW_UP_SMS,
  WISHLIST_NUDGE_SMS,
} from "./scheduler.service";
import { fromToronto } from "./toronto-time";
import { queueWishlistNudge } from "./wishlist-nudge.service";

let db: Db;
let fakes: FakeIntegrations;
let limits: CallLimits;
// Tuesday 1 December 2026, 14:00 in Toronto.
const afternoon = fromToronto(2026, 12, 1, 14 * 60);

beforeEach(() => {
  db = createTestDb();
  fakes = createFakeIntegrations();
  limits = { perPersonPerDay: 5, perDay: 300, live: 8 };
});

let phoneCounter = 0;
function addParticipant(
  eventId: number,
  name: string,
  language: "en" | "ta" = "en",
) {
  const phone = `+1416555${String(phoneCounter++).padStart(4, "0")}`;
  const person = db
    .insert(people)
    .values({ name, phone, language })
    .returning()
    .get();
  const id = db
    .insert(participants)
    .values({ eventId, personId: person.id })
    .returning()
    .get().id;
  return { id, phone };
}
/** Asha gives to Bala, Bala to Chitra (Tamil), Chitra to Asha. */
function pairedEvent(status: EventStatus = "paired") {
  const eventId = db
    .insert(events)
    .values({ name: "Family Christmas", status })
    .returning()
    .get().id;
  const asha = addParticipant(eventId, "Asha");
  const bala = addParticipant(eventId, "Bala");
  const chitra = addParticipant(eventId, "Chitra", "ta");
  db.insert(pairings)
    .values([
      { eventId, giverId: asha.id, receiverId: bala.id },
      { eventId, giverId: bala.id, receiverId: chitra.id },
      { eventId, giverId: chitra.id, receiverId: asha.id },
    ])
    .run();
  return { eventId, asha, bala, chitra };
}
function tick(now: Date) {
  return runSchedulerTick(
    db,
    { voice: fakes.voice, sms: fakes.sms, limits },
    now,
  );
}
function topic(participantId: number) {
  return db
    .select()
    .from(scheduledContacts)
    .where(eq(scheduledContacts.participantId, participantId))
    .get();
}

describe("startEvent", () => {
  test("only works from paired, makes the event active and queues welcomes", () => {
    const { eventId, asha } = pairedEvent();
    expect(startEvent(db, eventId, afternoon)).toEqual({ ok: true, queued: 3 });
    expect(
      db.select().from(events).where(eq(events.id, eventId)).get()?.status,
    ).toBe("active");
    expect(topic(asha.id)).toMatchObject({
      kind: "welcome",
      status: "pending",
      attempts: 0,
      dueAt: afternoon.toISOString(),
    });
    expect(startEvent(db, eventId, afternoon)).toEqual({
      ok: false,
      error: "not_paired",
    });
    expect(startEvent(db, 999, afternoon)).toEqual({
      ok: false,
      error: "event_not_found",
    });
  });

  test("a draft event can't start", () => {
    const { eventId } = pairedEvent("draft");
    expect(startEvent(db, eventId, afternoon)).toEqual({
      ok: false,
      error: "not_paired",
    });
  });
});

describe("runSchedulerTick", () => {
  test("calls everyone after Start with their own context", async () => {
    const { eventId, bala, chitra } = pairedEvent();
    startEvent(db, eventId, afternoon);
    await tick(afternoon);

    expect(fakes.voice.calls).toHaveLength(3);
    const toBala = fakes.voice.calls.find((c) => c.to === bala.phone);
    expect(toBala?.dynamicVariables.recipient_name).toBe("Chitra");
    expect(toBala?.dynamicVariables.needs_welcome).toBe("yes");
    expect(toBala?.prompt).toContain("You're buying for Chitra.");
    expect(toBala?.prompt).toContain("You called Bala");
    expect(toBala?.dynamicVariables.call_reasons).toBe(
      "- To welcome them and tell them who they're buying for.",
    );
    expect(toBala?.dynamicVariables.first_message).toBe(
      "Hi, it's Santa, calling for Bala about the Family Christmas Secret Santa. Is that you?",
    );
    expect(JSON.stringify(toBala)).not.toContain("Asha");
    expect(fakes.voice.calls.find((c) => c.to === chitra.phone)?.language).toBe(
      "ta",
    );
    expect(toBala?.language).toBe("en");

    const call = db.select().from(calls).get();
    expect(call?.direction).toBe("outbound");
    // Next, the missed-call text an hour on.
    expect(topic(bala.id)?.attempts).toBe(1);
    expect(topic(bala.id)?.dueAt).toBe(
      fromToronto(2026, 12, 1, 15 * 60).toISOString(),
    );

    // Nothing else is due, so the next minute does nothing.
    await tick(new Date(afternoon.getTime() + 60_000));
    expect(fakes.voice.calls).toHaveLength(3);
  });

  test("never calls in quiet hours; waits until they end", async () => {
    const { eventId, asha } = pairedEvent();
    const lateEvening = fromToronto(2026, 12, 1, 22 * 60);
    startEvent(db, eventId, lateEvening);
    await tick(lateEvening);

    expect(fakes.voice.calls).toHaveLength(0);
    expect(topic(asha.id)?.dueAt).toBe(
      fromToronto(2026, 12, 2, 9 * 60).toISOString(),
    );
  });

  test("a welcome is done once they're onboarded, without another call", async () => {
    const { eventId, asha } = pairedEvent();
    startEvent(db, eventId, afternoon);
    db.update(participants)
      .set({ onboardedAt: afternoon.toISOString() })
      .where(eq(participants.id, asha.id))
      .run();
    await tick(afternoon);

    expect(fakes.voice.calls.map((c) => c.to)).not.toContain(asha.phone);
    expect(topic(asha.id)?.status).toBe("done");
  });

  /** Only Bala's welcome stays pending, so the others don't get in the way. */
  function onlyBalaWelcome(eventId: number, bala: { id: number }) {
    startEvent(db, eventId, afternoon);
    db.update(scheduledContacts)
      .set({ status: "canceled" })
      .where(eq(scheduledContacts.kind, "welcome"))
      .run();
    db.update(scheduledContacts)
      .set({ status: "pending" })
      .where(eq(scheduledContacts.participantId, bala.id))
      .run();
  }
  /** Ticks at each due time of Bala's welcome until it's over. */
  async function runWelcome(balaId: number) {
    const contacts: { kind: string; at: Date }[] = [];
    for (let i = 0; i < 20; i++) {
      const row = topic(balaId);
      if (row?.status !== "pending") break;
      const at = new Date(row.dueAt);
      const callsBefore = fakes.voice.calls.length;
      const smsBefore = fakes.sms.sent.length;
      await tick(at);
      if (fakes.voice.calls.length > callsBefore)
        contacts.push({ kind: "call", at });
      if (fakes.sms.sent.length > smsBefore) contacts.push({ kind: "sms", at });
    }
    return contacts;
  }
  function participantRow(id: number) {
    return db.select().from(participants).where(eq(participants.id, id)).get();
  }

  test("two calls a day apart, a text after the first, then the welcome by text", async () => {
    const { eventId, bala, chitra } = pairedEvent();
    // Chitra, whom Bala buys for, has a list.
    db.insert(wishlistItems)
      .values([
        { participantId: chitra.id, description: "Wool socks" },
        { participantId: chitra.id, description: "A novel" },
      ])
      .run();
    onlyBalaWelcome(eventId, bala);
    const contacts = await runWelcome(bala.id);

    // Tuesday 14:00 at Start, the text an hour on, then Wednesday's evening
    // slot and the welcome text an hour after that.
    expect(contacts).toEqual([
      { kind: "call", at: afternoon },
      { kind: "sms", at: fromToronto(2026, 12, 1, 15 * 60) },
      { kind: "call", at: fromToronto(2026, 12, 2, 18 * 60 + 30) },
      { kind: "sms", at: fromToronto(2026, 12, 2, 19 * 60 + 30) },
    ]);
    const [missed, welcome] = fakes.sms.sent.map((s) => s.body);
    expect(missed).toContain("you didn't pick up");
    // The missed text doesn't give away the pairing.
    expect(missed).not.toContain("Chitra");
    expect(welcome).toContain("you're buying for Chitra!");
    expect(welcome).toContain("Wool socks; A novel");
    // Never the person who has Bala.
    expect(welcome).not.toContain("Asha");

    // The text counts as the welcome: no more welcome calls, the wishlist
    // nudge starts, and Chitra's list counts as heard.
    expect(topic(bala.id)?.status).toBe("done");
    const row = participantRow(bala.id);
    expect(row?.onboardedAt).toBe(contacts[3]?.at.toISOString());
    expect(row?.recipientSeenItemId).not.toBeNull();
    const kinds = db
      .select({
        kind: scheduledContacts.kind,
        status: scheduledContacts.status,
      })
      .from(scheduledContacts)
      .where(eq(scheduledContacts.participantId, bala.id))
      .all();
    expect(kinds).toContainEqual({ kind: "wishlist_nudge", status: "pending" });
    expect(fakes.voice.calls).toHaveLength(2);
  });

  test("no 'you didn't pick up' text when they talked on the first call", async () => {
    const { eventId, bala } = pairedEvent();
    onlyBalaWelcome(eventId, bala);
    await tick(afternoon);
    // Bala answered but wasn't somewhere private, so no reveal yet.
    db.update(calls).set({ status: "completed" }).run();
    await tick(fromToronto(2026, 12, 1, 15 * 60));

    expect(fakes.sms.sent).toHaveLength(0);
    // The second call is still on for tomorrow.
    expect(topic(bala.id)?.attempts).toBe(2);
    expect(topic(bala.id)?.dueAt).toBe(
      fromToronto(2026, 12, 2, 18 * 60 + 30).toISOString(),
    );
  });

  test("a failed welcome text retries, and records nothing until it's sent", async () => {
    const { asha } = pairedEvent("active");
    insertTopic(db, {
      participantId: asha.id,
      kind: "welcome",
      dedupeKey: "welcome:a",
      dueAt: afternoon,
    });
    db.update(scheduledContacts).set({ attempts: 3 }).run();
    fakes.sms.failNext = new Error("Twilio is down");
    await tick(afternoon);

    expect(topic(asha.id)?.status).toBe("pending");
    expect(topic(asha.id)?.lastError).not.toBeNull();
    expect(participantRow(asha.id)?.onboardedAt).toBeNull();
  });

  test("on a short event the second call is dropped for the welcome text", async () => {
    const { eventId, bala } = pairedEvent();
    // Wednesday noon, before the second call's evening slot.
    db.update(events)
      .set({ giftDeadline: fromToronto(2026, 12, 2, 12 * 60).toISOString() })
      .run();
    onlyBalaWelcome(eventId, bala);
    const contacts = await runWelcome(bala.id);

    expect(contacts.map((c) => c.kind)).toEqual(["call", "sms", "sms"]);
    expect(fakes.sms.sent[1]?.body).toContain("you're buying for Chitra!");
    expect(topic(bala.id)?.status).toBe("done");
  });

  test("a welcome left at an old six-call step gets the welcome text", async () => {
    const { asha } = pairedEvent("active");
    insertTopic(db, {
      participantId: asha.id,
      kind: "welcome",
      dedupeKey: "welcome:a",
      dueAt: afternoon,
    });
    // Step 5 of the old plan: a fourth call, past this plan's end.
    db.update(scheduledContacts).set({ attempts: 5 }).run();
    await tick(afternoon);

    expect(fakes.voice.calls).toHaveLength(0);
    expect(fakes.sms.sent.map((s) => s.body)).toEqual([
      expect.stringContaining("you're buying for Bala!"),
    ]);
    expect(topic(asha.id)?.status).toBe("done");
    expect(topic(asha.id)?.payload).toEqual({ byText: true });
  });

  test("a welcome call held past the gift deadline becomes the welcome text", async () => {
    const { asha } = pairedEvent("active");
    db.update(events)
      .set({
        giftDeadline: new Date(afternoon.getTime() - 3_600_000).toISOString(),
      })
      .run();
    // The second call was due before the deadline but held until after it.
    insertTopic(db, {
      participantId: asha.id,
      kind: "welcome",
      dedupeKey: "welcome:a",
      dueAt: new Date(afternoon.getTime() - 2 * 3_600_000),
    });
    db.update(scheduledContacts).set({ attempts: 2 }).run();
    await tick(afternoon);

    expect(fakes.voice.calls).toHaveLength(0);
    expect(fakes.sms.sent.map((s) => s.body)).toEqual([
      expect.stringContaining("you're buying for Bala!"),
    ]);
    expect(topic(asha.id)?.status).toBe("done");
  });

  test("a due callback triggers one call that also counts as a welcome attempt", async () => {
    const { asha } = pairedEvent("active");
    insertTopic(db, {
      participantId: asha.id,
      kind: "welcome",
      dedupeKey: "welcome:a",
      dueAt: new Date(afternoon.getTime() + 3 * 24 * 3_600_000),
    });
    insertTopic(db, {
      participantId: asha.id,
      kind: "callback",
      dedupeKey: "callback:a",
      dueAt: afternoon,
    });
    await tick(afternoon);

    expect(fakes.voice.calls).toHaveLength(1);
    // Asha and the person she's buying for.
    expect(fakes.voice.calls[0]?.keywords).toEqual(["Asha", "Bala"]);
    expect(fakes.voice.calls[0]?.dynamicVariables.call_reasons).toBe(
      [
        "- To welcome them and tell them who they're buying for.",
        "- They asked Santa to call back around now. What you remember may say why.",
      ].join("\n"),
    );
    const rows = db
      .select()
      .from(scheduledContacts)
      .where(eq(scheduledContacts.participantId, asha.id))
      .all();
    expect(rows.find((r) => r.kind === "callback")?.status).toBe("done");
    expect(rows.find((r) => r.kind === "welcome")?.attempts).toBe(1);
  });

  test("the per-person cap postpones an hour; the instance cap stops the tick", async () => {
    const { eventId, asha } = pairedEvent();
    startEvent(db, eventId, afternoon);

    limits = { perPersonPerDay: 0, perDay: 300, live: 8 };
    await tick(afternoon);
    expect(fakes.voice.calls).toHaveLength(0);
    expect(topic(asha.id)?.dueAt).toBe(
      new Date(afternoon.getTime() + 3_600_000).toISOString(),
    );

    limits = { perPersonPerDay: 5, perDay: 1, live: 8 };
    const later = new Date(afternoon.getTime() + 3_600_000);
    await tick(later);
    // One call fits under the instance cap; the other two wait for the next tick.
    expect(fakes.voice.calls).toHaveLength(1);
    const attempts = db
      .select({ n: scheduledContacts.attempts })
      .from(scheduledContacts)
      .all()
      .map((r) => r.n);
    expect(attempts.sort()).toEqual([0, 0, 1]);
  });

  test("past the instance cap, calls wait but texts still go out", async () => {
    const { asha, bala } = pairedEvent("active");
    // Asha's welcome call is due first; Bala is at the missed-call text.
    insertTopic(db, {
      participantId: asha.id,
      kind: "welcome",
      dedupeKey: "welcome:a",
      dueAt: new Date(afternoon.getTime() - 60_000),
    });
    insertTopic(db, {
      participantId: bala.id,
      kind: "welcome",
      dedupeKey: "welcome:b",
      dueAt: afternoon,
    });
    db.update(scheduledContacts)
      .set({ attempts: 1 })
      .where(eq(scheduledContacts.participantId, bala.id))
      .run();

    limits = { perPersonPerDay: 5, perDay: 0, live: 8 };
    await tick(afternoon);

    expect(fakes.voice.calls).toHaveLength(0);
    expect(topic(asha.id)?.attempts).toBe(0);
    expect(fakes.sms.sent.map((s) => s.to)).toEqual([bala.phone]);
    expect(topic(bala.id)?.attempts).toBe(2);
  });

  test("at the live cap, a Start's welcomes wait for a call to end", async () => {
    const { eventId } = pairedEvent();
    startEvent(db, eventId, afternoon);
    limits = { ...limits, live: 2 };

    await tick(afternoon);
    expect(fakes.voice.calls).toHaveLength(2);
    const waiting = db
      .select()
      .from(scheduledContacts)
      .where(eq(scheduledContacts.attempts, 0))
      .all();
    // The third welcome stays due as it was, for the next tick.
    expect(waiting).toHaveLength(1);
    expect(waiting[0]?.dueAt).toBe(afternoon.toISOString());

    const minuteLater = new Date(afternoon.getTime() + 60_000);
    await tick(minuteLater);
    expect(fakes.voice.calls).toHaveLength(2);

    // A post-call webhook ends the first call, freeing its slot.
    const first = db.select().from(calls).get();
    db.update(calls)
      .set({ endedAt: minuteLater.toISOString() })
      .where(eq(calls.id, first?.id ?? 0))
      .run();
    await tick(new Date(minuteLater.getTime() + 60_000));
    expect(fakes.voice.calls).toHaveLength(3);
  });

  test("inbound calls take a live slot until 20 minutes without a webhook", async () => {
    const { eventId, bala } = pairedEvent();
    startEvent(db, eventId, afternoon);
    limits = { ...limits, live: 1 };
    db.insert(calls)
      .values({
        participantId: bala.id,
        direction: "inbound",
        status: "in_progress",
        startedAt: afternoon.toISOString(),
      })
      .run();

    await tick(afternoon);
    expect(fakes.voice.calls).toHaveLength(0);

    await tick(new Date(afternoon.getTime() + 20 * 60_000));
    expect(fakes.voice.calls).toHaveLength(0);

    // No post-call webhook came, so the call stops counting.
    await tick(new Date(afternoon.getTime() + 20 * 60_000 + 1));
    expect(fakes.voice.calls).toHaveLength(1);
  });

  test("a failed call start retries in 30 minutes without using a step", async () => {
    const { eventId, asha } = pairedEvent();
    startEvent(db, eventId, afternoon);
    fakes.voice.failNext = new Error("ElevenLabs down");
    await tick(afternoon);

    const row = topic(asha.id);
    expect(row?.attempts).toBe(0);
    expect(row?.lastError).toBe("ElevenLabs down");
    expect(row?.dueAt).toBe(
      new Date(afternoon.getTime() + 30 * 60_000).toISOString(),
    );
  });

  test("topics of an archived event are canceled", async () => {
    const { eventId, asha } = pairedEvent();
    startEvent(db, eventId, afternoon);
    db.update(events).set({ status: "archived" }).run();
    await tick(afternoon);
    expect(fakes.voice.calls).toHaveLength(0);
    expect(topic(asha.id)?.status).toBe("canceled");
  });
});

describe("wishlist nudges", () => {
  const DAY = 24 * 3_600_000;
  /** Bala, welcomed this afternoon, four weeks before the gift deadline. */
  function welcomedBala(pref: "call" | "sms" | null = "call") {
    const { asha, bala } = pairedEvent("active");
    db.update(events)
      .set({
        giftDeadline: new Date(afternoon.getTime() + 28 * DAY).toISOString(),
      })
      .run();
    db.update(participants)
      .set({ onboardedAt: afternoon.toISOString(), contactPreference: pref })
      .where(eq(participants.id, bala.id))
      .run();
    queueWishlistNudge(db, bala.id);
    return { asha, bala };
  }
  function nudge(participantId: number) {
    return db
      .select()
      .from(scheduledContacts)
      .where(eq(scheduledContacts.participantId, participantId))
      .all()
      .find((t) => t.kind === "wishlist_nudge");
  }
  /** Ticks at each due time until the nudge is over; what Santa did. */
  async function runNudge(participantId: number, before?: (n: number) => void) {
    const done: string[] = [];
    for (let n = 0; n < 10; n++) {
      const row = nudge(participantId);
      if (row?.status !== "pending") break;
      before?.(n);
      const callsBefore = fakes.voice.calls.length;
      const smsBefore = fakes.sms.sent.length;
      await tick(new Date(row.dueAt));
      if (fakes.voice.calls.length > callsBefore) done.push("call");
      if (fakes.sms.sent.length > smsBefore) done.push("sms");
    }
    return done;
  }

  test("an empty list gets a text, then calls, then the nudge is exhausted", async () => {
    const { bala } = welcomedBala();
    expect(await runNudge(bala.id)).toEqual(["sms", "call", "call", "call"]);
    expect(fakes.sms.sent.map((m) => m.body)).toEqual([WISHLIST_NUDGE_SMS]);
    expect(fakes.voice.calls[0]?.dynamicVariables.call_reasons).toContain(
      "wishlist is still empty",
    );
    expect(nudge(bala.id)?.status).toBe("exhausted");
  });

  test("a late first text still leaves 2 days before the first call", async () => {
    const { bala } = welcomedBala();
    // Down for 10 days: the text goes out after the first call was planned.
    const late = new Date(afternoon.getTime() + 15 * DAY);
    await tick(late);
    expect(fakes.sms.sent.map((m) => m.body)).toEqual([WISHLIST_NUDGE_SMS]);
    const next = nudge(bala.id);
    expect(next?.status).toBe("pending");
    expect(Date.parse(next?.dueAt ?? "")).toBeGreaterThanOrEqual(
      late.getTime() + 2 * DAY,
    );
    await tick(new Date(late.getTime() + 60_000));
    expect(fakes.voice.calls).toHaveLength(0);
  });

  test("answering the last call ends it done, not exhausted", async () => {
    const { bala } = welcomedBala();
    const done = await runNudge(bala.id, (n) => {
      const last = db.select().from(calls).all().at(-1);
      if (n === 4 && last) callOutcome(last.id, "completed");
    });
    expect(done).toEqual(["sms", "call", "call", "call"]);
    expect(nudge(bala.id)?.status).toBe("done");
  });

  test("a call for something else covers a due nudge text", async () => {
    const { bala } = welcomedBala();
    const textDue = new Date(nudge(bala.id)?.dueAt ?? "");
    insertTopic(db, {
      participantId: bala.id,
      kind: "callback",
      dedupeKey: "callback:b",
      dueAt: textDue,
    });
    await tick(textDue);
    expect(fakes.voice.calls).toHaveLength(1);
    expect(nudge(bala.id)?.attempts).toBe(1);

    // The next minute doesn't text about the same thing.
    await tick(new Date(textDue.getTime() + 60_000));
    expect(fakes.sms.sent).toHaveLength(0);
  });

  test("a capped call doesn't hold back a due nudge text", async () => {
    const { bala } = welcomedBala();
    const textDue = new Date(nudge(bala.id)?.dueAt ?? "");
    insertTopic(db, {
      participantId: bala.id,
      kind: "callback",
      dedupeKey: "callback:b",
      dueAt: textDue,
    });
    limits = { perPersonPerDay: 0, perDay: 300, live: 8 };
    await tick(textDue);
    expect(fakes.voice.calls).toHaveLength(0);
    expect(fakes.sms.sent.map((m) => m.body)).toEqual([WISHLIST_NUDGE_SMS]);
    expect(nudge(bala.id)?.attempts).toBe(1);
  });

  test("a call after the plan's last step doesn't ask again", async () => {
    const { bala } = welcomedBala();
    for (let n = 0; n < 4; n++) {
      await tick(new Date(Date.parse(nudge(bala.id)?.dueAt ?? "")));
    }
    // Settling after the last call, a callback comes due.
    expect(nudge(bala.id)).toMatchObject({ status: "pending", attempts: 4 });
    const during = new Date(
      Date.parse(nudge(bala.id)?.dueAt ?? "") - 3_600_000,
    );
    insertTopic(db, {
      participantId: bala.id,
      kind: "callback",
      dedupeKey: "callback:b",
      dueAt: during,
    });
    await tick(during);
    expect(fakes.voice.calls).toHaveLength(4);
    expect(
      fakes.voice.calls.at(-1)?.dynamicVariables.call_reasons,
    ).not.toContain("wishlist");
  });

  test("adding an item stops it", async () => {
    const { bala } = welcomedBala();
    const done = await runNudge(bala.id, (n) => {
      if (n === 1) {
        db.insert(wishlistItems)
          .values({ participantId: bala.id, description: "Socks" })
          .run();
      }
    });
    expect(done).toEqual(["sms"]);
    expect(nudge(bala.id)?.status).toBe("done");
  });

  /** What post-call processing records once extraction has run. */
  function callOutcome(callId: number, status: "completed" | "no_answer") {
    db.update(calls).set({ status }).where(eq(calls.id, callId)).run();
  }

  test("talking with Santa on one of its calls stops it, even with no items", async () => {
    const { bala } = welcomedBala();
    const done = await runNudge(bala.id, (n) => {
      const call = db.select().from(calls).get();
      if (n === 2 && call) callOutcome(call.id, "completed");
    });
    expect(done).toEqual(["sms", "call"]);
    expect(nudge(bala.id)?.status).toBe("done");
  });

  test("a call screener or voicemail doesn't stop it", async () => {
    const { bala } = welcomedBala();
    const done = await runNudge(bala.id, () => {
      for (const call of db.select().from(calls).all()) {
        callOutcome(call.id, "no_answer");
      }
    });
    expect(done).toEqual(["sms", "call", "call", "call"]);
    expect(nudge(bala.id)?.status).toBe("exhausted");
  });

  test("calling Santa themselves and talking stops it too", async () => {
    const { bala } = welcomedBala();
    db.insert(calls)
      .values({
        participantId: bala.id,
        direction: "inbound",
        status: "completed",
        createdAt: new Date(afternoon.getTime() + DAY).toISOString(),
      })
      .run();
    expect(await runNudge(bala.id)).toEqual([]);
    expect(nudge(bala.id)?.status).toBe("done");
  });

  test("saying they'd rather be surprised stops it", async () => {
    const { bala } = welcomedBala();
    db.update(participants)
      .set({ surpriseMeAt: afternoon.toISOString() })
      .where(eq(participants.id, bala.id))
      .run();
    expect(await runNudge(bala.id)).toEqual([]);
    expect(nudge(bala.id)?.status).toBe("done");
  });

  test("a text-only person gets one follow-up text instead of calls", async () => {
    const { bala } = welcomedBala("sms");
    expect(await runNudge(bala.id)).toEqual(["sms", "sms"]);
    expect(fakes.sms.sent.map((m) => m.body)).toEqual([
      WISHLIST_NUDGE_SMS,
      WISHLIST_FOLLOW_UP_SMS,
    ]);
    expect(nudge(bala.id)?.status).toBe("exhausted");
  });

  test("any call while it's pending brings up the wishlist", async () => {
    const { bala } = welcomedBala();
    insertTopic(db, {
      participantId: bala.id,
      kind: "callback",
      dedupeKey: "callback:b",
      dueAt: new Date(afternoon.getTime() + DAY),
    });
    await tick(new Date(afternoon.getTime() + DAY));
    expect(fakes.voice.calls[0]?.dynamicVariables.call_reasons).toContain(
      "wishlist is still empty",
    );
    // The text isn't due yet, so the nudge keeps its place.
    expect(nudge(bala.id)?.attempts).toBe(0);
  });

  test("nothing is queued for someone with items or no time left", () => {
    const { asha, bala } = pairedEvent("active");
    db.update(participants).set({ onboardedAt: afternoon.toISOString() }).run();
    db.insert(wishlistItems)
      .values({ participantId: asha.id, description: "Mug" })
      .run();
    queueWishlistNudge(db, asha.id);
    expect(nudge(asha.id)).toBeUndefined();

    db.update(events)
      .set({
        giftDeadline: new Date(afternoon.getTime() + 4 * DAY).toISOString(),
      })
      .run();
    queueWishlistNudge(db, bala.id);
    expect(nudge(bala.id)).toBeUndefined();
  });
});

describe("recipient updates", () => {
  const HOUR = 3_600_000;
  const DAY = 24 * HOUR;
  /** Asha, welcomed yesterday when Bala's list was empty, buys for Bala. */
  function welcomedAsha(pref: "call" | "sms" | "important_only" = "call") {
    const { asha, bala } = pairedEvent("active");
    db.update(participants)
      .set({
        onboardedAt: new Date(afternoon.getTime() - DAY).toISOString(),
        contactPreference: pref,
        recipientSeenItemId: 0,
      })
      .where(eq(participants.id, asha.id))
      .run();
    return { asha, bala };
  }
  function addItem(participantId: number, description: string) {
    return db
      .insert(wishlistItems)
      .values({ participantId, description })
      .returning()
      .get();
  }
  function updates(participantId: number) {
    return db
      .select()
      .from(scheduledContacts)
      .where(eq(scheduledContacts.participantId, participantId))
      .all()
      .filter((t) => t.kind === "recipient_update");
  }
  const later = (ms: number) => new Date(afternoon.getTime() + ms);

  test("a burst of new items becomes one call two hours on", async () => {
    const { asha, bala } = welcomedAsha();
    const book = addItem(bala.id, "Old book");
    markRecipientSeen(db, asha.id, book.id, afternoon);
    addItem(bala.id, "Socks");
    await tick(afternoon);
    const scarf = addItem(bala.id, "Scarf");
    await tick(later(30 * 60_000));
    expect(updates(asha.id)).toHaveLength(1);
    expect(fakes.voice.calls).toHaveLength(0);

    await tick(later(2 * HOUR));
    expect(fakes.voice.calls).toHaveLength(1);
    const vars = fakes.voice.calls[0]?.dynamicVariables;
    expect(vars?.call_reasons).toContain("changed their wishlist");
    expect(vars?.recipient_wishlist).toBe(
      "1. Old book\n2. Socks (new)\n3. Scarf (new)",
    );
    expect(updates(asha.id)[0]?.status).toBe("done");
    // The call remembers what its context showed, for post-call.
    expect(db.select().from(calls).get()?.recipientSeenItemId).toBe(scarf.id);
  });

  test("a missed call isn't retried, but the items stay new until a later addition", async () => {
    const { asha, bala } = welcomedAsha();
    addItem(bala.id, "Socks");
    await tick(afternoon);
    await tick(later(2 * HOUR));
    expect(fakes.voice.calls).toHaveLength(1);

    // Nobody picked up: no post-call talk, so nothing is marked heard.
    await tick(later(3 * DAY));
    expect(updates(asha.id)).toHaveLength(1);
    expect(fakes.voice.calls).toHaveLength(1);
    expect(buildCallContext(db, asha.id).recipient_wishlist).toBe(
      "1. Socks (new)",
    );

    addItem(bala.id, "Gloves");
    await tick(later(3 * DAY + HOUR));
    expect(updates(asha.id)).toHaveLength(2);
    await tick(later(3 * DAY + 3 * HOUR));
    expect(fakes.voice.calls).toHaveLength(2);
    expect(fakes.voice.calls[1]?.dynamicVariables.recipient_wishlist).toBe(
      "1. Socks (new)\n2. Gloves (new)",
    );
  });

  test("items added while an update waits share its one try", async () => {
    const { asha, bala } = welcomedAsha();
    addItem(bala.id, "Socks");
    await tick(afternoon);
    addItem(bala.id, "Scarf");
    await tick(later(HOUR));
    await tick(later(2 * HOUR));
    expect(fakes.voice.calls).toHaveLength(1);
    // Missed. Days later, with nothing added since, no second call.
    for (const d of [1, 3, 5]) await tick(later(d * DAY));
    expect(fakes.voice.calls).toHaveLength(1);
    expect(updates(asha.id)).toHaveLength(1);
  });

  test("a text names every new item, and they're all heard", async () => {
    const { asha, bala } = welcomedAsha("sms");
    for (const item of ["Socks", "Scarf", "Mug", "Gloves"]) {
      addItem(bala.id, item);
    }
    await tick(afternoon);
    await tick(later(2 * HOUR));
    expect(fakes.sms.sent.map((m) => m.body)).toEqual([
      "Santa here! The person you're buying for added to their wishlist: Socks; Scarf; Mug; Gloves. Text me if you'd like to ask them anything.",
    ]);
    expect(buildCallContext(db, asha.id).recipient_wishlist).toBe(
      "1. Socks\n2. Scarf\n3. Mug\n4. Gloves",
    );
    await tick(later(5 * HOUR));
    expect(fakes.sms.sent).toHaveLength(1);
    expect(updates(asha.id)).toHaveLength(1);
  });

  test("a giver who prefers texts gets one that never names the recipient", async () => {
    for (const pref of ["sms", "important_only"] as const) {
      db = createTestDb();
      fakes = createFakeIntegrations();
      const { asha, bala } = welcomedAsha(pref);
      addItem(bala.id, "Socks");
      await tick(afternoon);
      await tick(later(2 * HOUR));
      expect(fakes.voice.calls).toHaveLength(0);
      expect(fakes.sms.sent.map((m) => [m.to, m.body])).toEqual([
        [
          asha.phone,
          "Santa here! The person you're buying for added to their wishlist: Socks. Text me if you'd like to ask them anything.",
        ],
      ]);
      expect(fakes.sms.sent[0]?.body).not.toContain("Bala");
      expect(updates(asha.id)[0]?.status).toBe("done");
      expect(buildCallContext(db, asha.id).recipient_wishlist).toBe("1. Socks");
    }
  });

  test("taking off an item they'd heard about texts them once", async () => {
    const { asha, bala } = welcomedAsha("sms");
    const socks = addItem(bala.id, "Socks");
    markRecipientSeen(db, asha.id, socks.id, afternoon);
    removeWishlistItems(db, bala.id, [socks.id], later(HOUR));
    await tick(later(HOUR));
    expect(fakes.sms.sent).toHaveLength(0);
    await tick(later(3 * HOUR));
    expect(fakes.sms.sent.map((m) => m.body)).toEqual([
      "Santa here! The person you're buying for took this off their wishlist: Socks. Text me if you'd like to ask them anything.",
    ]);
    await tick(later(6 * HOUR));
    expect(fakes.sms.sent).toHaveLength(1);
    expect(updates(asha.id)).toHaveLength(1);
  });

  test("editing an item (removed and added back with a size) isn't a removal", async () => {
    const { asha, bala } = welcomedAsha("sms");
    const sweater = addItem(bala.id, "Grey sweater");
    markRecipientSeen(db, asha.id, sweater.id, afternoon);
    removeWishlistItems(db, bala.id, [sweater.id], later(HOUR));
    db.insert(wishlistItems)
      .values({
        participantId: bala.id,
        description: "Grey sweater, size M",
        createdAt: later(HOUR).toISOString(),
      })
      .run();
    await tick(later(HOUR));
    await tick(later(3 * HOUR));
    expect(fakes.sms.sent.map((m) => m.body)).toEqual([
      "Santa here! The person you're buying for added to their wishlist: Grey sweater, size M. Text me if you'd like to ask them anything.",
    ]);
  });

  test("two different items with the same name aren't an edit", async () => {
    const { asha, bala } = welcomedAsha("sms");
    const first = db
      .insert(wishlistItems)
      .values({
        participantId: bala.id,
        description: "Amazon item",
        url: "https://a.co/1",
      })
      .returning()
      .get();
    db.insert(wishlistItems)
      .values({
        participantId: bala.id,
        description: "Amazon item",
        url: "https://a.co/2",
      })
      .run();
    markRecipientSeen(db, asha.id, first.id + 1, afternoon);
    removeWishlistItems(db, bala.id, [first.id], later(HOUR));
    await tick(later(HOUR));
    await tick(later(3 * HOUR));
    expect(fakes.sms.sent[0]?.body).toContain(
      "took this off their wishlist: Amazon item",
    );
  });

  test("a missed call about a removal isn't followed by another", async () => {
    const { asha, bala } = welcomedAsha();
    const socks = addItem(bala.id, "Socks");
    markRecipientSeen(db, asha.id, socks.id, afternoon);
    addItem(bala.id, "Scarf");
    await tick(later(HOUR));
    // Socks go while the update for the scarf waits.
    removeWishlistItems(db, bala.id, [socks.id], later(2 * HOUR));
    await tick(later(3 * HOUR));
    expect(fakes.voice.calls).toHaveLength(1);
    // Nobody picked up.
    await tick(later(4 * DAY));
    expect(fakes.voice.calls).toHaveLength(1);
    expect(updates(asha.id)).toHaveLength(1);
  });

  test("a call names what was taken off", async () => {
    const { asha, bala } = welcomedAsha();
    const socks = addItem(bala.id, "Socks");
    addItem(bala.id, "Scarf");
    markRecipientSeen(db, asha.id, socks.id + 1, afternoon);
    removeWishlistItems(db, bala.id, [socks.id], later(HOUR));
    await tick(later(HOUR));
    await tick(later(3 * HOUR));
    const vars = fakes.voice.calls[0]?.dynamicVariables;
    expect(vars?.call_reasons).toContain("anything taken off their list");
    expect(vars?.recipient_wishlist).toBe(
      "1. Scarf\nTaken off their list since you last heard: Socks",
    );
  });

  test("nothing about an item they never heard of, or one gone before they last heard", async () => {
    const { asha, bala } = welcomedAsha("sms");
    // Added and taken off before Asha heard about it.
    const socks = addItem(bala.id, "Socks");
    removeWishlistItems(db, bala.id, [socks.id], afternoon);
    // Heard about, then taken off, then Asha texted and saw the list.
    const scarf = addItem(bala.id, "Scarf");
    markRecipientSeen(db, asha.id, scarf.id, later(HOUR));
    removeWishlistItems(db, bala.id, [scarf.id], later(2 * HOUR));
    markRecipientSeen(db, asha.id, scarf.id, later(3 * HOUR));
    await tick(later(3 * HOUR));
    await tick(later(6 * HOUR));
    expect(updates(asha.id)).toHaveLength(0);
    expect(fakes.sms.sent).toHaveLength(0);
  });

  test("talking or texting before it's due covers it", async () => {
    const { asha, bala } = welcomedAsha();
    const socks = addItem(bala.id, "Socks");
    await tick(afternoon);
    markRecipientSeen(db, asha.id, socks.id, afternoon);
    await tick(later(2 * HOUR));
    expect(fakes.voice.calls).toHaveLength(0);
    expect(fakes.sms.sent).toHaveLength(0);
    expect(updates(asha.id)[0]?.status).toBe("done");
  });

  test("an item removed again leaves nothing to say", async () => {
    const { asha, bala } = welcomedAsha();
    const socks = addItem(bala.id, "Socks");
    await tick(afternoon);
    db.update(wishlistItems)
      .set({ deletedAt: afternoon.toISOString() })
      .where(eq(wishlistItems.id, socks.id))
      .run();
    await tick(later(2 * HOUR));
    expect(fakes.voice.calls).toHaveLength(0);
    expect(updates(asha.id)[0]?.status).toBe("done");
  });

  test("the call waits for the two-day gap", async () => {
    const { asha, bala } = welcomedAsha();
    const lastCall = new Date(afternoon.getTime() - DAY);
    db.insert(calls)
      .values({
        participantId: asha.id,
        direction: "outbound",
        createdAt: lastCall.toISOString(),
      })
      .run();
    addItem(bala.id, "Socks");
    await tick(afternoon);
    await tick(later(2 * HOUR));
    expect(fakes.voice.calls).toHaveLength(0);
    expect(Date.parse(updates(asha.id)[0]?.dueAt ?? "")).toBeGreaterThanOrEqual(
      lastCall.getTime() + 2 * DAY,
    );
  });

  test("nothing before their welcome, or once the event isn't active", async () => {
    const { asha, bala } = pairedEvent("active");
    const socks = addItem(bala.id, "Socks");
    await tick(afternoon);
    expect(updates(asha.id)).toHaveLength(0);
    expect(buildCallContext(db, asha.id).recipient_wishlist).toBe("1. Socks");

    // The welcome read out Socks.
    db.update(participants)
      .set({ onboardedAt: later(HOUR).toISOString() })
      .where(eq(participants.id, asha.id))
      .run();
    markRecipientSeen(db, asha.id, socks.id, later(HOUR));
    await tick(later(HOUR));
    expect(updates(asha.id)).toHaveLength(0);

    db.update(events).set({ status: "paired" }).run();
    addItem(bala.id, "Scarf");
    await tick(later(2 * HOUR));
    expect(updates(asha.id)).toHaveLength(0);
  });

  test("only their own giver is told", async () => {
    const { asha, bala } = welcomedAsha();
    // Everyone is welcomed; only Bala adds something.
    db.update(participants)
      .set({
        onboardedAt: new Date(afternoon.getTime() - DAY).toISOString(),
        recipientSeenItemId: 0,
      })
      .run();
    addItem(bala.id, "Socks");
    await tick(afternoon);
    const queued = db.select().from(scheduledContacts).all();
    expect(queued.map((t) => [t.participantId, t.kind])).toEqual([
      [asha.id, "recipient_update"],
    ]);
  });
});
