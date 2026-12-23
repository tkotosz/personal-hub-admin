export interface Saver<T> {
  /** Saves the value once no newer one came for a moment: a value can change with every letter typed. */
  later(value: T, onFailure: (error: unknown) => void): void;
  /** Saves what still waits, now. */
  flush(): void;
}

/** Saves the newest value only, one save after the other, so an older one never lands last. */
export function saver<T>(save: (value: T) => Promise<void>, wait = 600): Saver<T> {
  let waiting: { value: T; onFailure: (error: unknown) => void } | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let last: Promise<void> = Promise.resolve();
  const flush = () => {
    clearTimeout(timer);
    if (waiting === null) return;
    const { value, onFailure } = waiting;
    waiting = null;
    last = last.then(() => save(value)).catch(onFailure);
  };
  return {
    later(value, onFailure) {
      waiting = { value, onFailure };
      clearTimeout(timer);
      timer = setTimeout(flush, wait);
    },
    flush,
  };
}
