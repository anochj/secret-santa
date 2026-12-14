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
    textRecipientList: false,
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

test("adds their recipient's list with links when they asked for it", () => {
  const text = confirmationSms({
    plan: plan({ textRecipientList: true }),
    removed: [],
    relays: [],
    recipientList: [
      { description: "Wool scarf", url: "https://example.com/scarf" },
      { description: "Candle", url: null },
    ],
  });
  expect(text).toBe(
    [
      "Ho ho ho! Here's what I noted from our call:",
      "- The wishlist of the person you're buying for: Wool scarf (https://example.com/scarf); Candle",
      "Text me if I got anything wrong.",
    ].join("\n"),
  );
});

test("a list too long for one text drops the links", () => {
  const text = confirmationSms({
    plan: plan({ textRecipientList: true }),
    removed: [],
    relays: [],
    recipientList: Array.from({ length: 20 }, (_, i) => ({
      description: `Item ${i + 1}`,
      url: `https://example.com/${"x".repeat(100)}`,
    })),
  });
  expect(text?.length).toBeLessThanOrEqual(1600);
  expect(text).toContain("Item 20. Links: santa.anoch.vip");
  expect(text).not.toContain("https://");
});

test("long changes never push the website line out", () => {
  const text = confirmationSms({
    plan: plan({ textRecipientList: true }),
    removed: Array.from(
      { length: 6 },
      (_, i) => `Removed ${i} ${"x".repeat(300)}`,
    ),
    relays: [],
    recipientList: [{ description: "y".repeat(1700), url: null }],
  });
  expect(text?.length).toBeLessThanOrEqual(1600);
  expect(text).toContain("is on santa.anoch.vip");
  expect(text).toEndWith("Text me if I got anything wrong.");
});

test("when no item fits, it points to the website instead", () => {
  const text = confirmationSms({
    plan: plan({ textRecipientList: true }),
    removed: [],
    relays: [],
    recipientList: [{ description: "x".repeat(1700), url: null }],
  });
  expect(text).toContain(
    "The wishlist of the person you're buying for is on santa.anoch.vip",
  );
  expect(text).not.toContain("empty so far");
});

test("a list too long even without links keeps what fits and the website", () => {
  const text = confirmationSms({
    plan: plan({ textRecipientList: true }),
    removed: [],
    relays: [],
    recipientList: Array.from({ length: 40 }, (_, i) => ({
      description: `Item ${i + 1} ${"x".repeat(60)}`,
      url: null,
    })),
  });
  expect(text?.length).toBeLessThanOrEqual(1600);
  expect(text).toMatch(/, and \d+ more\. Links: santa\.anoch\.vip/);
  expect(text).toEndWith("Text me if I got anything wrong.");
});
