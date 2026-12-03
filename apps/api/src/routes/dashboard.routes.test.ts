// The one route test: event scoping is checked in the routes, so test it here.
import { beforeEach, expect, test } from "bun:test";
import { createApp } from "../app";
import { createBackgroundJobs } from "../background-jobs";
import type { Db } from "../db/client";
import { eventOrganizers, events, people } from "../db/schema";
import {
  requestLoginCode,
  verifyLoginCode,
} from "../features/auth/auth.service";
import {
  createFakeIntegrations,
  type FakeIntegrations,
} from "../integrations/fakes";
import { createTestDb } from "../test-utils/db";

let db: Db;
let fakes: FakeIntegrations;
let app: ReturnType<typeof createApp>;

beforeEach(() => {
  db = createTestDb();
  fakes = createFakeIntegrations();
  app = createApp({
    db,
    integrations: fakes,
    limits: {
      sms: { perPersonPerDay: 200, perDay: 2000 },
      login: { perHour: 5, perDay: 20 },
    },
    background: createBackgroundJobs(),
  });
});

async function organizerCookie(phone: string, eventId: number) {
  const personId = db
    .insert(people)
    .values({ name: "Organizer", phone })
    .returning()
    .get().id;
  db.insert(eventOrganizers).values({ eventId, personId }).run();
  const now = new Date();
  await requestLoginCode(
    db,
    { sms: fakes.sms, limits: { perHour: 5, perDay: 20 } },
    phone,
    now,
  );
  const code = /\d{6}/.exec(fakes.sms.sent.at(-1)?.body ?? "")?.[0] ?? "";
  const result = await verifyLoginCode(db, phone, code, now);
  if (!result.ok) throw new Error("login failed");
  return `santa_session=${result.token}`;
}

test("an organizer gets 404 for someone else's event, and 401 without a session", async () => {
  const mine = db.insert(events).values({ name: "Mine" }).returning().get().id;
  const theirs = db
    .insert(events)
    .values({ name: "Theirs" })
    .returning()
    .get().id;
  const cookie = await organizerCookie("+14165550100", mine);
  const headers = { cookie, "content-type": "application/json" };

  expect((await app.request(`/api/events/${mine}`, { headers })).status).toBe(
    200,
  );
  expect((await app.request(`/api/events/${theirs}`, { headers })).status).toBe(
    404,
  );
  const add = await app.request(`/api/events/${theirs}/participants`, {
    method: "POST",
    headers,
    body: JSON.stringify({ phone: "4165550111", name: "Sneaky" }),
  });
  expect(add.status).toBe(404);
  const list = (await (
    await app.request("/api/events", { headers })
  ).json()) as {
    events: { name: string }[];
  };
  expect(list.events.map((e) => e.name)).toEqual(["Mine"]);
  const create = await app.request("/api/events", {
    method: "POST",
    headers,
    body: JSON.stringify({ name: "New" }),
  });
  expect(create.status).toBe(403);

  expect((await app.request(`/api/events/${mine}`)).status).toBe(401);
});
