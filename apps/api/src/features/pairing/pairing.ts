// Pure pairing logic (decision 0016): one random loop through everyone that
// avoids excluded pairs. No database, no I/O.

export type Pair = { giverId: number; receiverId: number };

/** An undirected pair that must not give to each other, either way. */
export type Exclusion = readonly [number, number];

/** Returns a float in [0, 1), like `Math.random`. Injected so tests can seed it. */
export type Rng = () => number;

export type PairingFailure =
  /** A loop needs at least 3 people. */
  | { kind: "too_few_participants"; count: number }
  /** These people can sit next to fewer than 2 others, so no loop exists. */
  | { kind: "too_constrained"; participantIds: number[] }
  /** The search tried everything: no loop avoids the exclusions. */
  | { kind: "no_valid_loop" }
  /** The search stopped before finishing. Rare; trying again may work. */
  | { kind: "search_limit" };

export type PairingResult =
  | { ok: true; pairs: Pair[] }
  | { ok: false; failure: PairingFailure };

export const MIN_PARTICIPANTS = 3;

/** Caps the backtracking so a pathological input can't hang the server. */
export const MAX_SEARCH_STEPS = 1_000_000;

/** Uniform in [0, 1) from the platform CSPRNG. */
export const cryptoRng: Rng = () => {
  const [value = 0] = crypto.getRandomValues(new Uint32Array(1));
  return value / 2 ** 32;
};

/**
 * Finds one loop A → B → … → A through every participant, where no one gives
 * to themselves or to someone they're excluded with. Randomized backtracking:
 * it's fast for family-sized groups and proves when no loop exists. The
 * result isn't perfectly uniform over all valid loops, which is accepted.
 */
export function pair(
  participantIds: readonly number[],
  exclusions: readonly Exclusion[],
  rng: Rng = cryptoRng,
  maxSteps = MAX_SEARCH_STEPS,
): PairingResult {
  const ids = [...participantIds];
  if (new Set(ids).size !== ids.length) {
    throw new Error("participant IDs must be unique");
  }
  if (ids.length < MIN_PARTICIPANTS) {
    return {
      ok: false,
      failure: { kind: "too_few_participants", count: ids.length },
    };
  }

  // Who each person may sit next to in the loop (as giver or receiver).
  const allowed = new Map<number, Set<number>>(
    ids.map((id) => [id, new Set(ids.filter((other) => other !== id))]),
  );
  for (const [a, b] of exclusions) {
    const aAllowed = allowed.get(a);
    const bAllowed = allowed.get(b);
    if (!aAllowed || !bAllowed) {
      throw new Error(`exclusion ${a}–${b} names someone not in the event`);
    }
    if (a === b) throw new Error(`exclusion ${a}–${b} is a self pair`);
    aAllowed.delete(b);
    bAllowed.delete(a);
  }

  // Everyone has a giver and a receiver, so needs 2 distinct neighbours.
  const stuck = ids.filter((id) => (allowed.get(id)?.size ?? 0) < 2);
  if (stuck.length > 0) {
    return {
      ok: false,
      failure: { kind: "too_constrained", participantIds: stuck.sort() },
    };
  }

  const loop = findLoop(ids, allowed, rng, maxSteps);
  if (loop === "limit") return { ok: false, failure: { kind: "search_limit" } };
  if (!loop) return { ok: false, failure: { kind: "no_valid_loop" } };

  return {
    ok: true,
    pairs: loop.map((giverId, i) => ({
      giverId,
      receiverId: defined(loop[(i + 1) % loop.length]),
    })),
  };
}

/** Depth-first search for a cycle through every node, trying neighbours in random order. */
function findLoop(
  ids: number[],
  allowed: Map<number, Set<number>>,
  rng: Rng,
  maxSteps: number,
): number[] | null | "limit" {
  const start = defined(ids[randomIndex(ids.length, rng)]);
  const path = [start];
  const used = new Set([start]);
  // One shuffled list of untried candidates per path position.
  const options: number[][] = [shuffled(next(start), rng)];
  let steps = 0;

  function next(from: number): number[] {
    return [...(allowed.get(from) ?? [])].filter((id) => !used.has(id));
  }

  while (path.length > 0) {
    if (++steps > maxSteps) return "limit";

    if (path.length === ids.length) {
      if (allowed.get(defined(path.at(-1)))?.has(start)) return path;
      backtrack();
      continue;
    }

    const candidate = defined(options.at(-1)).pop();
    if (candidate === undefined) {
      backtrack();
      continue;
    }
    path.push(candidate);
    used.add(candidate);
    options.push(shuffled(next(candidate), rng));
  }
  return null;

  function backtrack() {
    const last = path.pop();
    if (last !== undefined) used.delete(last);
    options.pop();
  }
}

/** Narrows an index lookup the surrounding logic guarantees is in range. */
function defined<T>(value: T | undefined): T {
  if (value === undefined) throw new Error("index out of range");
  return value;
}

function randomIndex(length: number, rng: Rng): number {
  return Math.min(Math.floor(rng() * length), length - 1);
}

/** Fisher–Yates shuffle into a new array. */
function shuffled<T>(items: T[], rng: Rng): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = randomIndex(i + 1, rng);
    [out[i], out[j]] = [defined(out[j]), defined(out[i])];
  }
  return out;
}
