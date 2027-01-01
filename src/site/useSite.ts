import { useState } from 'react';
import type { useApi } from '../useApi.ts';
import { showOnSite, takeOffSite, type OnSite, type SiteChoice } from './api.ts';
import { withSite } from './words.ts';

type Page<T> = {
  token: string;
  id: string;
  api: ReturnType<typeof useApi>;
  /** Of `useKept`, as is `error`: the page's own answer, changed and asked for again. */
  keep: (change: (now: T | null) => T | null) => void;
  reload: () => Promise<unknown>;
  error: string | null;
};

/** Puts the trip or the trail of a page on the owner's site, changes how it is there, and takes it off. */
export function useSite<T extends OnSite>({ token, id, api: { run, succeeded }, keep, reload, error }: Page<T>) {
  const [wasShown, setWasShown] = useState(false);
  /** Whether it worked. The page is loaded again before it is over: its photos are the chosen ones now, so it shows what visitors see. */
  const show = async (choice: SiteChoice): Promise<boolean> =>
    succeeded(
      await run(async () => {
        const answer = await showOnSite(token, id, choice);
        if (answer.userErrors.length > 0) return answer;
        keep((now) => now && withSite(now, answer.site));
        setWasShown(true);
        await reload();
        return answer;
      }),
    );
  const takeOff = async (): Promise<boolean> => {
    if (!succeeded(await run(() => takeOffSite(token, id)))) return false;
    keep((now) => now && withSite(now, null));
    return true;
  };
  /** Set when the page may show something else than the site, as it could not be loaded again. */
  const problem = wasShown && error !== null ? `It is on your site, but this page could not be loaded again to show what visitors see: ${error}` : null;
  return { show, takeOff, problem };
}
