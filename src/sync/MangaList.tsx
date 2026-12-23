import { useCallback, useEffect, useState } from 'react';
import type { PageProps } from '../shell/Shell.tsx';
import { ErrorNote } from '../ui/parts.tsx';
import { useApi } from '../useApi.ts';
import { chooseSeries, loadManga, mangaState, seriesLabel, type Manga } from './manga.ts';

export function MangaRows({ manga }: { manga: Manga[] }) {
  if (!manga.length) return <p className="muted empty">No manga yet. They come with the next fetch of MyAnimeList.</p>;
  return manga.map(one => <div key={one.malId} className="r">
    <div className="t">
      <a href={one.url} target="_blank" rel="noreferrer"><b>{one.title}</b></a>
      {one.originalTitle !== one.title && <span>{one.originalTitle}</span>}
      <span>{mangaState(one)}</span>
      <span>You read {one.chaptersRead}
        {one.series !== null && <> · <a href={one.series.url} target="_blank" rel="noreferrer">MangaUpdates</a></>}</span>
    </div>
  </div>);
}

/** The manga the source `manga` looks for: the ones it can't find surely, for the owner to choose, then all of them. */
export function MangaList({ token, onSessionExpired }: Pick<PageProps, 'token' | 'onSessionExpired'>) {
  const { run, busy, error, succeeded } = useApi(onSessionExpired);
  const [manga, setManga] = useState<Manga[]>();
  const [chosen, setChosen] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState<string | null>(null);
  const reload = useCallback(() => run(async () => setManga(await loadManga(token))), [run, token]);
  useEffect(() => void reload(), [reload]);
  const save = async ({ malId, title }: Manga) => {
    setNotice(null);
    if (!succeeded(await run(() => chooseSeries(token, malId, chosen[malId])))) return;
    setNotice(`${title} is chosen. Its next new chapter is told.`);
    await reload();
  };
  const unsure = (manga ?? []).filter(one => one.series === null && one.candidates.length > 0);
  return <>
    <ErrorNote message={error} onRetry={() => void reload()} />
    {notice !== null && <p className="ok" role="status">{notice}</p>}
    {unsure.length > 0 && <section aria-label="Which manga is it?">
      <h2>Which manga is it?</h2>
      <p className="muted">These could not be found surely on MangaUpdates. Choose the right one, if it is listed.</p>
      <div className="card">{unsure.map(one => <div className="form" key={one.malId}>
        <label><span>{one.title}{one.originalTitle !== one.title && ' · ' + one.originalTitle}</span>
          <select value={chosen[one.malId] ?? ''} onChange={e => setChosen({ ...chosen, [one.malId]: e.target.value })}>
            <option value="">Choose a manga</option>
            {one.candidates.map(series => <option key={series.id} value={series.id}>{seriesLabel(series)}</option>)}
          </select>
        </label>
        <button className="btn" disabled={busy || !chosen[one.malId]} aria-label={'Save the choice for ' + one.title}
          onClick={() => void save(one)}>Save</button>
      </div>)}</div>
    </section>}
    <section aria-label="Manga you are reading">
      <h2>Manga you are reading</h2>
      {manga ? <div className="card list"><MangaRows manga={manga} /></div> : error === null && <p className="muted">Loading…</p>}
      <p className="muted">Chapters from <a href="https://www.mangaupdates.com/" target="_blank" rel="noreferrer">MangaUpdates</a>, which may count them differently from MyAnimeList.</p>
    </section>
  </>;
}
