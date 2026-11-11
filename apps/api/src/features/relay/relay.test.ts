import { describe, expect, test } from "bun:test";
import { join } from "node:path";
import { Glob } from "bun";
import {
  callDelayMs,
  containsName,
  nameTerms,
  redactNames,
  relayUrgency,
} from "./relay";

describe("name check", () => {
  const terms = nameTerms(["Asha Kumar", "Aa-sha"]);

  test("matches the full name, each part and the alias, as whole words", () => {
    expect(containsName("hi it's Asha here", terms)).toBe(true);
    expect(containsName("KUMAR family says hi", terms)).toBe(true);
    expect(containsName("from aa-sha!", terms)).toBe(true);
    expect(containsName("What's your shirt size?", terms)).toBe(false);
    expect(containsName("Ashanti is my favourite singer", terms)).toBe(false);
  });

  test("short name parts don't match inside words", () => {
    const al = nameTerms(["Al"]);
    expect(containsName("I always want socks", al)).toBe(false);
    expect(containsName("Al says hi", al)).toBe(true);
  });

  test("redaction removes every term and keeps the rest", () => {
    const redacted = redactNames("Asha Kumar wants to know your size", terms);
    expect(redacted).toBe("someone wants to know your size");
    expect(containsName(redacted, terms)).toBe(false);
  });
});

describe("relayUrgency", () => {
  const now = new Date("2026-12-10T12:00:00Z");
  test("the deadline raises urgency but never lowers it", () => {
    expect(relayUrgency("low", null, now)).toBe("low");
    expect(relayUrgency("high", null, now)).toBe("high");
    expect(relayUrgency("low", "2026-12-12T12:00:00Z", now)).toBe("high");
    expect(relayUrgency("low", "2026-12-15T12:00:00Z", now)).toBe("medium");
    expect(relayUrgency("high", "2026-12-30T12:00:00Z", now)).toBe("high");
  });
  test("call delay shrinks with urgency", () => {
    expect(callDelayMs("high")).toBe(0);
    expect(callDelayMs("medium")).toBeLessThan(callDelayMs("low"));
  });
});

test("only relay.queries.ts looks up pairings by receiver", async () => {
  const root = join(import.meta.dir, "../..");
  const offenders: string[] = [];
  for await (const file of new Glob("**/*.ts").scan(root)) {
    if (file.endsWith(".test.ts")) continue;
    const text = await Bun.file(join(root, file)).text();
    if (/eq\(\s*pairings\.receiverId/.test(text)) offenders.push(file);
  }
  expect(offenders).toEqual(["features/relay/relay.queries.ts"]);
});
