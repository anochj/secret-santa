import { beforeEach, describe, expect, test } from "bun:test";
import type { Db } from "../../db/client";
import {
  type EventStatus,
  eventOrganizers,
  events,
  loginCodes,
  messages,
  participants,
  people,
} from "../../db/schema";
import { createFakeIntegrations, type FakeSms } from "../../integrations/fakes";
import { createTestDb } from "../../test-utils/db";
import { insertLoginCode } from "./auth.queries";
import {
  findViewer,
  type LoginLimits,
  logout,
  requestLoginCode,
  verifyLoginCode,
} from "./auth.service";
import { normalizePhone } from "./phone";

let db: Db;
let sms: FakeSms;
let limits: LoginLimits;
const now = new Date("2026-12-01T18:00:00Z");
const later = (ms: number) => new Date(now.getTime() + ms);

beforeEach(() => {
  db = createTestDb();
  sms = createFakeIntegrations().sms;
  limits = { perHour: 5, perDay: 20 };
});

let phoneCounter = 0;
function addPerson(isAdmin = false) {
  const phone = `+1416555${String(phoneCounter++).padStart(4, "0")}`;
  const id = db
    .insert(people)
    .values({ name: "Test", phone, isAdmin })
    .returning()
    .get().id;
  return { id, phone };
}
function addEvent(status: EventStatus = "draft") {
  return db.insert(events).values({ name: "Xmas", status }).returning().get()
    .id;
}
function joinEvent(personId: number, eventId: number) {
  db.insert(participants).values({ eventId, personId }).run();
}
const request = (phone: string, at = now) =>
  requestLoginCode(db, { sms, limits }, phone, at);
function lastCode(): string {
  const match = /\d{6}/.exec(sms.sent.at(-1)?.body ?? "");
  if (!match) throw new Error("no code sent");
  return match[0];
}

describe("normalizePhone", () => {
  test("accepts North American and E.164 forms", () => {
    expect(normalizePhone("(416) 555-0123")).toBe("+14165550123");
    expect(normalizePhone("1 416 555 0123")).toBe("+14165550123");
    expect(normalizePhone("+44 20 7946 0958")).toBe("+442079460958");
    expect(normalizePhone("555-0123")).toBeUndefined();
    expect(normalizePhone("call me")).toBeUndefined();
  });
});

describe("requesting a code", () => {
  test("a participant gets a 6-digit code, hashed at rest and not logged as a message", async () => {
    const me = addPerson();
    joinEvent(me.id, addEvent());
    await request(`416-555-${me.phone.slice(-4)}`);

    expect(sms.sent.map((s) => s.to)).toEqual([me.phone]);
    const code = lastCode();
    const row = db.select().from(loginCodes).get();
    expect(row?.codeHash).not.toContain(code);
    expect(db.select().from(messages).all()).toHaveLength(0);
  });

  test("numbers with no role, or only an archived event, get nothing", async () => {
    const stranger = addPerson();
    const old = addPerson();
    joinEvent(old.id, addEvent("archived"));
    await request(stranger.phone);
    await request(old.phone);
    await request("+19995550000");
    expect(sms.sent).toHaveLength(0);
  });

  test("superadmins and organizers can sign in without being participants", async () => {
    const admin = addPerson(true);
    const organizer = addPerson();
    db.insert(eventOrganizers)
      .values({ eventId: addEvent(), personId: organizer.id })
      .run();
    await request(admin.phone);
    await request(organizer.phone);
    expect(sms.sent.map((s) => s.to)).toEqual([admin.phone, organizer.phone]);
  });

  test("send limits hold per hour and per day", async () => {
    const me = addPerson(true);
    for (let i = 0; i < 7; i++) await request(me.phone, later(i * 60_000));
    expect(sms.sent).toHaveLength(5);

    limits = { perHour: 5, perDay: 6 };
    await request(me.phone, later(2 * 3_600_000));
    await request(me.phone, later(2 * 3_600_000 + 60_000));
    expect(sms.sent).toHaveLength(6);
  });
});

