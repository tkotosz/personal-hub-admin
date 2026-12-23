import { useCallback, useEffect, useState } from 'react';
import type { PageProps } from '../shell/Shell.tsx';
import { Back, ErrorNote, PageHead } from '../ui/parts.tsx';
import { useApi } from '../useApi.ts';
import {
  animeList, animeStatus, chooseReleaseName, formatLabel, hasDay, loadUnmatchedAnime, loadUpcomingAnime, startLabel,
  type Anime, type Unmatched, type UpcomingAnime,
} from './anime.ts';

const lists = { WATCHING: 'Watching', PLANNED: 'Planned' };

/** `marked`: tells which ones are on the owner's list. */
export function AnimeRows({ anime, dated = false, marked = false }: { anime: Anime[]; dated?: boolean; marked?: boolean }) {
  return <div className="rows">{anime.map(one =>
    <a key={one.malId} className="r" target="_blank" rel="noreferrer" href={one.url} onClick={e => e.stopPropagation()}>
      <div className="t">
        <b>{one.title}</b>
        <span>{[dated && startLabel(one.startsOn), marked && one.list && lists[one.list], formatLabel(one.format),
          one.originalTitle !== one.title && one.originalTitle].filter(Boolean).join(' · ')}</span>
      </div>
      <span className="end" aria-hidden="true">↗</span>
    </a>)}</div>;
}

export function AnimeNotice({ source }: Pick<UpcomingAnime['syncUpcomingAnime'], 'source'>) {
  const status = animeStatus(source);
  return status && <p className="muted empty">{status} <a href={'/sources?source=' + source.id}>Sources</a></p>;
}

/** The first five with a day: a widget's rows. */
export function NextAnime({ data: { syncUpcomingAnime: { nodes, source } }, marked, none }: { data: UpcomingAnime; marked?: boolean; none: string }) {
  const anime = nodes.filter(hasDay).slice(0, 5);
  return <>
    <AnimeNotice source={source} />
    {anime.length ? <AnimeRows anime={anime} dated marked={marked} /> : source.status.lastSuccessAt && <p className="muted empty">{none}</p>}
  </>;
}

/** The anime being watched whose episodes are not found on nyaa: the owner says under which name they are uploaded. */
function NotFound({ token, onSessionExpired }: Pick<PageProps, 'token' | 'onSessionExpired'>) {
  const { run, busy, error, succeeded } = useApi(onSessionExpired);
  const [unmatched, setUnmatched] = useState<Unmatched>();
  const [names, setNames] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState<string | null>(null);
  const reload = useCallback(() => run(async () => setUnmatched(await loadUnmatchedAnime(token))), [run, token]);
  useEffect(() => void reload(), [reload]);
  const save = async (malId: string, title: string, name: string) => {
    setNotice(null);
    if (!succeeded(await run(() => chooseReleaseName(token, malId, name)))) return;
    setNotice(`${title} is “${name}” on nyaa from now on.`);
    await reload();
  };
  return <>
    <ErrorNote message={error} onRetry={() => void reload()} />
    {notice !== null && <p className="ok" role="status">{notice}</p>}
    {unmatched !== undefined && unmatched.anime.length > 0 && <section aria-label="Not found on nyaa">
      <h2>Not found on nyaa</h2>
      <p className="muted">You are watching these, but no episode was found for 10 days. Choose the name they are uploaded under, if it is listed.</p>
      <div className="card">{unmatched.anime.map(({ malId, title, originalTitle }) => <div className="form" key={malId}>
        <label><span>{title}{originalTitle !== title && ' · ' + originalTitle}</span>
          <select value={names[malId] ?? ''} onChange={e => setNames({ ...names, [malId]: e.target.value })}>
            <option value="">Choose a name</option>
            {unmatched.releaseNames.map(name => <option key={name}>{name}</option>)}
          </select>
        </label>
        <button className="btn" disabled={busy || !names[malId]} aria-label={'Save the name of ' + title}
          onClick={() => void save(malId, title, names[malId])}>Save</button>
      </div>)}</div>
    </section>}
  </>;
}

export function AnimePage({ token, navigate, search, onSessionExpired }: PageProps) {
  const [list, setList] = useState(animeList(search.get('anime')));
  const [data, setData] = useState<UpcomingAnime['syncUpcomingAnime']>();
  const [retry, setRetry] = useState(0);
  const { run, error } = useApi(onSessionExpired);
  useEffect(() => {
    let current = true;
    setData(undefined);
    void run(() => loadUpcomingAnime(token, list, new Date())).then(result => { if (current && result) setData(result); });
    return () => { current = false; };
  }, [run, token, list, retry]);
  useEffect(() => { history.replaceState(history.state, '', '/sources?anime=' + list); }, [list]);

  const nodes = data?.nodes ?? [];
  return <>
    <Back to="/sources" label="Sources" navigate={navigate} />
    <PageHead title="Upcoming anime" sub="Starting in the next 30 days" />
    <div className="form">
      <select aria-label="Which anime" value={list} onChange={e => setList(animeList(e.target.value))}>
        <option value="all">Everything</option><option value="planned">Planned only</option>
      </select>
    </div>
    <NotFound token={token} onSessionExpired={onSessionExpired} />
    <ErrorNote message={error} onRetry={() => setRetry(n => n + 1)} />
    {!data && !error && <p className="muted">Loading…</p>}
    {data && <>
      <AnimeNotice source={data.source} />
      {!nodes.length && data.source.status.lastSuccessAt && <p className="muted">{list === 'planned'
        ? 'None of your planned anime start in the next 30 days.' : 'No anime start in the next 30 days.'}</p>}
      {[...new Set(nodes.map(a => a.startsOn))].map(day => <section key={day} aria-label={startLabel(day)}>
        <h3>{startLabel(day)}</h3>
        <div className="card"><AnimeRows anime={nodes.filter(a => a.startsOn === day)} marked={list === 'all'} /></div>
      </section>)}
    </>}
  </>;
}
