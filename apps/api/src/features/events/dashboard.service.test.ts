import { beforeEach, describe, expect, test } from "bun:test";
import { eq } from "drizzle-orm";
import type { Db } from "../../db/client";
import {
  calls,
  type contactPreferences,
  events,
  pairings,
  participants,
  people,
  scheduledContacts,
} from "../../db/schema";
import {
  createFakeIntegrations,
  type FakeIntegrations,
} from "../../integrations/fakes";
import { createTestDb } from "../../test-utils/db";
import { sendRelay } from "../relay/relay.service";
import { insertTopic } from "../scheduler/scheduler.queries";
import { runSchedulerTick } from "../scheduler/scheduler.service";
import { fromToronto } from "../scheduler/toronto-time";
import { addWishlistItems } from "../wishlist/wishlist.queries";
import { eventView } from "./dashboard.service";

let db: Db;
let fakes: FakeIntegrations;
const afternoon = fromToronto(2026, 12, 1, 14 * 60);
const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
// A gift deadline a week out puts the deadline heads-up due at 15:00 today.
const giftDeadline = new Date(afternoon.getTime() + 7 * DAY);
const fourPm = fromToronto(2026, 12, 1, 16 * 60);
const later = new Date(afternoon.getTime() + 2 * HOUR);
// When the organizer looks, after everything below has happened.
const viewAt = new Date(afternoon.getTime() + 24 * HOUR);

beforeEach(() => {
  db = createTestDb();
  fakes = createFakeIntegrations();
});

let phoneCounter = 0;
type Pref = (typeof contactPreferences)[number];
function addParticipant(eventId: number, name: string, pref: Pref) {
  const phone = `+1416555${String(phoneCounter++).padStart(4, "0")}`;
  const person = db.insert(people).values({ name, phone }).returning().get();
  return db
    .insert(participants)
    .values({
      eventId,
      personId: person.id,
      contactPreference: pref,
      onboardedAt: new Date(afternoon.getTime() - 14 * DAY).toISOString(),
      // Heard their recipient's whole (empty) list at the welcome.
      recipientSeenItemId: 0,
    })
    .returning()
    .get().id;
}

/** Asha gives to Bala, Bala to Chitra, Chitra to Asha. */
function loop(options: { giftDeadline?: Date; ashaPref?: Pref } = {}) {
  const eventId = db
    .insert(events)
    .values({
      name: "Family Christmas",
      status: "active",
      giftDeadline: options.giftDeadline?.toISOString() ?? null,
    })
    .returning()
    .get().id;
  const asha = addParticipant(eventId, "Asha", options.ashaPref ?? "call");
  const bala = addParticipant(eventId, "Bala", "call");
  const chitra = addParticipant(eventId, "Chitra", "call");
  db.insert(pairings)
    .values([
      { eventId, giverId: asha, receiverId: bala },
      { eventId, giverId: bala, receiverId: chitra },
      { eventId, giverId: chitra, receiverId: asha },
    ])
    .run();
  return { eventId, asha, bala, chitra };
}

function rows(eventId: number, now: Date) {
  return eventView(db, eventId, "superadmin", now)?.participants;
}

async function tick(now: Date) {
  await runSchedulerTick(
    db,
    {
      voice: fakes.voice,
      sms: fakes.sms,
      limits: { perPersonPerDay: 5, perDay: 300, live: 8 },
    },
    now,
  );
}

