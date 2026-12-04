import { beforeEach, describe, expect, test } from "bun:test";
import { eq } from "drizzle-orm";
import type { Db } from "../../db/client";
import {
  calls,
  type EventStatus,
  events,
  messages,
  pairings,
  participants,
  people,
  scheduledContacts,
  wishlistItems,
} from "../../db/schema";
import { createTestDb } from "../../test-utils/db";
import { runPairing } from "../pairing/pairing.service";
import { eventAccess } from "./access";
import { eventsForViewer, eventView } from "./dashboard.service";
import {
  addExclusion,
  addOrganizer,
  addParticipant,
  addParticipants,
  createEvent,
  editEventDetails,
  editParticipant,
  removeParticipant,
} from "./setup.service";

let db: Db;
beforeEach(() => {
  db = createTestDb();
});

const noRoles = {
  superadmin: false,
  organizerEventIds: [],
  participantId: null,
};
function newEvent(status: EventStatus = "draft") {
  const { id } = createEvent(db, "Family Christmas");
  if (status !== "draft") {
    db.update(events).set({ status }).where(eq(events.id, id)).run();
  }
  return id;
}
function add(eventId: number, phone: string, name?: string) {
  const result = addParticipant(db, eventId, { phone, name });
  if (!result.ok) throw new Error(result.message);
  return result.participantId;
}
function status(eventId: number) {
  return db.select().from(events).where(eq(events.id, eventId)).get()?.status;
}

describe("eventAccess", () => {
  test("organizers manage only their own events; the superadmin any", () => {
    expect(eventAccess({ ...noRoles, organizerEventIds: [1] }, 1)).toBe(
      "organizer",
    );
    expect(eventAccess({ ...noRoles, organizerEventIds: [1] }, 2)).toBe("none");
    expect(eventAccess({ ...noRoles, superadmin: true }, 2)).toBe("superadmin");
    expect(eventAccess({ ...noRoles, participantId: 5 }, 1)).toBe("none");
  });
});

describe("adding participants", () => {
  test("a new number needs a name; a known one is reused as is", () => {
    const first = newEvent();
    expect(addParticipant(db, first, { phone: "4165550100" })).toEqual({
      ok: false,
      status: 400,
      message: "New number: add their name.",
    });
    add(first, "4165550100", "Priya");
    db.update(events).set({ status: "archived" }).run();

    const second = newEvent();
    add(second, "(416) 555-0100");
    expect(db.select().from(people).all()).toHaveLength(1);
    expect(db.select().from(people).get()?.name).toBe("Priya");
  });

  test("a number in another live event is refused without naming it", () => {
    const mine = newEvent();
    add(mine, "4165550100", "Priya");
    const theirs = newEvent();
    const result = addParticipant(db, theirs, { phone: "4165550100" });
    expect(result).toEqual({
      ok: false,
      status: 409,
      message: "This number is already in another active Secret Santa.",
    });
    expect(JSON.stringify(result)).not.toContain("Family Christmas");
  });

  test("adding to a paired event clears pairings; after Start it's locked", () => {
    const eventId = newEvent();
    for (const [i, name] of ["A", "B", "C"].entries()) {
      add(eventId, `416555010${i}`, name);
    }
    expect(runPairing(db, eventId).ok).toBe(true);
    expect(status(eventId)).toBe("paired");

    add(eventId, "4165550109", "D");
    expect(status(eventId)).toBe("draft");
    expect(db.select().from(pairings).all()).toHaveLength(0);

    const started = newEvent("active");
    expect(
      addParticipant(db, started, { phone: "4165550200", name: "E" }),
    ).toMatchObject({
      ok: false,
      status: 409,
    });
  });

  test("the same person can't be added twice", () => {
    const eventId = newEvent();
    add(eventId, "4165550100", "Priya");
    expect(addParticipant(db, eventId, { phone: "4165550100" })).toMatchObject({
      ok: false,
      message: "This person is already in this event.",
    });
  });
});