describe("verifying a code", () => {
  test("the right code gives a session that finds the viewer", async () => {
    const me = addPerson(true);
    await request(me.phone);
    const result = await verifyLoginCode(
      db,
      me.phone,
      lastCode(),
      later(60_000),
    );
    if (!result.ok) throw new Error("expected a session");

    const viewer = findViewer(db, result.token, later(120_000));
    expect(viewer?.personId).toBe(me.id);
    expect(viewer?.roles.superadmin).toBe(true);
  });

  test("expired, reused and wrong codes are rejected", async () => {
    const me = addPerson(true);
    await request(me.phone);
    const code = lastCode();
    expect(
      (await verifyLoginCode(db, me.phone, code, later(5 * 60_000 + 1))).ok,
    ).toBe(false);

    await request(me.phone, later(10 * 60_000));
    const fresh = lastCode();
    const wrong = fresh === "000000" ? "111111" : "000000";
    const at = later(11 * 60_000);
    expect((await verifyLoginCode(db, me.phone, wrong, at)).ok).toBe(false);
    expect((await verifyLoginCode(db, me.phone, fresh, at)).ok).toBe(true);
    // Used once, so it can't be used again.
    expect((await verifyLoginCode(db, me.phone, fresh, at)).ok).toBe(false);
  });

  test("five wrong tries lock the code, even for the right one", async () => {
    const me = addPerson(true);
    await request(me.phone);
    const code = lastCode();
    const wrong = code === "123456" ? "654321" : "123456";
    for (let i = 0; i < 5; i++) {
      expect((await verifyLoginCode(db, me.phone, wrong, now)).ok).toBe(false);
    }
    expect((await verifyLoginCode(db, me.phone, code, now)).ok).toBe(false);
  });

  test("a number that lost its role gets no session", async () => {
    const me = addPerson();
    const eventId = addEvent();
    joinEvent(me.id, eventId);
    await request(me.phone);
    db.update(events).set({ status: "archived" }).run();
    expect((await verifyLoginCode(db, me.phone, lastCode(), now)).ok).toBe(
      false,
    );
  });
});

describe("races and superseded codes", () => {
  test("simultaneous wrong guesses all count, so the lockout holds", async () => {
    const me = addPerson(true);
    await request(me.phone);
    const code = lastCode();
    const wrong = code === "000000" ? "111111" : "000000";
    await Promise.all(
      Array.from({ length: 12 }, async () =>
        verifyLoginCode(db, me.phone, wrong, now),
      ),
    );
    expect((await verifyLoginCode(db, me.phone, code, now)).ok).toBe(false);
  });

  test("one code gives one session, even when used twice at once", async () => {
    const me = addPerson(true);
    await request(me.phone);
    const code = lastCode();
    const results = await Promise.all(
      [1, 2, 3].map(async () => verifyLoginCode(db, me.phone, code, now)),
    );
    expect(results.filter((r) => r.ok)).toHaveLength(1);
  });

  test("simultaneous requests can't get past the send limit", async () => {
    const me = addPerson(true);
    limits = { perHour: 1, perDay: 1 };
    await Promise.all(Array.from({ length: 8 }, () => request(me.phone)));
    expect(sms.sent).toHaveLength(1);
  });

  test("a code superseded while it was hashing isn't sent", async () => {
    const me = addPerson(true);
    const first = request(me.phone);
    // A newer request reserves its row while the first is still hashing.
    insertLoginCode(db, {
      phone: me.phone,
      expiresAt: later(5 * 60_000),
      now,
    });
    await first;
    expect(sms.sent).toHaveLength(0);
  });

  test("an older code stays dead after the newest is used", async () => {
    const me = addPerson(true);
    await request(me.phone);
    const older = lastCode();
    await request(me.phone, later(60_000));
    const newest = lastCode();
    expect(
      (await verifyLoginCode(db, me.phone, newest, later(120_000))).ok,
    ).toBe(true);
    if (older !== newest) {
      expect(
        (await verifyLoginCode(db, me.phone, older, later(120_000))).ok,
      ).toBe(false);
    }
  });
});

describe("sessions", () => {
  async function signIn() {
    const me = addPerson(true);
    await request(me.phone);
    const result = await verifyLoginCode(db, me.phone, lastCode(), now);
    if (!result.ok) throw new Error("expected a session");
    return result.token;
  }

  test("expire after 30 days", async () => {
    const token = await signIn();
    expect(findViewer(db, token, later(29 * 24 * 3_600_000))).toBeDefined();
    expect(findViewer(db, token, later(31 * 24 * 3_600_000))).toBeUndefined();
  });

  test("are deleted on logout, and unknown tokens find nobody", async () => {
    const token = await signIn();
    logout(db, token);
    expect(findViewer(db, token, now)).toBeUndefined();
    expect(findViewer(db, "made-up", now)).toBeUndefined();
    expect(findViewer(db, undefined, now)).toBeUndefined();
  });
});
