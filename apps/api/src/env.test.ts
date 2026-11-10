import { describe, expect, test } from "bun:test";
import { parseEnv } from "./env";

describe("parseEnv", () => {
  test("applies defaults and coerces the port", () => {
    expect(parseEnv({ DATABASE_PATH: "x.db" })).toEqual({
      PORT: 3000,
      DATABASE_PATH: "x.db",
    });
    expect(parseEnv({ DATABASE_PATH: "x.db", PORT: "8080" }).PORT).toBe(8080);
  });

  test("fails with the variable name when one is missing or invalid", () => {
    expect(() => parseEnv({})).toThrow(/DATABASE_PATH/);
    expect(() => parseEnv({ DATABASE_PATH: "x.db", PORT: "abc" })).toThrow(
      /PORT/,
    );
  });
});
