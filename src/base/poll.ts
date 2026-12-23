/** Something the hub is asked again and again. */
export type Asking = {
  /** Asks now, instead of when it would be the time. */
  now: () => void;
  stop: () => void;
};

/**
 * Does `ask` at once, then `every` milliseconds after each answer, `again` milliseconds after a failure, and when the owner comes
 * back to the page. Nothing is asked while nobody looks.
 */
export function keepAsking(ask: () => Promise<void>, every: number, again = 10_000): Asking {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let stopped = false;
  let asking = false;
  let missed = false;
  async function go() {
    clearTimeout(timer);
    if (stopped || document.hidden) return; // coming back to the page asks again
    if (asking) {
      missed = true;
      return;
    }
    asking = true;
    let next = every;
    try {
      await ask();
    } catch {
      next = again;
    }
    asking = false;
    if (missed) next = 0;
    missed = false;
    if (!stopped) timer = setTimeout(() => void go(), next);
  }
  const now = () => void go();
  document.addEventListener('visibilitychange', now);
  now();
  return {
    now,
    stop() {
      stopped = true;
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', now);
    },
  };
}
