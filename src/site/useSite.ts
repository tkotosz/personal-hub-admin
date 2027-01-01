import { useState } from 'react';
import { SessionExpired } from '../api.ts';
import type { useApi } from '../useApi.ts';
import { showOnSite, takeOffSite, type OnSite, type SiteChoice } from './api.ts';
import { withoutAnswer, withSite } from './words.ts';

type Page<T> = {
  token: string;
  id: string;
  api: ReturnType<typeof useApi>;
  /** Of `useKept`, as is `error`: the page's own answer, changed and asked for again. */
  keep: (change: (now: T | null) => T | null) => void;
  /** Gives the new answer, undefined when there was none. */
  reload: () => Promise<T | null | undefined>;
  error: string | null;
};

/** Puts the trip or the trail of a page on the owner's site, changes how it is there, and takes it off. */
export function useSite<T extends OnSite>({ token, id, api: { run, succeeded }, keep, reload, error }: Page<T>) {
  /** What was known when the page could not be loaded again after a change. */
  const [left, setLeft] = useState<'on' | 'unknown' | null>(null);
  const loadAgain = async (otherwise: 'on' | 'unknown') => {
    const now = await reload();
    setLeft(now === undefined ? otherwise : null);
    return now;
  };
  /** A call without an answer may have been done all the same: the page is asked again before it is over. */
  const ask = async <A,>(wanted: 'show' | 'takeOff', call: () => Promise<A>): Promise<A> => {
    try {
      return await call();
    } catch (e) {
      if (e instanceof SessionExpired) throw e;
      const now = await loadAgain('unknown');
      throw new Error(withoutAnswer(e instanceof Error ? e.message : String(e), wanted, now === undefined ? undefined : (now?.site ?? null)));
    }
  };
  /** Whether it worked. The page is loaded again before it is over: its photos are the chosen ones now, so it shows what visitors see. */
  const show = async (choice: SiteChoice): Promise<boolean> =>
    succeeded(
      await run(async () => {
        const answer = await ask('show', () => showOnSite(token, id, choice));
        if (answer.userErrors.length > 0) return answer;
        keep((now) => now && withSite(now, answer.site));
        await loadAgain('on');
        return answer;
      }),
    );
  const takeOff = async (): Promise<boolean> => {
    if (!succeeded(await run(() => ask('takeOff', () => takeOffSite(token, id))))) return false;
    keep((now) => now && withSite(now, null));
    setLeft(null);
    return true;
  };
  /** Set while the page may show something else than the site, as it could not be loaded again. */
  const problem =
    left === null || error === null
      ? null
      : left === 'on'
        ? `It is on your site, but this page could not be loaded again to show what visitors see: ${error}`
        : `It is not known whether it is on your site, as this page could not be loaded again: ${error}`;
  return { show, takeOff, problem, retry: () => void loadAgain(left ?? 'unknown') };
}
