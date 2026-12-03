import { describe, expect, test } from "bun:test";
import { pronunciationRules } from "./pronunciation";

describe("pronunciationRules", () => {
  test("one alias rule per person with a pronunciation", () => {
    expect(
      pronunciationRules([
        { id: 1, name: "Thushy", pronunciation: "Thoo-shee" },
        { id: 2, name: "Bala", pronunciation: null },
      ]),
    ).toEqual([{ name: "Thushy", alias: "Thoo-shee" }]);
  });

  test("skips blank aliases and aliases equal to the name, and trims", () => {
    expect(
      pronunciationRules([
        { id: 1, name: " Priya ", pronunciation: " Pree-ya " },
        { id: 2, name: "Asha", pronunciation: "  " },
        { id: 3, name: "Bala", pronunciation: "Bala" },
      ]),
    ).toEqual([{ name: "Priya", alias: "Pree-ya" }]);
  });

  test("a shared name keeps the earlier person's alias", () => {
    expect(
      pronunciationRules([
        { id: 7, name: "Priya", pronunciation: "Pri-ya" },
        { id: 3, name: "Priya", pronunciation: "Pree-ya" },
      ]),
    ).toEqual([{ name: "Priya", alias: "Pree-ya" }]);
  });
});
