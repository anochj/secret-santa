import { afterEach, beforeEach, expect, spyOn, test } from "bun:test";
import { createBackgroundJobs } from "./background-jobs";

let errorSpy: ReturnType<typeof spyOn>;
beforeEach(() => {
  errorSpy = spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => errorSpy.mockRestore());

test("drain resolves at once with nothing running", async () => {
  expect(await createBackgroundJobs().drain(1_000)).toBe(true);
});

test("drain waits for a running job to finish", async () => {
  const jobs = createBackgroundJobs();
  let finished = false;
  jobs.run(
    Bun.sleep(20).then(() => {
      finished = true;
    }),
    "job failed",
  );

  expect(await jobs.drain(1_000)).toBe(true);
  expect(finished).toBe(true);
});

test("drain gives up after the timeout", async () => {
  const jobs = createBackgroundJobs();
  jobs.run(new Promise(() => {}), "job failed");

  const started = Date.now();
  expect(await jobs.drain(30)).toBe(false);
  expect(Date.now() - started).toBeLessThan(500);
});

test("a failed job is logged and doesn't fail the drain", async () => {
  const jobs = createBackgroundJobs();
  const error = new Error("boom");
  jobs.run(Promise.reject(error), "inbound SMS failed");

  expect(await jobs.drain(1_000)).toBe(true);
  expect(errorSpy).toHaveBeenCalledWith("inbound SMS failed", error);
});

test("drain also waits for jobs started while it waits", async () => {
  const jobs = createBackgroundJobs();
  let lateFinished = false;
  jobs.run(
    Bun.sleep(10).then(() => {
      jobs.run(
        Bun.sleep(20).then(() => {
          lateFinished = true;
        }),
        "late job failed",
      );
    }),
    "job failed",
  );

  expect(await jobs.drain(1_000)).toBe(true);
  expect(lateFinished).toBe(true);
});
