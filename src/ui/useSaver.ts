import { useCallback, useRef, useState } from 'react';
import { SessionExpired, type UserError } from '../api.ts';

/**
 * Saves what it is given behind whatever is done next, one after the other; of two for the same key only the later one. What could not
 * be saved is in `failed`, with the reason, until the key is given again. `unsaved` is what the hub doesn't have yet for a key: who shows
 * the key again starts from that, not from what the hub said before.
 */
export function useSaver<T>(onSessionExpired: () => void, save: (key: string, value: T) => Promise<UserError[]>) {
  const waiting = useRef(new Map<string, T>());
  /** Until the hub has it: waiting, on its way or failed. */
  const own = useRef(new Map<string, T>());
  const isRunning = useRef(false);
  const now = useRef({ onSessionExpired, save });
  now.current = { onSessionExpired, save };
  /** The key that is being saved. */
  const [saving, setSaving] = useState<string | null>(null);
  const [failed, setFailed] = useState<ReadonlyMap<string, { value: T; problem: string }>>(new Map());

  const run = useCallback(async () => {
    if (isRunning.current) return;
    isRunning.current = true;
    while (waiting.current.size > 0) {
      const [key, value] = waiting.current.entries().next().value!;
      waiting.current.delete(key);
      setSaving(key);
      const problem = await problemOf(() => now.current.save(key, value), () => now.current.onSessionExpired());
      if (waiting.current.has(key)) continue;
      if (problem === null) own.current.delete(key);
      else setFailed((all) => new Map(all).set(key, { value, problem }));
    }
    isRunning.current = false;
    setSaving(null);
  }, []);
  const keep = useCallback(
    (key: string, value: T) => {
      waiting.current.set(key, value);
      own.current.set(key, value);
      setFailed((all) => (all.has(key) ? new Map([...all].filter(([other]) => other !== key)) : all));
      void run();
    },
    [run],
  );
  const unsaved = useCallback((key: string): T | undefined => own.current.get(key), []);
  return { keep, unsaved, saving, failed };
}

async function problemOf(save: () => Promise<UserError[]>, onSessionExpired: () => void): Promise<string | null> {
  try {
    const errors = await save();
    return errors.length === 0 ? null : errors.map((e) => e.message).join(' ');
  } catch (e) {
    if (e instanceof SessionExpired) onSessionExpired();
    return e instanceof Error ? e.message : String(e);
  }
}
