import { describe, expect, test } from "bun:test";
import { formatPhone } from "./format";

describe("formatPhone", () => {
  test("formats North American numbers", () => {
    expect(formatPhone("+14165550142")).toBe("(416) 555-0142");
  });

  test("leaves other numbers as stored", () => {
    expect(formatPhone("+447700900123")).toBe("+447700900123");
    expect(formatPhone("4165550142")).toBe("4165550142");
  });
});