describe("pasting a list of participants", () => {
  const names = (eventId: number) =>
    eventView(db, eventId, "organizer", new Date())?.participants.map(
      (p) => p.name,
    );

  test("adds everyone with the same rules as one at a time", () => {
    const other = newEvent();
    add(other, "4165550199", "Kept Name");
    db.update(events)
      .set({ status: "archived" })
      .where(eq(events.id, other))
      .run();
    const eventId = newEvent("paired");

    const result = addParticipants(
      db,
      eventId,
      "Priya, 416-555-0101\nRaj, 6475550102\nIgnored Name, 4165550199",
    );
    expect(result).toEqual({ ok: true, added: 3 });
    // A known number keeps the name on file; pairings are cleared.
    expect(names(eventId)?.sort()).toEqual(["Kept Name", "Priya", "Raj"]);
    expect(status(eventId)).toBe("draft");
  });

  test("one bad line adds nobody and says which line", () => {
    const live = newEvent();
    add(live, "4165550150", "Elsewhere");
    const eventId = newEvent();

    expect(
      addParticipants(db, eventId, "Priya, 4165550101\nSam, 4165550150"),
    ).toEqual({
      ok: false,
      status: 409,
      message:
        "Line 2 (Sam): This number is already in another active Secret Santa. Nobody was added.",
    });
    expect(
      addParticipants(
        db,
        eventId,
        "Priya, 4165550101\nPriya again, 416-555-0101",
      ),
    ).toMatchObject({
      ok: false,
      message:
        "Line 2 (Priya again): This person is already in this event. Nobody was added.",
    });
    expect(addParticipants(db, eventId, "Priya, 12")).toMatchObject({
      ok: false,
      status: 400,
    });
    expect(names(eventId)).toEqual([]);
    // Nobody new was left behind in people either.
    expect(
      db.select().from(people).where(eq(people.phone, "+14165550101")).get(),
    ).toBeUndefined();
  });

  test("locked after Start", () => {
    const eventId = newEvent("active");
    expect(addParticipants(db, eventId, "Priya, 4165550101")).toMatchObject({
      ok: false,
      status: 409,
    });
  });
});

