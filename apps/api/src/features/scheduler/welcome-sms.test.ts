import { describe, expect, test } from "bun:test";
import {
  type CallVariables,
  unknownCallerVariables,
} from "../calls/call-context";
import { missedWelcomeSms, welcomeSms } from "./welcome-sms";

function vars(overrides: Partial<CallVariables>): CallVariables {
  return {
    ...unknownCallerVariables(),
    known: "yes",
    name: "Bala",
    event_name: "Family Christmas",
    event_date: "Friday, December 25, 2026",
    gift_deadline: "Friday, December 18, 2026",
    budget: "$50",
    recipient_name: "Chitra",
    recipient_wishlist: "empty",
    quiet_hours: "21:00 to 09:00",
    ...overrides,
  };
}

describe("welcome texts", () => {
  test("the missed-call text never names anyone but the event", () => {
    const body = missedWelcomeSms("Family Christmas");
    expect(body).toContain("I tried calling you about Family Christmas");
    expect(body).toContain("Save it as Santa");
  });

  test("the welcome text reveals their recipient and the details", () => {
    const body = welcomeSms(vars({}));
    expect(body).toContain("you're buying for Chitra!");
    expect(body).toContain(
      "Date: Friday, December 25, 2026. Budget: $50. Gifts due: Friday, December 18, 2026.",
    );
    expect(body).toContain("I stay quiet from 21:00 to 09:00");
    expect(body).not.toContain("ideas from their list");
  });

  test("it names at most two wishlist items, without the numbering", () => {
    const body = welcomeSms(
      vars({ recipient_wishlist: "1. Wool socks\n2. A novel\n3. Tea" }),
    );
    expect(body).toContain(
      "A couple of ideas from their list: Wool socks; A novel.",
    );
    expect(body).not.toContain("Tea");
  });

  test("items with links point to the website instead of saying 'link saved'", () => {
    const body = welcomeSms(
      vars({ recipient_wishlist: "1. Wool socks (link saved)\n2. A novel" }),
    );
    expect(body).toContain(
      "A couple of ideas from their list: Wool socks; A novel. Their full list, with links, is on santa.anoch.vip.",
    );
    expect(body).not.toContain("link saved");
  });

  test("long items are cut, so the longest text still fits in one Twilio message", () => {
    const long = "x".repeat(2000);
    const body = welcomeSms(
      vars({
        event_name: "E".repeat(100),
        recipient_name: "R".repeat(100),
        event_date: "Wednesday, September 30, 2026",
        gift_deadline: "Wednesday, September 30, 2026",
        budget: "$100000",
        recipient_wishlist: `1. ${long}\n2. ${long}`,
      }),
    );
    expect(body).toContain(`${"x".repeat(99)}…; ${"x".repeat(99)}….`);
    expect(body.length).toBeLessThanOrEqual(1600);
  });

  test("a recipient who'd rather be surprised gets no list line", () => {
    const body = welcomeSms(
      vars({ recipient_wishlist: "empty: they'd rather be surprised" }),
    );
    expect(body).not.toContain("ideas from their list");
  });

  test("undecided details read naturally", () => {
    const body = welcomeSms(
      vars({
        event_date: "not decided yet",
        budget: "not decided yet",
        gift_deadline: "not decided yet",
      }),
    );
    expect(body).toContain(
      "Date: not decided yet. Budget: not decided yet. Gifts due: not decided yet.",
    );
  });
});
