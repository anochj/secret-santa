import { describe, expect, test } from "bun:test";
import type { SimEntry } from "@secret-santa/api/sim";
import {
  fitLines,
  heightOf,
  type Line,
  parseInput,
  stepPhone,
  toLine,
  unread,
} from "./logic";

const ringing = { conversationId: "sim_1", state: "ringing" as const };
const live = { conversationId: "sim_1", state: "live" as const };

describe("parseInput", () => {
  test("plain text is a text, or speech on a live call", () => {
    expect(parseInput("  add socks ")).toEqual({
      type: "text",
      body: "add socks",
    });
    expect(parseInput("hi Santa", live)).toEqual({
      type: "say",
      conversationId: "sim_1",
      text: "hi Santa",
    });
    expect(parseInput("hi", ringing)?.type).toBe("error");
    expect(parseInput("   ")).toBeNull();
  });

  test("/call answers a ringing call, or starts one", () => {
    expect(parseInput("/call")).toEqual({ type: "call" });
    expect(parseInput("/call", ringing)).toEqual({
      type: "answer",
      conversationId: "sim_1",
    });
    expect(parseInput("/call", live)?.type).toBe("error");
  });

  test("call commands need the right kind of call", () => {
    expect(parseInput("/answer", ringing)?.type).toBe("answer");
    expect(parseInput("/answer")?.type).toBe("error");
    expect(parseInput("/decline", ringing)?.type).toBe("decline");
    expect(parseInput("/decline", live)?.type).toBe("error");
    expect(parseInput("/hangup", live)?.type).toBe("hangup");
    expect(parseInput("/hangup", ringing)?.type).toBe("error");
  });

  test("other commands", () => {
    expect(parseInput("/skip")).toEqual({ type: "skip" });
    expect(parseInput("/QUIT")).toEqual({ type: "quit" });
    expect(parseInput("/nope")?.type).toBe("error");
  });
});

const BOB = "+14165550101";
function entry(e: Partial<SimEntry> & Pick<SimEntry, "kind">): SimEntry {
  return {
    id: crypto.randomUUID(),
    at: "2026-12-01T18:00:00Z",
    phone: BOB,
    ...e,
  } as SimEntry;
}

describe("unread", () => {
  test("counts only what Santa sent to that phone, past what was seen", () => {
    const log = [
      entry({ kind: "sms_in", body: "hi" }),
      entry({ kind: "sms_out", body: "Hello!" }),
      entry({ kind: "sms_out", body: "Other", phone: "+14165550102" }),
      entry({ kind: "call_ringing", conversationId: "sim_1" }),
      entry({
        kind: "call_turn",
        conversationId: "sim_1",
        role: "caller",
        text: "hey",
      }),
    ];
    expect(unread(log, BOB, 0)).toBe(2);
    expect(unread(log, BOB, 1)).toBe(1);
    expect(unread(log, BOB, 5)).toBe(0);
  });
});

describe("toLine", () => {
  test("labels each side", () => {
    expect(toLine(entry({ kind: "sms_in", body: "hi" }), "Bob")).toMatchObject({
      who: "Bob (SMS)",
      tone: "me",
    });
    expect(
      toLine(
        entry({
          kind: "call_turn",
          conversationId: "sim_1",
          role: "santa",
          text: "Ho",
        }),
        "Bob",
      ),
    ).toMatchObject({ who: "  Santa", tone: "santa" });
  });
});

describe("fitLines", () => {
  const line = (text: string): Line => ({
    id: text,
    time: "18:00",
    who: "Santa",
    text,
    tone: "santa",
  });

  test("keeps the newest lines that fit, counting wrapped ones", () => {
    const lines = [line("one"), line("two"), line("x".repeat(50))];
    expect(fitLines(lines, 3, 40).map((l) => l.id)).toEqual([
      "two",
      "x".repeat(50),
    ]);
    expect(fitLines(lines, 10, 40)).toHaveLength(3);
    expect(fitLines(lines, 0, 40)).toEqual([]);
  });

  test("cuts the newest line short when it alone is too tall", () => {
    const long = "y".repeat(1000);
    const fitted = fitLines([line("old"), line(long)], 3, 40);
    expect(fitted).toHaveLength(1);
    const text = fitted[0]?.text ?? "";
    expect(text.endsWith("…")).toBe(true);
    expect(long.startsWith(text.slice(0, -1))).toBe(true);
    // Time, name and text together still fit in the three rows.
    expect(
      "18:00".length + "Santa".length + 3 + text.length,
    ).toBeLessThanOrEqual(3 * 40);
  });

  test("counts each line break as its own row", () => {
    const list = "Your list:\n1. Socks\n2. Mug";
    expect(heightOf(13, list, 40)).toBe(3);
    expect(fitLines([line("old"), line(list)], 3, 40).map((l) => l.id)).toEqual(
      [list],
    );
    expect(fitLines([line("old"), line(list)], 4, 40)).toHaveLength(2);
  });

  test("a message with more lines than the thread is cut to fit it", () => {
    const long = Array.from({ length: 25 }, (_, i) => `${i + 1}. item`).join(
      "\n",
    );
    const [only, ...rest] = fitLines([line(long)], 15, 76);
    expect(rest).toEqual([]);
    const text = only?.text ?? "";
    expect(text.endsWith("…")).toBe(true);
    expect(text.startsWith("1. item\n2. item")).toBe(true);
    expect(heightOf(13, text, 76)).toBeLessThanOrEqual(15);
  });
});

describe("stepPhone", () => {
  const phones = ["+14165550101", "+14165550102", "+14165550103"];

  test("moves by phone and wraps around", () => {
    expect(stepPhone(phones, "+14165550101", 1)).toBe("+14165550102");
    expect(stepPhone(phones, "+14165550103", 1)).toBe("+14165550101");
    expect(stepPhone(phones, "+14165550101", -1)).toBe("+14165550103");
    expect(stepPhone(phones, "+14165550102", 0)).toBe("+14165550102");
  });

  test("follows the same person when the list re-sorts", () => {
    const resorted = ["+14165550104", ...phones];
    expect(stepPhone(resorted, "+14165550101", 1)).toBe("+14165550102");
  });

  test("falls back to the first person, or none", () => {
    expect(stepPhone(phones, "+14165550199", 1)).toBe("+14165550101");
    expect(stepPhone(phones, undefined, 1)).toBe("+14165550101");
    expect(stepPhone([], "+14165550101", 1)).toBeUndefined();
  });
});
