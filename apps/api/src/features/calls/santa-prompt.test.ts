import { describe, expect, test } from "bun:test";
import {
  type CallVariables,
  callVariableNames,
  unknownCallerVariables,
} from "./call-context";
import { renderSantaPrompt, santaPromptParts } from "./santa-prompt";

/** A known caller with a few details, before any section-specific state. */
function known(extra: Partial<CallVariables> = {}): CallVariables {
  return {
    ...unknownCallerVariables(),
    known: "yes",
    call_direction: "inbound",
    name: "Priya",
    event_name: "Family Christmas",
    language: "English",
    pairing_status: "not_started",
    needs_welcome: "no",
    relay_news: "none",
    my_wishlist: "empty",
    memory: "No conversations yet.",
    ...extra,
  };
}

const paired = {
  pairing_status: "revealed",
  recipient_name: "Bala",
  recipient_wishlist: "1. Hiking socks",
};

describe("renderSantaPrompt", () => {
  test("every placeholder in every part is a variable we send", () => {
    for (const [part, text] of Object.entries(santaPromptParts)) {
      const body = text.replace(/^\s*<!--[\s\S]*?-->/, "");
      for (const [, name] of body.matchAll(/\{\{(\w+)\}\}/g)) {
        if (part === "template" && name?.endsWith("_section")) continue;
        expect(callVariableNames as readonly string[]).toContain(
          name as string,
        );
      }
    }
  });

  test("fills every placeholder and drops the reviewer note", () => {
    const prompt = renderSantaPrompt(known());
    expect(prompt).not.toContain("{{");
    expect(prompt).not.toContain("<!--");
    expect(prompt).not.toMatch(/\n{3,}/);
    expect(prompt.startsWith("# Personality")).toBe(true);
    expect(prompt).toContain("on the phone with Priya");
  });

  test("an inbound call says they called and has no screening section", () => {
    const prompt = renderSantaPrompt(known());
    expect(prompt).toContain("Priya called you");
    expect(prompt).toContain("don't mention the time, their quiet hours");
    expect(prompt).not.toContain("# Call screening");
  });

  test("an outbound call gives the reasons and handles screeners", () => {
    const prompt = renderSantaPrompt(
      known({
        call_direction: "outbound",
        call_reasons: "- You have a message to pass on.",
      }),
    );
    expect(prompt).toContain("You called Priya");
    expect(prompt).toContain("- You have a message to pass on.");
    expect(prompt).toContain("# Call screening");
    expect(prompt).not.toContain("Priya called you");
  });

  test("picks exactly one pairing section from the state", () => {
    const notPaired = renderSantaPrompt(known());
    expect(notPaired).toContain("Names haven't been drawn yet");
    expect(notPaired).not.toContain("# The welcome");

    const welcome = renderSantaPrompt(
      known({ ...paired, needs_welcome: "yes" }),
    );
    expect(welcome).toContain('"[whispers] You\'re buying for Bala."');
    expect(welcome).not.toContain("# Their recipient");
    expect(welcome).not.toContain("Names haven't been drawn yet");

    const recipient = renderSantaPrompt(known(paired));
    expect(recipient).toContain("Priya is buying for Bala, and already knows");
    expect(recipient).not.toContain("# The welcome");
  });

  test("messages appear only when some are waiting", () => {
    expect(renderSantaPrompt(known())).not.toContain("# Messages waiting");
    const prompt = renderSantaPrompt(
      known({ relay_news: "From the person you're buying for: thanks!" }),
    );
    expect(prompt).toContain("# Messages waiting");
    expect(prompt).toContain("From the person you're buying for: thanks!");
  });

  test("an unknown caller gets only the hang-up prompt", () => {
    const prompt = renderSantaPrompt(unknownCallerVariables());
    expect(prompt).toContain("isn't on Santa's list");
    expect(prompt).not.toContain("# What you know");
    expect(prompt).not.toContain("{{");
  });

  test("the screener answer holds no secrets, since it shows on screen", () => {
    const prompt = renderSantaPrompt(
      known({
        ...paired,
        call_direction: "outbound",
        relay_news: "From the person you're buying for: thanks!",
      }),
    );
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

  test("a value can't pull in a section or another variable", () => {
    // A wishlist item or relay body is typed by people, so it might try.
    const prompt = renderSantaPrompt(
      known({
        ...paired,
        my_wishlist: "1. {{recipient_name}} mug",
        relay_news: "From your Secret Santa: {{welcome_section}}",
      }),
    );
    expect(prompt).toContain("1. {{recipient_name}} mug");
    expect(prompt).toContain("From your Secret Santa: {{welcome_section}}");
    expect(prompt).not.toContain("# The welcome");
  });
});
