import { describe, expect, test } from "bun:test";
import { routeChannel } from "./channel";
import { isQuiet } from "./quiet-hours";
import { formatTorontoLocal, fromToronto, torontoParts } from "./toronto-time";
import {
  type NudgeStep,
  wishlistNudgeCutoff,
  wishlistNudgeNext,
  wishlistNudgeStep,
} from "./wishlist-nudge-plan";

const RUNS = 1000;
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const DEFAULT_QUIET = { start: "21:00", end: "09:00" };

function randomHhmm(): string {
  const m = Math.floor(Math.random() * 1440);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
}
function plan(
  onboardedAt: Date,
  deadline: Date | null,
  quiet = DEFAULT_QUIET,
): NudgeStep[] {
  const steps: NudgeStep[] = [];
  for (let i = 0; ; i++) {
    const step = wishlistNudgeStep(i, onboardedAt, deadline, quiet);
    if (!step) return steps;
    steps.push(step);
  }
}
const local = (steps: NudgeStep[]) =>
  steps.map((s) => `${s.channel} ${formatTorontoLocal(s.dueAt)}`);

describe("wishlist nudge plan", () => {
  // Tuesday 1 December 2026, 14:00 in Toronto.
  const onboarded = fromToronto(2026, 12, 1, 14 * 60);

  test("a 4-week event: a text after a week, then three calls at different times", () => {
    const deadline = new Date(onboarded.getTime() + 28 * DAY);
    expect(local(plan(onboarded, deadline))).toEqual([
      "sms 2026-12-08T14:00",
      "call 2026-12-13T15:00",
      "call 2026-12-15T18:30",
      "call 2026-12-18T11:00",
    ]);
  });

  test("a 2-week event is squeezed but keeps 2 days between steps", () => {
    const deadline = new Date(onboarded.getTime() + 14 * DAY);
    // The text, due at 21:12, waits for quiet hours to end.
    expect(local(plan(onboarded, deadline))).toEqual([
      "sms 2026-12-05T09:00",
      "call 2026-12-07T11:00",
      "call 2026-12-09T15:00",
      "call 2026-12-11T18:30",
    ]);
  });

  test("a 1-week event gets only what fits before the cutoff", () => {
    const deadline = new Date(onboarded.getTime() + 7 * DAY);
    expect(local(plan(onboarded, deadline))).toEqual(["sms 2026-12-03T14:00"]);
  });

  test("under 2 days before the cutoff, no nudges at all", () => {
    const deadline = new Date(onboarded.getTime() + 4.5 * DAY);
    expect(plan(onboarded, deadline)).toEqual([]);
  });

  test("with no deadline it plans as for 4 weeks", () => {
    expect(wishlistNudgeCutoff(onboarded, null).getTime()).toBe(
      onboarded.getTime() + 25 * DAY,
    );
    expect(plan(onboarded, null)).toHaveLength(4);
  });

  test("any timing: before the cutoff, outside quiet hours, calls 2 days apart", () => {
    for (let i = 0; i < RUNS; i++) {
      const quiet = { start: randomHhmm(), end: randomHhmm() };
      const at = new Date(Date.UTC(2026, 0, 1) + Math.random() * 730 * DAY);
      const deadline =
        Math.random() < 0.1
          ? null
          : new Date(at.getTime() + Math.random() * 70 * DAY);
      const cutoff = wishlistNudgeCutoff(at, deadline);
      const steps = plan(at, deadline, quiet);

      expect(steps.length).toBeLessThanOrEqual(4);
      steps.forEach((step, n) => {
        expect(step.channel).toBe(n === 0 ? "sms" : "call");
        expect(step.dueAt.getTime()).toBeGreaterThan(at.getTime());
        expect(step.dueAt.getTime()).toBeLessThanOrEqual(cutoff.getTime());
        expect(isQuiet(step.dueAt, quiet)).toBe(false);
        const previous = steps[n - 1];
        if (previous) {
          // An hour of slack for DST changes.
          const gap = step.dueAt.getTime() - previous.dueAt.getTime();
          if (n === 1) expect(gap).toBeGreaterThan(0);
          else expect(gap).toBeGreaterThanOrEqual(2 * DAY - HOUR);
        }
      });
    }
  });
});

