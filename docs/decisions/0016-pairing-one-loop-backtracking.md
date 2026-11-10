# 0016. Pairing is one random loop, found by backtracking

- Date: 2026-11-10
- Status: Accepted

## Context
The family is about 30 people. Anoch wants one loop through everyone (A → B → … → A), so nobody gives to the person who gives to them. Exclusions are undirected, and there's no repeat rule ([decision 0011](0011-no-event-links.md)).

## Decision
`features/pairing/pairing.ts` is a pure function. It takes participant IDs, exclusions and an injectable RNG (`crypto.getRandomValues` by default), and runs a depth-first search that tries neighbours in a fresh random order at every step. It returns the loop as giver → receiver pairs, or one of these failures:

- `too_few_participants`: fewer than 3 people.
- `too_constrained`: some people can sit next to fewer than 2 others. They're named, since nothing is decided yet and the organizer needs to know whose exclusions to loosen.
- `no_valid_loop`: the search tried everything, so no loop exists.
- `search_limit`: the search hit its cap of 1,000,000 steps. This only happens for pathological inputs (in a test, two groups of 14 and 16 who may never sit next to their own group took about 140 ms to give up). The organizer should loosen exclusions.

## Alternatives considered
- List every valid loop and pick one uniformly. Dropped: there are 29! ≈ 9×10³⁰ loops for 30 people.
- Shuffle and check, then retry. Uniform, but it can't prove that no loop exists.
- Allow any assignment with no self-gifting. Dropped: Anoch wants one loop, with no mutual pairs.

## Consequences
The result isn't perfectly uniform over valid loops. The skew is invisible to participants and reveals nothing. A loop always exists when everyone may sit next to at least half the group (Dirac's theorem); for 30 people that's anyone with 14 or fewer exclusions, so normal family exclusions never fail. The tests run 1,000 random small groups against a brute-force search, and 1,000 groups of 30.
