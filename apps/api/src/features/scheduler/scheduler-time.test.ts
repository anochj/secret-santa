import { describe, expect, test } from "bun:test";
import { isQuiet, nextAllowed } from "./quiet-hours";
import {
  formatTorontoLocal,
  fromToronto,
  parseTorontoLocal,
  torontoParts,
} from "./toronto-time";
import {
  nextWelcomeStep,
  WELCOME_PLAN,
  welcomeDueAt,
  welcomeStep,
  welcomeStepNow,
} from "./welcome-plan";

const RUNS = 1000;
const HOUR = 3_600_000;
const DEFAULT_QUIET = { start: "21:00", end: "09:00" };

function randomHhmm(): string {
  const m = Math.floor(Math.random() * 1440);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
}
/** Any instant in 2026 and 2027, covering both DST changes. */
function randomDate(): Date {
  const start = Date.UTC(2026, 0, 1);
  return new Date(start + Math.random() * 730 * 24 * HOUR);
}

describe("Toronto time", () => {
  test("converts known winter and summer times", () => {
    // EST is UTC-5 in December, EDT is UTC-4 in July.
    expect(fromToronto(2026, 12, 1, 18 * 60).toISOString()).toBe(
      "2026-12-01T23:00:00.000Z",
    );
    expect(fromToronto(2026, 7, 1, 18 * 60).toISOString()).toBe(
      "2026-07-01T22:00:00.000Z",
    );
    expect(torontoParts(new Date("2026-12-02T03:30:00Z"))).toEqual({
      year: 2026,
      month: 12,
      day: 1,
      minutes: 22 * 60 + 30,
    });
  });

  test("handles both DST changes", () => {
    // 8 March 2026: 02:00 jumps to 03:00, so 02:30 doesn't exist and means 03:30.
    expect(formatTorontoLocal(fromToronto(2026, 3, 8, 2 * 60 + 30))).toBe(
      "2026-03-08T03:30",
    );
    expect(fromToronto(2026, 3, 8, 3 * 60 + 30).toISOString()).toBe(
      "2026-03-08T07:30:00.000Z",
    );
    // 1 November 2026: 01:30 happens twice; take the first (EDT).
    expect(fromToronto(2026, 11, 1, 60 + 30).toISOString()).toBe(
      "2026-11-01T05:30:00.000Z",
    );
  });

  test("a spring day with no allowed window moves to the next day", () => {
    // Quiet 03:03 to 02:25: on 8 March, 02:25 is 03:25, already quiet again.
    const quiet = { start: "03:03", end: "02:25" };
    const next = nextAllowed(fromToronto(2026, 3, 8, 0), quiet);
    expect(isQuiet(next, quiet)).toBe(false);
    expect(formatTorontoLocal(next)).toBe("2026-03-09T02:25");
  });

  test("in the autumn overlap it never goes back in time", () => {
    // 05:29Z is 01:29 EST, the second 01:29 on 1 November.
    const at = new Date("2026-11-01T06:29:00Z");
    const quiet = { start: "16:44", end: "01:38" };
    const next = nextAllowed(at, quiet);
    expect(next.getTime()).toBeGreaterThan(at.getTime());
    expect(next.toISOString()).toBe("2026-11-01T06:38:00.000Z");
  });

  test("quiet hours ending inside the spring gap end an hour later", () => {
    const quiet = { start: "09:10", end: "02:42" };
    const next = nextAllowed(fromToronto(2026, 3, 8, 0), quiet);
    expect(isQuiet(next, quiet)).toBe(false);
    expect(formatTorontoLocal(next)).toBe("2026-03-08T03:42");
  });

  test("round-trips local strings", () => {
    for (let i = 0; i < RUNS; i++) {
      const date = new Date(Math.floor(randomDate().getTime() / 60000) * 60000);
      const local = formatTorontoLocal(date);
      const back = parseTorontoLocal(local);
      // Only the repeated hour in November may come back an hour early.
      expect(
        Math.abs((back?.getTime() ?? 0) - date.getTime()),
      ).toBeLessThanOrEqual(HOUR);
      expect(back && formatTorontoLocal(back)).toBe(local);
    }
    expect(parseTorontoLocal("2026-13-01T10:00")).toBeUndefined();
    expect(parseTorontoLocal("tomorrow at 7")).toBeUndefined();
  });
});

describe("quiet hours", () => {
  test("wrap midnight", () => {
    const at = (h: number, m = 0) => fromToronto(2026, 12, 1, h * 60 + m);
    expect(isQuiet(at(20, 59), DEFAULT_QUIET)).toBe(false);
    expect(isQuiet(at(21), DEFAULT_QUIET)).toBe(true);
    expect(isQuiet(at(2), DEFAULT_QUIET)).toBe(true);
    expect(isQuiet(at(9), DEFAULT_QUIET)).toBe(false);
    expect(isQuiet(at(13), { start: "12:00", end: "14:00" })).toBe(true);
    expect(isQuiet(at(13), { start: "10:00", end: "10:00" })).toBe(false);
  });

  test("nextAllowed is never quiet, never earlier, and at most a day later", () => {
    for (let i = 0; i < RUNS; i++) {
      const quiet = { start: randomHhmm(), end: randomHhmm() };
      const date = randomDate();
      const next = nextAllowed(date, quiet);
      expect(isQuiet(next, quiet)).toBe(false);
      expect(next.getTime()).toBeGreaterThanOrEqual(date.getTime());
      // A day, or two when a spring DST day has no allowed window.
      expect(next.getTime() - date.getTime()).toBeLessThanOrEqual(49 * HOUR);
      if (!isQuiet(date, quiet)) expect(next).toEqual(date);
    }
  });

  test("evening at 22:30 moves to 09:00 the next morning", () => {
    const next = nextAllowed(
      fromToronto(2026, 12, 1, 22 * 60 + 30),
      DEFAULT_QUIET,
    );
    expect(formatTorontoLocal(next)).toBe("2026-12-02T09:00");
  });
});

