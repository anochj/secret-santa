import { describe, expect, test } from "bun:test";
import { goodbyeTimes, headsUpPlan } from "./countdown";
import { fromToronto } from "./toronto-time";

const DAY = 24 * 3_600_000;
// Stored as noon Toronto (event date) and 23:59 Toronto (gift deadline).
const eventDate = fromToronto(2026, 12, 24, 12 * 60);
const deadline = fromToronto(2026, 12, 15, 23 * 60 + 59);
const welcomed = fromToronto(2026, 11, 20, 14 * 60);

describe("goodbyeTimes", () => {
  test("15:00 and 18:30 the day before, until the event day starts", () => {
    expect(goodbyeTimes(eventDate)).toEqual({
      at: fromToronto(2026, 12, 23, 15 * 60),
      missedAt: fromToronto(2026, 12, 23, 18 * 60 + 30),
      endsAt: fromToronto(2026, 12, 24, 0),
    });
  });

  test("across a month boundary and the DST change", () => {
    expect(goodbyeTimes(fromToronto(2026, 11, 1, 12 * 60)).at).toEqual(
      fromToronto(2026, 10, 31, 15 * 60),
    );
  });
});

describe("headsUpPlan", () => {
  test("queued 10 days before, due at 15:00 a week before", () => {
    expect(
      headsUpPlan({
        giftDeadline: deadline,
        goodbyeAt: goodbyeTimes(eventDate).at,
        onboardedAt: welcomed,
      }),
    ).toEqual({
      queueAt: new Date(deadline.getTime() - 10 * DAY),
      dueAt: fromToronto(2026, 12, 8, 15 * 60),
      deadline,
    });
  });

  test("none without a deadline, near the goodbye, or soon after the welcome", () => {
    const plan = (giftDeadline: Date | null, onboardedAt = welcomed) =>
      headsUpPlan({
        giftDeadline,
        goodbyeAt: goodbyeTimes(eventDate).at,
        onboardedAt,
      });
    expect(plan(null)).toBeNull();
    // The goodbye is 23 December at 15:00.
    expect(plan(fromToronto(2026, 12, 21, 23 * 60 + 59))).toBeNull();
    expect(plan(fromToronto(2026, 12, 19, 23 * 60 + 59))).not.toBeNull();
    expect(plan(deadline, fromToronto(2026, 12, 10, 12 * 60))).toBeNull();
    // With no goodbye, only the deadline matters.
    expect(
      headsUpPlan({
        giftDeadline: fromToronto(2026, 12, 21, 23 * 60 + 59),
        goodbyeAt: null,
        onboardedAt: welcomed,
      }),
    ).not.toBeNull();
  });
});
