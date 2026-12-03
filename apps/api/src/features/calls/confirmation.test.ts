import { expect, test } from "bun:test";
import { confirmationSms } from "./confirmation";
import type { ExtractionPlan } from "./extraction";

function plan(overrides: Partial<ExtractionPlan> = {}): ExtractionPlan {
  return {
    add: [],
    removeIds: [],
    preferences: { summary: "Likes the outdoors." },
    callSummary: "They called.",
    answered: true,
    callbackAt: null,
    relays: [],
    ...overrides,
  };
}

test("lists every change, one per line", () => {
  const text = confirmationSms({
    plan: plan({
      add: [
        { description: "Board game", url: null },
        { description: "Wool socks", url: "https://example.com/socks" },
      ],
      preferences: {
        summary: "",
        contactPreference: "important_only",
        quietHoursStart: "22:00",
        quietHoursEnd: "08:30",
        surpriseMeAt: "2026-12-01T18:00:00.000Z",
      },
      // 19:00 Toronto on Wednesday 2 December.
      callbackAt: new Date("2026-12-03T00:00:00Z"),
    }),
    removed: ["Old mug"],
    relays: [{ to: "my_santa", message: "Size M, and I love blue" }],
  });
  expect(text).toBe(
    [
      "Ho ho ho! Here's what I noted from our call:",
      "- Added to your wishlist: Board game; Wool socks",
      "- Removed: Old mug",
      "- You'd rather be surprised than make a list",
      "- How to reach you: texts, and calls only when it's important",
      "- Quiet hours: 10pm to 8:30am",
      "- I'll call you back Wednesday, December 2 at 7pm",
      '- Passed on to your Secret Santa: "Size M, and I love blue"',
      "Text me if I got anything wrong.",
    ].join("\n"),
  );
});

test("nothing changed means no text", () => {
  expect(confirmationSms({ plan: plan(), removed: [], relays: [] })).toBeNull();
});

test("equal start and end reads as no quiet hours", () => {
  const text = confirmationSms({
    plan: plan({
      preferences: {
        summary: "",
        quietHoursStart: "00:00",
        quietHoursEnd: "00:00",
      },
    }),
    removed: [],
    relays: [],
  });
  expect(text).toContain("- Quiet hours: none");
});
