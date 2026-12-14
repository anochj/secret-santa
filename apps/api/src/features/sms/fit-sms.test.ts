import { describe, expect, test } from "bun:test";
import { fitSms, withRemovals } from "./fit-sms";

describe("fitting a reply into one text", () => {
  test("a short reply is left alone", () => {
    expect(fitSms("Done!")).toBe("Done!");
  });

  test("past the limit, links give way to the website", () => {
    const text = `Their list: Scarf (link: https://example.com/${"x".repeat(1700)})`;
    const out = fitSms(text);
    expect(out.length).toBeLessThanOrEqual(1600);
    expect(out).toBe("Their list: Scarf (link: (link on santa.anoch.vip)");
  });

  test("still too long without links, it's cut", () => {
    const out = fitSms("x".repeat(2000));
    expect(out).toHaveLength(1600);
    expect(out.endsWith("…")).toBe(true);
  });
});

describe("removals in a reply", () => {
  test("added when the reply doesn't name them", () => {
    expect(withRemovals("The budget is $50.", ["Socks"])).toBe(
      "The budget is $50.\n\nAlso, the person you're buying for took this off their wishlist: Socks.",
    );
  });

  test("not repeated when the reply already names them", () => {
    expect(
      withRemovals("Heads up: they took the socks off their list.", ["Socks"]),
    ).toBe("Heads up: they took the socks off their list.");
  });

  test("nothing to add without removals", () => {
    expect(withRemovals("Hi!", [])).toBe("Hi!");
  });
});
