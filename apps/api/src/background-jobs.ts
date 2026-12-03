/**
 * Work that runs after the server has already answered (SMS replies, post-call
 * extraction, scheduler ticks), kept so a shutdown can wait for it. The
 * provider got its 200 and won't retry, so work cut off here is lost.
 */
export type BackgroundJobs = ReturnType<typeof createBackgroundJobs>;

export function createBackgroundJobs() {
  const running = new Set<Promise<void>>();

  return {
    /** Lets `job` run on without awaiting it; a failure is logged under `label`. */
    run(job: Promise<unknown>, label: string): void {
      const tracked: Promise<void> = job
        .then(
          () => {},
          (error) => console.error(label, error),
        )
        .finally(() => running.delete(tracked));
      running.add(tracked);
    },

    /**
     * Waits for every job, including ones started while waiting, for at most
     * `timeoutMs`. Resolves true if they all finished in time.
     */
    async drain(timeoutMs: number): Promise<boolean> {
      const timedOut = Bun.sleep(Math.max(0, timeoutMs)).then(() => false);
      while (running.size > 0) {
        const settled = Promise.allSettled([...running]).then(() => true);
        if (!(await Promise.race([settled, timedOut]))) return false;
      }
      return true;
    },
  };
}