describe("editing and removing", () => {
  test("edits update the person and the participant's contact method", () => {
    const eventId = newEvent();
    const id = add(eventId, "4165550100", "Priya");
    editParticipant(db, "organizer", eventId, id, {
      name: " Priya K ",
      pronunciation: "Pree-ya",
      language: "ta",
      contactPreference: "call",
    });
    expect(db.select().from(people).get()).toMatchObject({
      name: "Priya K",
      pronunciation: "Pree-ya",
      language: "ta",
    });
    expect(db.select().from(participants).get()?.contactPreference).toBe(
      "call",
    );
    expect(
      editParticipant(db, "organizer", newEvent(), id, { name: "X" }).ok,
    ).toBe(false);

    // "Let them choose" sends null, which clears it (it used to throw).
    expect(
      editParticipant(db, "organizer", eventId, id, {
        name: "Priya",
        contactPreference: null,
      }),
    ).toEqual({ ok: true });
    expect(db.select().from(participants).get()?.contactPreference).toBeNull();
    expect(db.select().from(people).get()?.name).toBe("Priya");
  });

  test("the phone can change after Start, keeping the pairing", () => {
    const eventId = newEvent();
    const a = add(eventId, "4165550100", "A");
    add(eventId, "4165550101", "B");
    add(eventId, "4165550102", "C");
    runPairing(db, eventId);
    db.update(events)
      .set({ status: "active" })
      .where(eq(events.id, eventId))
      .run();
    const before = db.select().from(pairings).all();

    expect(
      editParticipant(db, "organizer", eventId, a, { phone: "(647) 555-0199" }),
    ).toEqual({ ok: true });
    const person = db.select().from(people).where(eq(people.name, "A")).get();
    expect(person?.phone).toBe("+16475550199");
    expect(db.select().from(pairings).all()).toEqual(before);
    expect(status(eventId)).toBe("active");

    // The same number again is fine; nothing changes.
    expect(
      editParticipant(db, "organizer", eventId, a, { phone: "6475550199" }).ok,
    ).toBe(true);
  });

  test("a phone change is refused if invalid, taken or archived", () => {
    const eventId = newEvent();
    const a = add(eventId, "4165550100", "A");
    add(eventId, "4165550101", "B");
    // Someone kept from another event, not in this one.
    add(newEvent(), "4165550102", "C");

    expect(
      editParticipant(db, "organizer", eventId, a, { phone: "12" }),
    ).toMatchObject({
      ok: false,
      status: 400,
    });
    for (const taken of ["4165550101", "4165550102"]) {
      expect(
        editParticipant(db, "organizer", eventId, a, {
          name: "Changed",
          phone: taken,
        }),
      ).toMatchObject({ ok: false, status: 409 });
    }
    db.update(events)
      .set({ status: "archived" })
      .where(eq(events.id, eventId))
      .run();
    expect(
      editParticipant(db, "organizer", eventId, a, { phone: "6475550199" }),
    ).toMatchObject({ ok: false, status: 409 });
    // The dashboard always sends the phone; unchanged is fine when archived.
    expect(
      editParticipant(db, "organizer", eventId, a, {
        name: "A",
        phone: "4165550100",
      }),
    ).toEqual({ ok: true });

    // A refused edit changes nothing, not even the name sent with it.
    expect(
      db.select().from(people).where(eq(people.phone, "+14165550100")).get()
        ?.name,
    ).toBe("A");
  });

  test("only the superadmin changes the number of an admin or organizer", () => {
    const eventId = newEvent();
    const admin = add(eventId, "4165550100", "Admin");
    const organizer = add(eventId, "4165550101", "Organizer");
    db.update(people)
      .set({ isAdmin: true })
      .where(eq(people.phone, "+14165550100"))
      .run();
    // Organizes a different event; that still makes the number a login.
    expect(addOrganizer(db, newEvent(), { phone: "4165550101" }).ok).toBe(true);

    for (const id of [admin, organizer]) {
      expect(
        editParticipant(db, "organizer", eventId, id, { phone: "6475550199" }),
      ).toMatchObject({ ok: false, status: 403 });
      // Other edits, and saving the same number, still work.
      expect(
        editParticipant(db, "organizer", eventId, id, { name: "N" }).ok,
      ).toBe(true);
    }
    expect(
      editParticipant(db, "organizer", eventId, admin, {
        phone: "4165550100",
      }).ok,
    ).toBe(true);
    expect(
      editParticipant(db, "superadmin", eventId, organizer, {
        phone: "6475550199",
      }).ok,
    ).toBe(true);
  });

  test("removing someone deletes their rows and exclusions", () => {
    const eventId = newEvent();
    const a = add(eventId, "4165550100", "A");
    const b = add(eventId, "4165550101", "B");
    addExclusion(db, eventId, a, b);
    db.insert(wishlistItems)
      .values({ participantId: a, description: "Socks" })
      .run();
    db.insert(messages)
      .values({
        participantId: a,
        channel: "sms",
        sender: "participant",
        body: "hi",
      })
      .run();

    expect(removeParticipant(db, eventId, a)).toEqual({ ok: true });
    expect(
      db
        .select()
        .from(participants)
        .all()
        .map((p) => p.id),
    ).toEqual([b]);
    expect(eventView(db, eventId, "organizer", new Date())?.exclusions).toEqual(
      [],
    );
  });

  test("exclusions are stored once, in order, and never with yourself", () => {
    const eventId = newEvent();
    const a = add(eventId, "4165550100", "A");
    const b = add(eventId, "4165550101", "B");
    addExclusion(db, eventId, b, a);
    addExclusion(db, eventId, a, b);
    expect(
      eventView(db, eventId, "organizer", new Date())?.exclusions,
    ).toMatchObject([{ aId: a, bId: b }]);
    expect(addExclusion(db, eventId, a, a)).toMatchObject({
      ok: false,
      status: 400,
    });
  });

  test("details can't change once archived", () => {
    const eventId = newEvent("archived");
    expect(editEventDetails(db, eventId, { name: "New" })).toMatchObject({
      ok: false,
      status: 409,
    });
  });
});

