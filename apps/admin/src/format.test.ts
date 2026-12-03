import { describe, expect, test } from "bun:test";
import { formatPhone, sleepsUntil } from "./format";

describe("formatPhone", () => {
  test("formats North American numbers", () => {
    expect(formatPhone("+14165550142")).toBe("(416) 555-0142");
  });

  test("leaves other numbers as stored", () => {
    expect(formatPhone("+447700900123")).toBe("+447700900123");
    expect(formatPhone("4165550142")).toBe("4165550142");
  });
});

describe("sleepsUntil", () => {
  test("counts Toronto calendar days, not 24-hour blocks", () => {
    // Dec 3, 11pm Toronto (Dec 4 04:00 UTC) to Dec 24, noon Toronto.
    const now = new Date("2026-12-04T04:00:00Z");
    expect(sleepsUntil("2026-12-24T17:00:00Z", now)).toBe(21);
  });

  test("is zero on the day and after it", () => {
    const now = new Date("2026-12-24T20:00:00Z");
    expect(sleepsUntil("2026-12-24T17:00:00Z", now)).toBe(0);
    expect(sleepsUntil("2026-12-20T17:00:00Z", now)).toBe(0);
  });

  test("is null when the date isn't set", () => {
    expect(sleepsUntil(null, new Date())).toBeNull();
  });
});
