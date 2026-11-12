import { describe, expect, test } from "bun:test";
import { attentionReasons } from "./attention";

const base = {
  onboarded: true,
  welcomeStatus: "done" as const,
  nudgeStatus: null,
  wishlistCount: 2,
  surpriseMe: false,
  recentCalls: [],
  lastHeardAt: null,
};
const missed = (at: string) => ({ at, answered: false });

describe("attentionReasons", () => {
  test("nothing to flag for someone who's welcomed and has a list", () => {
    expect(attentionReasons(base)).toEqual([]);
  });

  test("an exhausted welcome, until they're welcomed some other way", () => {
    const exhausted = {
      ...base,
      onboarded: false,
      welcomeStatus: "exhausted" as const,
    };
    expect(attentionReasons(exhausted)).toEqual([
      "Couldn't reach them for the welcome",
    ]);
    expect(attentionReasons({ ...exhausted, onboarded: true })).toEqual([]);
  });

  test("an exhausted nudge with still no items, unless they chose a surprise", () => {
    const empty = {
      ...base,
      nudgeStatus: "exhausted" as const,
      wishlistCount: 0,
    };
    expect(attentionReasons(empty)).toEqual(["Wishlist still empty"]);
    expect(attentionReasons({ ...empty, surpriseMe: true })).toEqual([]);
    expect(attentionReasons({ ...empty, wishlistCount: 1 })).toEqual([]);
  });

  test("three missed calls in a row with nothing from them since", () => {
    const recentCalls = [
      missed("2026-12-05T20:00:00.000Z"),
      missed("2026-12-03T20:00:00.000Z"),
      missed("2026-12-01T20:00:00.000Z"),
    ];
    expect(attentionReasons({ ...base, recentCalls })).toEqual([
      "Not answering",
    ]);
    // They texted after the first missed call.
    expect(
      attentionReasons({
        ...base,
        recentCalls,
        lastHeardAt: "2026-12-02T12:00:00.000Z",
      }),
    ).toEqual([]);
    // Two missed calls aren't enough, and an answered one breaks the run.
    expect(
      attentionReasons({ ...base, recentCalls: recentCalls.slice(0, 2) }),
    ).toEqual([]);
    expect(
      attentionReasons({
        ...base,
        recentCalls: [
          { at: "2026-12-05T20:00:00.000Z", answered: true },
          ...recentCalls.slice(1),
        ],
      }),
    ).toEqual([]);
  });
});