describe("what each role sees", () => {
  function pairedEvent() {
    const eventId = newEvent();
    const ids = ["Asha", "Bala", "Chitra"].map((name, i) =>
      add(eventId, `416555010${i}`, name),
    );
    db.insert(wishlistItems)
      .values({ participantId: ids[0] as number, description: "Hiking socks" })
      .run();
    runPairing(db, eventId);
    return eventId;
  }

  test("organizers get counts but no wishlist contents or pairs", () => {
    const eventId = pairedEvent();
    const view = eventView(db, eventId, "organizer", new Date());
    expect(view?.pairedCount).toBe(3);
    expect(view?.participants.map((p) => p.wishlist)).toEqual([
      null,
      null,
      null,
    ]);
    expect(
      view?.participants.find((p) => p.name === "Asha")?.wishlistCount,
    ).toBe(1);
    const json = JSON.stringify(view);
    expect(json).not.toContain("Hiking socks");
    expect(json).not.toMatch(/giver|receiver|recipient/i);
  });

  test("organizers see who needs them to reach out, and why", () => {
    const eventId = pairedEvent();
    const bala = db
      .select({ id: participants.id })
      .from(participants)
      .innerJoin(people, eq(people.id, participants.personId))
      .where(eq(people.name, "Bala"))
      .get()?.id as number;
    db.insert(scheduledContacts)
      .values({
        participantId: bala,
        kind: "welcome",
        dedupeKey: `welcome:participant:${bala}`,
        dueAt: new Date().toISOString(),
        status: "exhausted",
      })
      .run();
    const view = eventView(db, eventId, "organizer", new Date());
    expect(view?.participants.map((p) => [p.name, p.attention])).toEqual([
      ["Asha", []],
      ["Bala", ["Couldn't reach them for the welcome"]],
      ["Chitra", []],
    ]);
    expect(JSON.stringify(view)).not.toContain("surprise");
  });

  test("screened calls still count as not answering", () => {
    const eventId = pairedEvent();
    const asha = db
      .select({ id: participants.id })
      .from(participants)
      .innerJoin(people, eq(people.id, participants.personId))
      .where(eq(people.name, "Asha"))
      .get()?.id as number;
    for (const day of [1, 3, 5]) {
      const call = db
        .insert(calls)
        .values({
          participantId: asha,
          direction: "outbound",
          status: "no_answer",
          createdAt: `2026-12-0${day}T20:00:00.000Z`,
        })
        .returning()
        .get();
      // The screener's words are stored as the participant's.
      db.insert(messages)
        .values({
          participantId: asha,
          channel: "call",
          sender: "participant",
          body: "Who's calling, please?",
          callId: call.id,
          createdAt: `2026-12-0${day}T20:01:00.000Z`,
        })
        .run();
    }
    const view = eventView(
      db,
      eventId,
      "organizer",
      new Date("2026-12-06T12:00:00.000Z"),
    );
    expect(
      view?.participants.find((p) => p.name === "Asha")?.attention,
    ).toEqual(["Not answering"]);
  });

  test("the superadmin also sees wishlists, still without pairs", () => {
    const eventId = pairedEvent();
    const view = eventView(db, eventId, "superadmin", new Date());
    expect(view?.participants.find((p) => p.name === "Asha")?.wishlist).toEqual(
      [{ description: "Hiking socks", url: null }],
    );
    expect(JSON.stringify(view)).not.toMatch(/giver|receiver|recipient/i);
    expect(eventView(db, eventId, "none", new Date())).toBeUndefined();
  });

  test("the events list is scoped, and failed webhooks are superadmin-only", () => {
    const mine = newEvent();
    newEvent();
    addOrganizer(db, mine, { phone: "4165550900", name: "Organizer" });

    const organizer = eventsForViewer(db, {
      ...noRoles,
      organizerEventIds: [mine],
    });
    expect(organizer.events.map((e) => e.id)).toEqual([mine]);
    expect(organizer.events[0]?.organizers).toEqual([
      { name: "Organizer", phone: "+14165550900" },
    ]);
    expect(organizer.failedWebhooks).toBeNull();

    const admin = eventsForViewer(db, { ...noRoles, superadmin: true });
    expect(admin.events).toHaveLength(2);
    expect(admin.failedWebhooks).toBe(0);
  });
});
