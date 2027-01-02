import { useState } from 'react';
import { SessionExpired } from '../api.ts';
import type { useApi } from '../useApi.ts';
import { showKitOnSite, showOnSite, takeKitOffSite, takeOffSite, type KitAnswer, type KitOnSite, type OnSite, type SiteChoice } from './api.ts';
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

/** Asks the service, and the page's own answer again where only that tells what is on the site now. */
export function useAsked<T extends { site: object | null }>({ reload, error }: Pick<Page<T>, 'reload' | 'error'>) {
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
  /** Set while the page may show something else than the site, as it could not be loaded again. */
  const problem =
    left === null || error === null
      ? null
      : left === 'on'
        ? `It is on your site, but this page could not be loaded again to show what visitors see: ${error}`
        : `It is not known whether it is on your site, as this page could not be loaded again: ${error}`;
  return { ask, loadAgain, isKnown: () => setLeft(null), problem, retry: () => void loadAgain(left ?? 'unknown') };
}

/** Puts the trip, the trail or the lake of a page on the owner's site, changes how it is there, and takes it off. */
export function useSite<T extends OnSite>({ token, id, api: { run, succeeded }, keep, reload, error }: Page<T>) {
  const { ask, loadAgain, isKnown, problem, retry } = useAsked({ reload, error });
  /** Whether the service could not ask the others at the last change: the rest of it follows. */
  const [isPending, setIsPending] = useState(false);
  /** Whether it worked. `photos`: those the page shows now. The page is loaded again before it is over: its photos are the chosen ones now, so it shows what visitors see. */
  const show = async (choice: SiteChoice, photos: string[]): Promise<boolean> =>
    succeeded(
      await run(async () => {
        const answer = await ask('show', () => showOnSite(token, id, choice, photos));
        if (answer.userErrors.length > 0) return answer;
        keep((now) => now && withSite(now, answer.site));
        setIsPending(answer.isPending);
        await loadAgain('on');
        return answer;
      }),
    );
  const takeOff = async (): Promise<boolean> => {
    if (!succeeded(await run(() => ask('takeOff', () => takeOffSite(token, id))))) return false;
    keep((now) => now && withSite(now, null));
    isKnown();
    setIsPending(false);
    return true;
  };
  return { show, takeOff, isPending, problem, retry };
}

/** The same for a kit. Nothing is chosen by putting it there, so what the service answers is enough, and it is loaded again only without an answer. */
export function useKitSite<T extends KitOnSite>({ token, id, api: { run, succeeded }, keep, reload, error }: Page<T>) {
  const { ask, isKnown, problem, retry } = useAsked({ reload, error });
  const change = async (wanted: 'show' | 'takeOff', call: () => Promise<KitAnswer>): Promise<boolean> => {
    const result = await run(() => ask(wanted, call));
    if (!succeeded(result) || result?.kit == null) return false;
    const { site, siteSlug } = result.kit;
    keep((now) => now && { ...now, site, siteSlug });
    isKnown();
    return true;
  };
  return { show: (slug: string) => change('show', () => showKitOnSite(token, id, slug)), takeOff: () => change('takeOff', () => takeKitOffSite(token, id)), problem, retry };
}