describe("wishlistNudgeNext", () => {
  test("a late step pushes the next one 2 days out, never past the cutoff", () => {
    for (let i = 0; i < RUNS; i++) {
      const quiet = { start: randomHhmm(), end: randomHhmm() };
      const at = new Date(Date.UTC(2026, 0, 1) + Math.random() * 730 * DAY);
      const deadline = new Date(at.getTime() + Math.random() * 70 * DAY);
      const cutoff = wishlistNudgeCutoff(at, deadline);
      const index = 1 + Math.floor(Math.random() * 3);
      const last = new Date(at.getTime() + Math.random() * 30 * DAY);
      const next = wishlistNudgeNext(index, at, deadline, quiet, last);
      if (!next) continue;
      expect(next.dueAt.getTime()).toBeGreaterThanOrEqual(
        last.getTime() + 2 * DAY,
      );
      expect(next.dueAt.getTime()).toBeLessThanOrEqual(cutoff.getTime());
      expect(isQuiet(next.dueAt, quiet)).toBe(false);
    }
  });
});

describe("delayed nudge calls", () => {
  test("still rotate the time of day", () => {
    const final = 3;
    for (let i = 0; i < RUNS; i++) {
      const at = new Date(Date.UTC(2026, 0, 1) + Math.random() * 730 * DAY);
      const deadline = new Date(at.getTime() + (20 + Math.random() * 40) * DAY);
      let last = wishlistNudgeStep(0, at, deadline, DEFAULT_QUIET)?.dueAt;
      for (let index = 1; last && index <= final; index++) {
        const next = wishlistNudgeNext(
          index,
          at,
          deadline,
          DEFAULT_QUIET,
          last,
        );
        if (!next) break;
        if (index > 1) {
          expect(torontoParts(next.dueAt).minutes).not.toBe(
            torontoParts(last).minutes,
          );
        }
        // Sometimes down for a while, so the step runs late.
        last = new Date(
          next.dueAt.getTime() +
            (Math.random() < 0.5 ? 0 : Math.random() * 3 * DAY),
        );
      }
    }
  });

  test("the example from review: the first call 3.5 hours late", () => {
    const onboarded = fromToronto(2026, 12, 1, 14 * 60);
    const deadline = fromToronto(2026, 12, 29, 14 * 60);
    const ranAt = fromToronto(2026, 12, 13, 18 * 60 + 30);
    const next = wishlistNudgeNext(
      2,
      onboarded,
      deadline,
      DEFAULT_QUIET,
      ranAt,
    );
    expect(next && formatTorontoLocal(next.dueAt)).toBe("2026-12-16T11:00");
  });

  test("the example from review: a text 15 days late", () => {
    const onboarded = fromToronto(2026, 12, 1, 14 * 60);
    const deadline = fromToronto(2026, 12, 29, 14 * 60);
    const times: string[] = [];
    let last = fromToronto(2026, 12, 16, 14 * 60);
    for (let index = 1; index <= 3; index++) {
      const next = wishlistNudgeNext(
        index,
        onboarded,
        deadline,
        DEFAULT_QUIET,
        last,
      );
      if (!next) break;
      times.push(formatTorontoLocal(next.dueAt));
      last = next.dueAt;
    }
    expect(times).toEqual([
      "2026-12-18T15:00",
      "2026-12-20T18:30",
      "2026-12-23T11:00",
    ]);
  });
});

describe("routeChannel", () => {
  test("follows their preference and the topic's priority", () => {
    const route = (
      preference: "call" | "sms" | "important_only" | null,
      priority: "low" | "medium" | "high",
      textsOnly = false,
    ) => routeChannel({ preference, priority, textsOnly });

    expect(route("sms", "high")).toBe("sms");
    expect(route("important_only", "medium")).toBe("sms");
    expect(route("important_only", "high")).toBe("call");
    expect(route("call", "medium")).toBe("call");
    expect(route("call", "low")).toBe("sms");
    expect(route(null, "medium")).toBe("call");
    expect(route("call", "high", true)).toBe("sms");
  });
});