describe("organizer progress (decision 0001)", () => {
  // Bala organizes and plays. Whatever reaches his Santa because of him must
  // not change anyone's row, or he learns that Asha has him.
  test("relays to my Santa leave every row unchanged", async () => {
    const { eventId, asha, bala, chitra } = loop();
    const before = rows(eventId, viewAt);

    // Three urgent relays an hour apart. Asha takes calls, so each one texts
    // her and rings her at once; she misses every call, and the last text
    // fails, leaving an error on its topic.
    for (const hour of [0, 1, 2]) {
      const at = new Date(afternoon.getTime() + hour * HOUR);
      // An announcement to everyone is due first each time, so the call
      // mustn't be put down to it.
      for (const id of [asha, bala, chitra]) {
        insertTopic(db, {
          participantId: id,
          kind: "announcement",
          dedupeKey: `announcement:${hour}:participant:${id}`,
          dueAt: new Date(at.getTime() - 60_000),
          payload: { body: "Gifts under $50!" },
          now: at,
        });
      }
      if (hour === 2) fakes.sms.failNext = new Error("Twilio is down");
      await sendRelay(
        db,
        fakes.sms,
        { from: bala, to: "my_santa", body: "Thanks!", urgency: "high" },
        at,
      );
      await tick(at);
    }
    const ashaCalls = db
      .select()
      .from(calls)
      .where(eq(calls.participantId, asha))
      .all();
    expect(ashaCalls).toHaveLength(3);
    db.update(calls).set({ status: "no_answer" }).run();

    expect(rows(eventId, viewAt)).toEqual(before);
  });

  test("a relay call that fails to start leaves other topics alone", async () => {
    // Asha takes calls only for important things, so her heads-up is a text
    // that would just go out; Bala's urgent relay still rings her.
    const { eventId, bala } = loop({
      giftDeadline,
      ashaPref: "important_only",
    });
    const before = rows(eventId, viewAt);

    fakes.voice.failNext = new Error("ElevenLabs is down");
    await sendRelay(
      db,
      fakes.sms,
      { from: bala, to: "my_santa", body: "Thanks!", urgency: "high" },
      fourPm,
    );
    await tick(fourPm);

    expect(rows(eventId, viewAt)).toEqual(before);
  });

  test("a relay call past the call gap isn't put down to a held-back topic", async () => {
    const { eventId, asha, bala } = loop({ giftDeadline });
    // Santa's last two calls went unanswered, the latest a day ago, so the
    // two-day gap holds back Asha's heads-up call.
    for (const daysAgo of [3, 1]) {
      db.insert(calls)
        .values({
          participantId: asha,
          direction: "outbound",
          status: "no_answer",
          createdAt: new Date(fourPm.getTime() - daysAgo * DAY).toISOString(),
        })
        .run();
    }
    const before = rows(eventId, viewAt);

    // Bala's urgent relay rings Asha past the gap; she misses it too.
    await sendRelay(
      db,
      fakes.sms,
      { from: bala, to: "my_santa", body: "Thanks!", urgency: "high" },
      fourPm,
    );
    await tick(fourPm);
    const ashaCalls = db
      .select()
      .from(calls)
      .where(eq(calls.participantId, asha))
      .all();
    expect(ashaCalls).toHaveLength(3);

    expect(rows(eventId, viewAt)).toEqual(before);
  });

  test("a giftee's new items leave their giver's row unchanged", async () => {
    const { eventId, asha, bala } = loop();
    const before = rows(eventId, viewAt);
    addWishlistItems(db, bala, [{ description: "Wool socks", url: null }]);
    // The update is queued, then Santa calls Asha about it two hours on.
    await tick(afternoon);
    await tick(later);
    const updateCall = db
      .select()
      .from(calls)
      .where(eq(calls.participantId, asha))
      .get();
    expect(updateCall).toBeDefined();
    db.update(calls).set({ status: "completed" }).run();

    const after = rows(eventId, viewAt);
    // Only Bala's own row moves: his item count and wishlist.
    expect(after?.filter((p) => p.id !== bala)).toEqual(
      before?.filter((p) => p.id !== bala),
    );
  });
});

describe("welcome chip (decision 0034)", () => {
  test("shows who was welcomed by Santa's text rather than a call", async () => {
    const { eventId, asha, bala, chitra } = loop();
    db.update(participants)
      .set({ onboardedAt: null })
      .where(eq(participants.id, bala))
      .run();
    // Bala missed both calls, so the welcome text is due. Chitra was
    // welcomed on her fifth call under the older six-call plan, a step count
    // past this plan's end.
    for (const [id, attempts] of [
      [bala, 3],
      [chitra, 5],
    ] as const) {
      insertTopic(db, {
        participantId: id,
        kind: "welcome",
        dedupeKey: `welcome:participant:${id}`,
        dueAt: afternoon,
      });
      db.update(scheduledContacts)
        .set({ attempts, ...(id === chitra && { status: "done" as const }) })
        .where(eq(scheduledContacts.participantId, id))
        .run();
    }
    expect(
      rows(eventId, viewAt)?.find((p) => p.id === bala)?.welcomedByText,
    ).toBe(false);

    await tick(afternoon);

    const byText = Object.fromEntries(
      (rows(eventId, viewAt) ?? []).map((p) => [p.id, p.welcomedByText]),
    );
    expect(byText).toEqual({ [asha]: false, [bala]: true, [chitra]: false });
  });
});
