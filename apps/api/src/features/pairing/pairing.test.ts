import { describe, expect, test } from "bun:test";
import { type Exclusion, type Pair, pair, type Rng } from "./pairing";

function defined<T>(value: T | undefined): T {
  if (value === undefined) throw new Error("test setup: missing value");
  return value;
}

/** Small seeded PRNG (mulberry32) so a failing run can be replayed. */
function seeded(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}

function range(n: number, from = 1): number[] {
  return Array.from({ length: n }, (_, i) => i + from);
}

/** Random exclusions stored the way the DB does: a < b, each pair once. */
function randomExclusions(ids: number[], count: number, rng: Rng) {
  const seen = new Set<string>();
  const out: Exclusion[] = [];
  for (let tries = 0; out.length < count && tries < count * 10; tries++) {
    const a = defined(ids[Math.floor(rng() * ids.length)]);
    const b = defined(ids[Math.floor(rng() * ids.length)]);
    if (a === b) continue;
    const pairKey = a < b ? `${a}-${b}` : `${b}-${a}`;
    if (seen.has(pairKey)) continue;
    seen.add(pairKey);
    out.push(a < b ? [a, b] : [b, a]);
  }
  return out;
}

/** Every rule a valid result must satisfy. */
function expectValidLoop(
  pairs: Pair[],
  ids: number[],
  exclusions: readonly Exclusion[],
) {
  expect(pairs).toHaveLength(ids.length);
  expect(pairs.map((p) => p.giverId).sort()).toEqual([...ids].sort());
  expect(pairs.map((p) => p.receiverId).sort()).toEqual([...ids].sort());

  const excluded = new Set(
    exclusions.flatMap(([a, b]) => [`${a}>${b}`, `${b}>${a}`]),
  );
  for (const { giverId, receiverId } of pairs) {
    expect(giverId).not.toBe(receiverId);
    expect(excluded.has(`${giverId}>${receiverId}`)).toBe(false);
  }

  // Following receivers from anyone visits everyone before returning: one loop.
  const receiverOf = new Map(pairs.map((p) => [p.giverId, p.receiverId]));
  const first = defined(ids[0]);
  let current = first;
  let length = 0;
  do {
    current = defined(receiverOf.get(current));
    length++;
  } while (current !== first && length <= ids.length);
  expect(length).toBe(ids.length);
}

/** Brute force: does any loop exist? Only for small groups. */
function loopExists(ids: number[], exclusions: readonly Exclusion[]): boolean {
  const excluded = new Set(
    exclusions.flatMap(([a, b]) => [`${a}>${b}`, `${b}>${a}`]),
  );
  const ok = (a: number, b: number) => a !== b && !excluded.has(`${a}>${b}`);
  const [first, ...rest] = ids;
  if (first === undefined) return false;
  const search = (path: number[], left: number[]): boolean => {
    const last = defined(path.at(-1));
    if (left.length === 0) return ok(last, first);
    return left.some(
      (next, i) =>
        ok(last, next) && search([...path, next], left.toSpliced(i, 1)),
    );
  };
  return search([first], rest);
}

const siblingsIds = [1, 2, 3, 4, 5];
const siblings: Exclusion[] = [
  [1, 2],
  [3, 4],
  [3, 5],
  [4, 5],
];

describe("pair", () => {
  test("1,000 random groups: every result is one valid loop, and failures are real", () => {
    const rng = seeded(2026);
    for (let run = 0; run < 1000; run++) {
      const size = 3 + Math.floor(rng() * 6); // 3–8, small enough to brute force
      const ids = range(size, 1 + Math.floor(rng() * 100));
      const exclusions = randomExclusions(
        ids,
        Math.floor(rng() * size * 1.5),
        rng,
      );

      const result = pair(ids, exclusions, rng);
      expect(result.ok).toBe(loopExists(ids, exclusions));
      if (result.ok) expectValidLoop(result.pairs, ids, exclusions);
    }
  });

  test("1,000 family-sized groups of 30 with couples excluded all pair", () => {
    const rng = seeded(1225);
    for (let run = 0; run < 1000; run++) {
      const ids = range(30);
      // 12 couples, plus a few random exclusions on top.
      const couples: Exclusion[] = range(12).map((i) => [2 * i - 1, 2 * i]);
      const extra = randomExclusions(ids, 10, rng).filter(
        ([a, b]) => !couples.some(([c, d]) => c === a && d === b),
      );
      const exclusions = [...couples, ...extra];

      const result = pair(ids, exclusions, rng);
      if (!result.ok) throw new Error(`run ${run}: ${result.failure.kind}`);
      expectValidLoop(result.pairs, ids, exclusions);
    }
  });

  test("only the given participants are paired", () => {
    const ids = [10, 20, 30, 40];
    const result = pair(ids, [], seeded(1));
    if (!result.ok) throw new Error(result.failure.kind);
    for (const p of result.pairs) {
      expect(ids).toContain(p.giverId);
      expect(ids).toContain(p.receiverId);
    }
  });

  test("results vary: 4 people reach all 6 possible loops", () => {
    const rng = seeded(7);
    const seen = new Set<string>();
    for (let run = 0; run < 1000; run++) {
      const result = pair([1, 2, 3, 4], [], rng);
      if (!result.ok) throw new Error(result.failure.kind);
      const receiverOf = new Map(
        result.pairs.map((p) => [p.giverId, p.receiverId]),
      );
      seen.add([1, 2, 3, 4].map((id) => receiverOf.get(id)).join(""));
    }
    expect(seen.size).toBe(6);
  });

  test("works with the default crypto RNG", () => {
    const ids = range(30);
    const result = pair(ids, [[1, 2]]);
    if (!result.ok) throw new Error(result.failure.kind);
    expectValidLoop(result.pairs, ids, [[1, 2]]);
  });

  test("fewer than 3 people is rejected", () => {
    for (const ids of [[], [1], [1, 2]]) {
      expect(pair(ids, [], seeded(1))).toEqual({
        ok: false,
        failure: { kind: "too_few_participants", count: ids.length },
      });
    }
  });

  test("3 people with one excluded couple can't pair, and the couple is named", () => {
    // In a loop of 3, everyone sits next to both others.
    expect(pair([1, 2, 3], [[1, 2]], seeded(1))).toEqual({
      ok: false,
      failure: { kind: "too_constrained", participantIds: [1, 2] },
    });
  });

  test("an impossible group where everyone has 2 options is proven impossible", () => {
    // 3, 4 and 5 are excluded from each other, so each must sit between 1 and
    // 2. A loop of 5 has room for only 2 people between 1 and 2.
    expect(pair(siblingsIds, siblings, seeded(1))).toEqual({
      ok: false,
      failure: { kind: "no_valid_loop" },
    });
    expect(loopExists(siblingsIds, siblings)).toBe(false);
  });

  test("stops at the step limit instead of hanging", () => {
    expect(pair(siblingsIds, siblings, seeded(1), 2)).toEqual({
      ok: false,
      failure: { kind: "search_limit" },
    });
  });

  test("rejects malformed input", () => {
    expect(() => pair([1, 1, 2], [])).toThrow("unique");
    expect(() => pair([1, 2, 3], [[1, 9]])).toThrow("not in the event");
  });
});
