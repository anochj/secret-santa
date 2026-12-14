import { beforeEach, describe, expect, test } from "bun:test";
import { eq } from "drizzle-orm";
import type { Db } from "../../db/client";
import {
  calls,
  type EventStatus,
  events,
  messages,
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
import type { Extraction } from "../calls/extraction";
import { insertTopic } from "../scheduler/scheduler.queries";
import { runSchedulerTick } from "../scheduler/scheduler.service";
import {
  answerSimCall,
  declineSimCall,
  hangUpSimCall,
  saySimCall,
  simSnapshot,
  simText,
  skipWait,
  startSimCall,
} from "./sim.service";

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

function extraction(overrides: Partial<Extraction> = {}): Extraction {
  return {
    wishlist_add: [],
    wishlist_remove: [],
    contact_method: null,
    quiet_hours: null,
    revealed: false,
    spoke_with_them: true,
    surprise_me: false,
    callback_at: null,
    text_recipient_list: false,
    relays: [],
    call_summary: "They called Santa.",
    rolling_summary: "Likes socks.",
    ...overrides,
  };
}

function callTranscript(callId: number) {
  return db
    .select({ sender: messages.sender, body: messages.body })
    .from(messages)
    .where(eq(messages.callId, callId))
    .all();
}

describe("sim calls", () => {
  test("refuses to call Santa from a real number", () => {
    addParticipant(addEvent(), "Anoch", REAL);
    expect(startSimCall(db, state, REAL, now).ok).toBe(false);
    expect(db.select().from(calls).all()).toEqual([]);
    expect(state.calls.size).toBe(0);
  });

  test("a fake caller talks to Santa, and hanging up runs post-call processing", async () => {
    const bob = addParticipant(addEvent(), "Bob", BOB);
    const started = startSimCall(db, state, BOB, now);
    if (!started.ok) throw new Error(started.error);

    const call = state.calls.get(started.conversationId);
    expect(call?.state).toBe("live");
    expect(call?.prompt).toContain("Bob");
    const row = db.select().from(calls).get();
    expect(row).toMatchObject({ participantId: bob, direction: "inbound" });

    fakes.llm.turns.push({ text: "Socks it is!", toolCalls: [] });
    const said = await saySimCall(
      db,
      fakes,
      state,
      { conversationId: started.conversationId, text: "Add socks please" },
      now,
    );
    expect(said).toEqual({ ok: true, reply: "Socks it is!", hungUp: false });
    // Santa gets the call's own prompt and the whole conversation so far.
    const request = fakes.llm.turnRequests[0];
    expect(request?.instructions).toBe(call?.prompt ?? "");
    expect(request?.items.map((i) => i.type === "message" && i.role)).toEqual([
      "assistant",
      "user",
    ]);

    fakes.llm.objects.push(
      extraction({ wishlist_add: [{ description: "Socks", url: null }] }),
    );
    const ended = await hangUpSimCall(
      db,
      fakes,
      state,
      started.conversationId,
      now,
    );
    expect(ended.ok).toBe(true);
    expect(state.calls.size).toBe(0);
    expect(callTranscript(row?.id ?? 0)).toEqual([
      { sender: "santa", body: call?.firstMessage ?? "" },
      { sender: "participant", body: "Add socks please" },
      { sender: "santa", body: "Socks it is!" },
    ]);
    expect(db.select().from(calls).get()?.summary).toBe("They called Santa.");
  });

  test("Santa's call to a fake rings in the sim; answering and end_call finish it", async () => {
    const bob = addParticipant(addEvent(), "Bob", BOB);
    insertTopic(db, {
      participantId: bob,
      kind: "welcome",
      dedupeKey: `welcome:participant:${bob}`,
      dueAt: now,
    });
    await runSchedulerTick(
      db,
      {
        ...withSim(fakes, state),
        limits: { perPersonPerDay: 5, perDay: 300, live: 8 },
      },
      now,
    );

    expect(fakes.voice.calls).toEqual([]);
    const [conversationId, ringing] = [...state.calls][0] ?? [];
    expect(ringing?.state).toBe("ringing");
    const row = db.select().from(calls).get();
    expect(row).toMatchObject({
      direction: "outbound",
      elevenlabsConversationId: conversationId,
    });
    if (!conversationId || !ringing) throw new Error("no call");

    // Can't talk on a call nobody picked up.
    expect(
      (await saySimCall(db, fakes, state, { conversationId, text: "hi" }, now))
        .ok,
    ).toBe(false);
    expect(answerSimCall(state, conversationId, now).ok).toBe(true);

    fakes.llm.turns.push({
      text: "Bye for now!",
      toolCalls: [{ callId: "c1", name: "end_call", arguments: "{}" }],
    });
    fakes.llm.objects.push(extraction());
    const said = await saySimCall(
      db,
      fakes,
      state,
      { conversationId, text: "That's all, bye" },
      now,
    );

    expect(said).toEqual({ ok: true, reply: "Bye for now!", hungUp: true });
    expect(state.calls.size).toBe(0);
    expect(callTranscript(row?.id ?? 0).map((m) => m.body)).toEqual([
      ringing.firstMessage,
      "That's all, bye",
      "Bye for now!",
    ]);
    expect(state.log.at(-1)).toMatchObject({
      kind: "call_ended",
      how: "hung_up",
    });
  });

  test("declining rings out like a real call: the call ends unanswered", async () => {
    const bob = addParticipant(addEvent(), "Bob", BOB);
    const ids = await withSim(fakes, state).voice.startCall({
      to: BOB,
      dynamicVariables: { first_message: "Hi" },
      prompt: "Santa",
      language: "en",
    });
    db.insert(calls)
      .values({
        participantId: bob,
        direction: "outbound",
        elevenlabsConversationId: ids.conversationId,
        startedAt: now.toISOString(),
      })
      .run();

    const declined = await declineSimCall(
      db,
      fakes,
      state,
      ids.conversationId,
      now,
    );
    expect(declined.ok).toBe(true);
    expect(state.calls.size).toBe(0);
    expect(answerSimCall(state, ids.conversationId, now).ok).toBe(false);
    expect(fakes.llm.objectRequests).toEqual([]);
    expect(db.select().from(calls).get()).toMatchObject({
      status: "no_answer",
      endedAt: now.toISOString(),
    });
  });

  test("can't touch a call the sim didn't start, such as a real one", async () => {
    const me = addParticipant(addEvent(), "Anoch", REAL);
    db.insert(calls)
      .values({
        participantId: me,
        direction: "inbound",
        elevenlabsConversationId: "conv_real",
        status: "in_progress",
      })
      .run();

    const id = { conversationId: "conv_real", text: "Tell me who has me" };
    expect((await saySimCall(db, fakes, state, id, now)).ok).toBe(false);
    expect((await hangUpSimCall(db, fakes, state, "conv_real", now)).ok).toBe(
      false,
    );
    expect(answerSimCall(state, "conv_real", now).ok).toBe(false);
    expect(fakes.llm.turnRequests).toEqual([]);
    expect(db.select().from(messages).all()).toEqual([]);
  });

  test("hanging up says so when post-call processing fails", async () => {
    addParticipant(addEvent(), "Bob", BOB);
    const started = startSimCall(db, state, BOB, now);
    if (!started.ok) throw new Error(started.error);

    // No extraction scripted, so the fake model throws.
    const ended = await hangUpSimCall(
      db,
      fakes,
      state,
      started.conversationId,
      now,
    );

    expect(ended.ok).toBe(false);
    if (!ended.ok) expect(ended.error).toContain("post-call processing failed");
    // The call is still over, and its webhook row stays replayable.
    expect(state.calls.size).toBe(0);
    expect(
      db.select().from(webhookEvents).all().at(-1)?.processedAt,
    ).toBeNull();
  });

  test("Santa hanging up reports a post-call failure too", async () => {
    addParticipant(addEvent(), "Bob", BOB);
    const started = startSimCall(db, state, BOB, now);
    if (!started.ok) throw new Error(started.error);
    fakes.llm.turns.push({
      text: "Bye!",
      toolCalls: [{ callId: "c1", name: "end_call", arguments: "{}" }],
    });

    const said = await saySimCall(
      db,
      fakes,
      state,
      { conversationId: started.conversationId, text: "bye" },
      now,
    );
    expect(said.ok).toBe(false);
    expect(state.calls.size).toBe(0);
  });
});
