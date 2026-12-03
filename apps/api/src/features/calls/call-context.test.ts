import { describe, expect, test } from "bun:test";
import { callKeywords, unknownCallerVariables } from "./call-context";

const vars = (name: string, recipient_name: string) => ({
  ...unknownCallerVariables(),
  name,
  recipient_name,
});

describe("callKeywords", () => {
  test("the words of the caller's and recipient's names, once each", () => {
    expect(callKeywords(vars("Thushy Kumar", " Anoch  Kumar "))).toEqual([
      "Thushy",
      "Kumar",
      "Anoch",
    ]);
  });

  test("nothing for an unknown caller or before a recipient", () => {
    expect(callKeywords(unknownCallerVariables())).toEqual([]);
    expect(callKeywords(vars("Priya", ""))).toEqual(["Priya"]);
  });
});
