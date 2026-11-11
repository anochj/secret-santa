import { describe, expect, test } from "bun:test";
import template from "../../agents/prompts/santa-voice.md" with {
  type: "text",
};
import { callVariableNames, unknownCallerVariables } from "./call-context";
import { renderSantaPrompt } from "./santa-prompt";

describe("renderSantaPrompt", () => {
  test("every placeholder in the prompt is a variable we send", () => {
    const used = [...template.matchAll(/\{\{(\w+)\}\}/g)].map((m) => m[1]);
    expect(used.length).toBeGreaterThan(0);
    for (const name of used) {
      expect(callVariableNames as readonly string[]).toContain(name as string);
    }
  });

  test("fills every placeholder and drops the reviewer note", () => {
    const prompt = renderSantaPrompt({
      ...unknownCallerVariables(),
      known: "yes",
      name: "Priya",
      event_name: "Family Christmas",
    });
    expect(prompt).not.toContain("{{");
    expect(prompt).not.toContain("<!--");
    expect(prompt.startsWith("# Who you are")).toBe(true);
    expect(prompt).toContain("calling for Priya");
    expect(prompt).toContain("Family Christmas");
  });

  test("the screener answer holds no secrets, since it shows on screen", () => {
    const prompt = renderSantaPrompt({
      ...unknownCallerVariables(),
      known: "yes",
      name: "Priya",
      event_name: "Family Christmas",
      recipient_name: "Bala",
      recipient_wishlist: "1. Hiking socks",
      relay_news: "From your giftee: thanks!",
    });
    const screening = prompt.slice(
      prompt.indexOf("# Call screening"),
      prompt.indexOf("# Ending"),
    );
    expect(screening).toContain(
      "this is the Family Christmas Secret Santa, calling for Priya",
    );
    for (const secret of ["Bala", "Hiking socks", "thanks!"]) {
      expect(screening).not.toContain(secret);
    }
  });

  test("leaves braces inside a value alone", () => {
    const prompt = renderSantaPrompt({
      ...unknownCallerVariables(),
      known: "yes",
      my_wishlist: "1. {{recipient_name}} mug",
      recipient_name: "Bala",
    });
    expect(prompt).toContain("1. {{recipient_name}} mug");
  });
});
