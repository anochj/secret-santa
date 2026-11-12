import { expect, test } from "bun:test";
import { announcementDraft, type DetailsForm } from "./announcement-draft";

const before: DetailsForm = {
  name: "Family Christmas",
  eventDate: "2026-12-19",
  giftDeadline: "",
  location: "Nana's",
  budget: "50",
  theme: "",
  notes: "Bala is shy",
};

test("lists only what participants see that changed", () => {
  expect(
    announcementDraft(before, {
      ...before,
      eventDate: "2026-12-20",
      giftDeadline: "2026-12-15",
      location: "",
      budget: "60",
      notes: "Bala is very shy",
    }),
  ).toBe(
    "Event update! Date: Sunday, December 20. Gift deadline: Tuesday, December 15. Location: not decided yet. Budget: $60.",
  );
});

test("nothing to announce for a notes-only or whitespace change", () => {
  expect(
    announcementDraft(before, { ...before, notes: "New note" }),
  ).toBeNull();
  expect(
    announcementDraft(before, { ...before, location: " Nana's " }),
  ).toBeNull();
});
