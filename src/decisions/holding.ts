import type { UserError } from '../api.ts';

/** An answer the owner gave; `said`: what was answered, in words. */
export type Held = { key: string; title: string; said: string; send: () => Promise<{ userErrors: UserError[] }> };

export type Holding = {
  /** Keeps the answer for a moment, so it can be undone; the one held before is sent now. */
  hold(held: Held): void;
  /** Takes back the answer that is held; null when it was sent already. */
  undo(): Held | null;
  /** Sends what is held, now; settles when nothing is on its way any more. */
  flush(): Promise<void>;
  /** The keys of what is answered but may still wait at its service. */
  pending(): ReadonlySet<string>;
};

/**
 * An answer runs its actions at once, so a swipe made by mistake would be done. It is therefore sent
 * a moment later, one after the other. `failed` gets one that was refused or did not arrive: it still waits.
 */
export function holding(events: { changed(held: Held | null): void; failed(held: Held, error: unknown): void }, wait = 5000): Holding {
  let held: Held | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let last: Promise<void> = Promise.resolve();
  const sending = new Set<string>();

  const take = () => {
    clearTimeout(timer);
    const taken = held;
    held = null;
    if (taken !== null) events.changed(null);
    return taken;
  };
  const flush = () => {
    const now = take();
    if (now === null) return last;
    sending.add(now.key);
    last = last.then(async () => {
      let problem: unknown = null;
      try {
        const { userErrors } = await now.send();
        if (userErrors.length > 0) problem = new Error(userErrors.map((e) => e.message).join(' '));
      } catch (error) {
        problem = error;
      }
      sending.delete(now.key);
      if (problem !== null) events.failed(now, problem);
    });
    return last;
  };
  return {
    hold(next) {
      void flush();
      held = next;
      events.changed(next);
      timer = setTimeout(() => void flush(), wait);
    },
    undo: take,
    flush,
    pending: () => new Set(held === null ? sending : [...sending, held.key]),
  };
}
