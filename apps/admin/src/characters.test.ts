import { describe, expect, test } from "bun:test";
import { characterFor, characters } from "./characters";

describe("characterFor", () => {
  test("gives the same person the same character", () => {
    expect(characterFor(42)).toBe(characterFor(42));
  });

  test("gives consecutive ids different characters", () => {
    for (let id = 0; id < 50; id++) {
      expect(characterFor(id)).not.toBe(characterFor(id + 1));
    }
  });

  test("always returns one of the cast, even for odd input", () => {
    for (const seed of [0, 1, 5, 6, 1000, -1, -7, 3.7]) {
      expect(characters).toContain(characterFor(seed));
    }
  });
});
