import { LakesView } from '@tkotosz/adventure-kit/lakes';
import { useOver } from '@tkotosz/adventure-kit/ui';
import { useEffect, useRef, useState } from 'react';
import { BackTo } from '../adventures/Back.tsx';
import { useKept } from '../explore/useKept.ts';
import { MAP_PATHS } from '../mapPage/addresses.ts';
import type { PageProps } from '../shell/Shell.tsx';
import { SiteButton } from '../site/SiteForm.tsx';
import { useAsked } from '../site/useSite.ts';
import '../trips/trip.css';
import { ErrorNote, Sheet } from '../ui/parts.tsx';
import { useApi } from '../useApi.ts';
import { loadLakes, removeLake, saveLakeList, type LakeList, type ListedLake, type ListWords } from './api.ts';
import './lakes.css';
import { ListSiteForm } from './ListSiteForm.tsx';
import { SpotNotes } from './SpotNotes.tsx';
import { lakePath } from './words.ts';

/** The lakes worth riding around (`/lakes`), for their owner: those that were, those that are left, and whether the site has them. */
export default function LakesPage({ token, navigate, onSessionExpired }: PageProps) {
  const { value: list, error, reload, keep } = useKept<LakeList>('lakes', () => loadLakes(token), onSessionExpired);
  const { busy, error: problem, setError, run, succeeded } = useApi(onSessionExpired);
  const [over, open, close, isOpen] = useOver<'site'>();
  /** Whether it was put on the site just now. */
  const [isNew, setIsNew] = useState(false);
  const site = useAsked({
    error,
    reload: async () => {
      const now = await reload();
      return now && { site: now.isOnSite ? now : null };
    },
  });

  const bar = (
    <nav className="trip-bar" aria-label="Lakes">
      <BackTo to={MAP_PATHS.all} label="Map" navigate={navigate} />
      <span className="spacer" />
      {list && (
        <SiteButton
          isOn={list.isOnSite}
          onClick={() => {
            setError(null);
            setIsNew(false);
            open('site');
          }}
        />
      )}
    </nav>
  );
  if (!list) {
    return (
      <main className="trip-none">
        {bar}
        <ErrorNote message={error} onRetry={() => void reload()} />
        {error === null && <p className="muted">Looking through your rides…</p>}
      </main>
    );
  }

  const save = async (words: ListWords) => {
    const from = over;
    const isTurned = words.isOnSite !== list.isOnSite;
    const call = () => saveLakeList(token, words);
    const answer = await run(() => (isTurned ? site.ask(words.isOnSite ? 'show' : 'takeOff', call) : call()));
    if (!succeeded(answer)) return;
    keep((now) => ({ ...now, ...answer?.lakes }));
    site.isKnown();
    setIsNew(isTurned && words.isOnSite);
    // one that was just put there stays open: it has the link
    if (!(isTurned && words.isOnSite) && from !== null && isOpen(from)) close();
  };
  const takeOff = async ({ id }: ListedLake) => {
    if (succeeded(await run(() => removeLake(token, id)))) keep((now) => ({ ...now, lakes: now.lakes.filter((lake) => lake.id !== id) }));
  };

  return (
    <>
      <LakesView
        list={list}
        bar={bar}
        hrefOf={({ id }) => lakePath(id)}
        onGo={navigate}
        tools={{ lakeKey: ({ id }) => id, underLake: ({ sums, spot }) => sums.count === 0 && <SpotNotes spot={spot} /> }}
        foot={list.lakes.length > 0 && <TakeOff lakes={list.lakes} busy={busy} onTakeOff={(lake) => void takeOff(lake)} />}
      />
      <div className="trip-problem">
        <ErrorNote message={over === null ? problem : null} />
        {over === null && <ErrorNote message={site.problem ?? error} onRetry={site.problem === null ? () => void reload() : site.retry} />}
      </div>
      {over === 'site' && (
        <Sheet title={list.isOnSite ? 'On my site' : 'Show on my site'} onClose={close}>
          <ListSiteForm list={list} busy={busy} isNew={isNew} onSave={(words) => void save(words)} />
          <ErrorNote message={problem} />
          <ErrorNote message={site.problem} onRetry={site.retry} />
        </Sheet>
      )}
    </>
  );
}

/** At the end of the page and folded, as it is seldom needed. */
function TakeOff({ lakes, busy, onTakeOff }: { lakes: ListedLake[]; busy: boolean; onTakeOff: (lake: ListedLake) => void }) {
  /** The lake that is asked about; with `isOpen` false it was just said that it stays. */
  const [asked, setAsked] = useState<{ id: string; isOpen: boolean } | null>(null);
  const list = useRef<HTMLDetailsElement>(null);
  // the button that had the focus is gone: it goes to the one in its place, never the one that takes the lake off
  useEffect(() => {
    if (asked === null || busy || document.activeElement !== document.body) return;
    const button = list.current!.querySelector<HTMLElement>(`[data-lake="${CSS.escape(asked.id)}"] .btn:last-child`);
    (button ?? list.current!.querySelector('summary')!).focus({ preventScroll: true });
    if (button === null || !asked.isOpen) setAsked(null);
  }, [asked, busy, lakes]);
  const isAsked = ({ id }: ListedLake) => asked?.id === id && asked.isOpen;
  return (
    <details ref={list} className="lap-list">
      <summary>Take a lake off the list</summary>
      <ul>
        {lakes.map((lake) => (
          <li key={lake.id} data-lake={lake.id}>
            <b>{lake.name}</b>
            {!isAsked(lake) && (
              <button type="button" className="btn small" aria-label={`Take ${lake.name} off`} disabled={busy} onClick={() => setAsked({ id: lake.id, isOpen: true })}>
                Take off…
              </button>
            )}
            {isAsked(lake) && (
              <div className="confirm" role="alert">
                What was said about its laps goes too, and its page on your site if it has one. Rides and photos stay.
                <button type="button" className="btn danger" disabled={busy} onClick={() => onTakeOff(lake)}>
                  Take it off
                </button>
                <button type="button" className="btn" onClick={() => setAsked({ id: lake.id, isOpen: false })}>
                  Keep
                </button>
              </div>
            )}
          </li>
        ))}
      </ul>
    </details>
  );
}
