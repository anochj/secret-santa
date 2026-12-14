import { describe, expect, test } from "bun:test";
import { recipientUpdateSms, SMS_MAX_CHARS } from "./recipient-update.service";

const item = (id: number, description: string) => ({
  id,
  description,
  url: null,
});

describe("recipientUpdateSms", () => {
  test("names every item that fits", () => {
    const items = [item(1, "Socks"), item(2, "Scarf")];
    expect(recipientUpdateSms(items)).toEqual({
      body: "Santa here! The person you're buying for added to their wishlist: Socks; Scarf. Text me if you'd like to ask them anything.",
      named: items,
    });
  });

  test("includes an item's link, so they can buy the right one", () => {
    const items = [
      { id: 1, description: "Wool scarf", url: "https://example.com/scarf" },
    ];
    expect(recipientUpdateSms(items).body).toContain(
      "Wool scarf (https://example.com/scarf)",
    );
  });

  test("many long removals still leave a text within Twilio's limit", () => {
    const removed = Array.from({ length: 8 }, (_, i) => ({
      id: i + 1,
      description: `Removed ${i} ${"x".repeat(300)}`,
      url: null,
    }));
    const { body } = recipientUpdateSms(
      [{ id: 20, description: "Hat", url: null }],
      removed,
    );
    expect(body.length).toBeLessThanOrEqual(SMS_MAX_CHARS);
    expect(body).toContain("Hat.");
    expect(body).toContain("; and 3 more.");
  });

  test("items taken off come after the new ones", () => {
    const { body } = recipientUpdateSms(
      [{ id: 2, description: "Scarf", url: null }],
      [{ id: 1, description: "Socks", url: null }],
    );
    expect(body).toBe(
      "Santa here! The person you're buying for added to their wishlist: Scarf. They took this off it: Socks. Text me if you'd like to ask them anything.",
    );
  });

  test("a link too long to fit is left to the website, never cut", () => {
    const url = `https://example.com/${"x".repeat(1700)}`;
    const { body } = recipientUpdateSms([
      { id: 1, description: "Wool scarf", url },
    ]);
    expect(body.length).toBeLessThanOrEqual(SMS_MAX_CHARS);
    expect(body).toContain("Wool scarf.");
    expect(body).toContain("Links: santa.anoch.vip.");
    expect(body).not.toContain("https://");
  });

  test("past Twilio's limit, names what fits and counts the rest", () => {
    const items = Array.from({ length: 40 }, (_, i) =>
      item(i + 1, `Item ${i + 1} ${"x".repeat(60)}`),
    );
    const { body, named } = recipientUpdateSms(items);
    expect(body.length).toBeLessThanOrEqual(SMS_MAX_CHARS);
    expect(named.length).toBeGreaterThan(1);
    expect(named).toEqual(items.slice(0, named.length));
    expect(body).toContain(
      `, and ${items.length - named.length} more (ask me about them).`,
    );
  });

  test("one item too long on its own is cut short", () => {
    const { body, named } = recipientUpdateSms([
      item(1, "y".repeat(2000)),
      item(2, "Socks"),
    ]);
    expect(body.length).toBe(SMS_MAX_CHARS);
    expect(body).toContain("y…, and 1 more (ask me about them).");
    expect(named.map((i) => i.id)).toEqual([1]);
  });
});
