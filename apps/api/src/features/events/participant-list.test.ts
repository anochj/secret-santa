import { expect, test } from "bun:test";
import { PARTICIPANT_LIST_MAX, parseParticipantList } from "./participant-list";

test("one Name, phone per line; tabs work, blank lines are skipped", () => {
  expect(
    parseParticipantList(
      "Priya, 416 555 0101\n\n  Raj\t(647) 555-0102  \r\nDr. Lee, Jr., +14165550103\n",
    ),
  ).toEqual({
    ok: true,
    people: [
      { line: 1, name: "Priya", phone: "416 555 0101" },
      { line: 3, name: "Raj", phone: "(647) 555-0102" },
      { line: 4, name: "Dr. Lee, Jr.", phone: "+14165550103" },
    ],
  });
});

test("a line without a name or phone names its line number", () => {
  expect(parseParticipantList("Priya, 4165550101\n4165550102")).toEqual({
    ok: false,
    message: "Line 2: write it as Name, phone.",
  });
  expect(parseParticipantList("Priya,")).toEqual({
    ok: false,
    message: "Line 1: write it as Name, phone.",
  });
  expect(parseParticipantList(", 4165550101").ok).toBe(false);
});

test("empty and oversized lists are refused", () => {
  expect(parseParticipantList(" \n ").ok).toBe(false);
  const many = Array.from(
    { length: PARTICIPANT_LIST_MAX + 1 },
    (_, i) => `P${i}, 416555${String(i).padStart(4, "0")}`,
  ).join("\n");
  expect(parseParticipantList(many).ok).toBe(false);
});
