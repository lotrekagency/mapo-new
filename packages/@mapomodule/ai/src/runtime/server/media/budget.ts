/**
 * The memory the media the server fetches or checks may hold together, in
 * one process (R180): a video of 100 MB is read whole, to be checked, so a
 * few at once would fill the server. A medium reserves the most its kind
 * may weigh before it is read; one that does not fit waits in line, first
 * come first served, up to a time, and then is told to come back. One
 * medium alone always passes, even past the budget. Pure: the time is
 * passed in.
 */

/** A reservation's end: frees its bytes, once. */
export type MediaRelease = () => void;

/** The memory of the media of a process. */
export interface MediaBudget {
  /**
   * Reserves `bytes`, within `max` for all together: the release, or
   * `undefined` when the wait passed `waitMs` or `signal` aborted first.
   */
  acquire(
    bytes: number,
    max: number,
    waitMs: number,
    signal?: AbortSignal,
  ): Promise<MediaRelease | undefined>;
  /** The bytes reserved now. */
  readonly inUse: number;
}

interface Waiter {
  bytes: number;
  max: number;
  grant(release: MediaRelease | undefined): void;
}

/** A budget with nothing reserved. */
export function createMediaBudget(
  timers: {
    setTimeout(run: () => void, ms: number): unknown;
    clearTimeout(timer: unknown): void;
  } = globalThis,
): MediaBudget {
  let inUse = 0;
  const line: Waiter[] = [];

  const fits = (bytes: number, max: number) =>
    inUse === 0 || inUse + bytes <= max;

  const releaseOf = (bytes: number): MediaRelease => {
    let isReleased = false;
    return () => {
      if (isReleased) return;
      isReleased = true;
      inUse -= bytes;
      serve();
    };
  };

  /** Lets in, in order, the waiters that fit now. */
  function serve(): void {
    for (;;) {
      const first = line[0];
      if (!first || !fits(first.bytes, first.max)) return;
      line.shift();
      inUse += first.bytes;
      first.grant(releaseOf(first.bytes));
    }
  }

  return {
    get inUse() {
      return inUse;
    },
    acquire(bytes, max, waitMs, signal) {
      const reserved = Math.max(0, Math.min(bytes, max));
      if (signal?.aborted) return Promise.resolve(undefined);
      if (!line.length && fits(reserved, max)) {
        inUse += reserved;
        return Promise.resolve(releaseOf(reserved));
      }
      return new Promise((resolve) => {
        let isSettled = false;
        const leave = () => {
          const at = line.indexOf(waiter);
          if (at >= 0) line.splice(at, 1);
        };
        const settle = (release: MediaRelease | undefined) => {
          if (isSettled) {
            release?.();
            return;
          }
          isSettled = true;
          timers.clearTimeout(timer);
          signal?.removeEventListener("abort", abort);
          resolve(release);
        };
        const waiter: Waiter = { bytes: reserved, max, grant: settle };
        const timer = timers.setTimeout(() => {
          leave();
          settle(undefined);
          // Who waited behind may fit now that this one left the line.
          serve();
        }, waitMs);
        const abort = () => {
          leave();
          settle(undefined);
          serve();
        };
        signal?.addEventListener("abort", abort, { once: true });
        line.push(waiter);
      });
    },
  };
}