describe("welcome plan", () => {
  test("has two calls, each followed by a text: missed, then the welcome", () => {
    const actions = WELCOME_PLAN.map((_, i) => welcomeStep(i));
    expect(actions).toEqual([
      { action: "call" },
      { action: "sms", message: "missed" },
      { action: "call" },
      { action: "sms", message: "welcome" },
    ]);
    expect(welcomeStep(WELCOME_PLAN.length)).toBeUndefined();
  });

  test("every due time respects quiet hours and the minimum gap", () => {
    for (let i = 0; i < RUNS; i++) {
      const quiet = { start: randomHhmm(), end: randomHhmm() };
      const last = randomDate();
      for (let index = 0; index < WELCOME_PLAN.length; index++) {
        const due = welcomeDueAt(index, last, quiet);
        if (!due) throw new Error("plan step without a due time");
        expect(isQuiet(due, quiet)).toBe(false);
        const gap = WELCOME_PLAN[index]?.gap;
        if (gap && "days" in gap) {
          // On a later Toronto day, at least `days` on.
          const day = (d: Date) => {
            const p = torontoParts(d);
            return Date.UTC(p.year, p.month - 1, p.day) / (24 * HOUR);
          };
          expect(day(due) - day(last)).toBeGreaterThanOrEqual(gap.days);
        } else {
          const floor = gap ? gap.hours * HOUR : 0;
          expect(due.getTime() - last.getTime()).toBeGreaterThanOrEqual(floor);
        }
      }
    }
  });

  test("the second call is the next day, at a different time of day", () => {
    const at = (minutes: number) => {
      const due = welcomeDueAt(
        2,
        fromToronto(2026, 12, 1, minutes),
        DEFAULT_QUIET,
      );
      return due && formatTorontoLocal(due);
    };
    // The missed text an hour after a 14:00 call; the next slot 2 hours on.
    expect(at(15 * 60)).toBe("2026-12-02T18:30");
    expect(at(10 * 60)).toBe("2026-12-02T15:00");
    // An evening Start rolls to the next morning, not the day after.
    expect(at(19 * 60 + 30)).toBe("2026-12-02T11:00");
  });

  test("no step but the final SMS lands after the cutoff, and the plan always ends with it", () => {
    const final = WELCOME_PLAN.length - 1;
    for (let i = 0; i < RUNS; i++) {
      const quiet = { start: randomHhmm(), end: randomHhmm() };
      let at = randomDate();
      const cutoff = new Date(at.getTime() + Math.random() * 15 * 24 * HOUR);
      let index = 0;
      for (;;) {
        const next = nextWelcomeStep(index + 1, at, quiet, cutoff);
        if (!next) break;
        expect(next.index).toBeGreaterThan(index);
        if (next.index !== final) {
          expect(next.dueAt.getTime()).toBeLessThanOrEqual(cutoff.getTime());
        }
        ({ index, dueAt: at } = next);
      }
      expect(index).toBe(final);
    }
  });

  test("a retry held past the cutoff becomes the final SMS, but not the first call", () => {
    const cutoff = new Date("2026-12-04T12:00:00Z");
    const after = new Date("2026-12-05T12:00:00Z");
    const final = WELCOME_PLAN.length - 1;
    expect(welcomeStepNow(2, after, cutoff)).toBe(final);
    expect(welcomeStepNow(2, cutoff, cutoff)).toBe(2);
    expect(welcomeStepNow(2, after, null)).toBe(2);
    expect(welcomeStepNow(0, after, cutoff)).toBe(0);
    expect(welcomeStepNow(final, after, cutoff)).toBe(final);
  });

  test("a step saved under the older six-call plan becomes the welcome text", () => {
    const final = WELCOME_PLAN.length - 1;
    for (const index of [4, 5, 6, 7]) {
      expect(welcomeStepNow(index, new Date(), null)).toBe(final);
    }
  });

  test("without a cutoff the plan runs in full", () => {
    let at = new Date();
    const steps = [0];
    for (;;) {
      const next = nextWelcomeStep(
        (steps.at(-1) ?? 0) + 1,
        at,
        DEFAULT_QUIET,
        null,
      );
      if (!next) break;
      steps.push(next.index);
      at = next.dueAt;
    }
    expect(steps).toEqual(WELCOME_PLAN.map((_, i) => i));
  });

  test("the plan ends after its last step", () => {
    expect(
      welcomeDueAt(WELCOME_PLAN.length, new Date(), DEFAULT_QUIET),
    ).toBeUndefined();
  });
});
