import { useCallback, useEffect, useState } from 'react';
import { graphql } from '../api.ts';
import type { PageProps } from '../shell/Shell.tsx';
import { Back, ErrorNote, PageHead } from '../ui/parts.tsx';
import { useApi } from '../useApi.ts';
import { calendar, country, filmPage, releaseStatus, releaseWindow, type Opening, type Releases } from './releases.ts';

const dateLabel = (day: string) => new Date(day + 'T00:00:00Z').toLocaleDateString('en-GB',
  { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });

export function OpeningRows({ films, dated = false }: { films: Opening[]; dated?: boolean }) {
  return <div className="rows">{films.map(film => {
    const page = filmPage(film);
    return <div className="r" key={film.tmdbId ?? film.imdbId + film.day + film.title}>
      <div className="t">
        <b>{film.title}</b>
        <span>{[dated && dateLabel(film.day), film.limited && 'Limited',
          film.tmdbId === null && film.originalTitle !== film.title && film.originalTitle, ...film.genres].filter(Boolean).join(' · ')}</span>
      </div>
      {page && <a className="btn small" target="_blank" rel="noreferrer" onClick={e => e.stopPropagation()}
        aria-label={'View ' + film.title + ' on ' + page.site} href={page.url}>{page.site} ↗</a>}
    </div>;
  })}</div>;
}

export function ReleaseNotice({ data }: { data: Releases }) {
  const status = releaseStatus(data);
  return status && <p className="muted empty">{status} <a href={'/sources?source=' + data.syncReleases.source.id}>Sources</a></p>;
}

export function ReleaseStats({ token, navigate, onSessionExpired, region }: Pick<PageProps, 'token' | 'navigate' | 'onSessionExpired'> & { region: 'HU' | 'US' }) {
  const { run, error } = useApi(onSessionExpired);
  type Stats = Pick<Releases['syncReleases'], 'refreshedAt' | 'totalCount' | 'missingIds' | 'stale' | 'failed'>;
  const [row, setRow] = useState<Stats>();
  const fields = '{ refreshedAt totalCount missingIds stale failed }';
  const reload = useCallback(() => run(async () => setRow((await graphql<{ syncReleases: Stats }>(token,
    `query CinemaCounts($region: SyncRegion!) { syncReleases(region: $region) ${fields} }`, { region })).syncReleases)), [token, run, fields, region]);
  useEffect(() => void reload(), [reload]);
  return <>
    <ErrorNote message={error} onRetry={() => void reload()} />
    <div className="r">
      <button className="btn" onClick={() => navigate('/sources?releases=' + region)}>{region} calendar</button>
      {row && <div className="t">
        <b>{row.totalCount} films · {row.missingIds} without IMDb ({row.totalCount ? Math.round(100 * row.missingIds / row.totalCount) : 0}%)</b>
        <span>{row.failed && 'Fetch failed · '}{row.stale && 'Stale · '}{row.refreshedAt ? new Date(row.refreshedAt).toLocaleString('en-GB') : 'Never refreshed'}</span>
      </div>}
    </div>
  </>;
}

export function ReleasesPage({ token, navigate, search, onSessionExpired }: PageProps) {
  const [region, setRegion] = useState(country(search.get('releases')));
  const [genre, setGenre] = useState(search.get('genre') ?? '');
  const [text, setText] = useState(search.get('q') ?? '');
  const [data, setData] = useState<Releases>();
  const [retry, setRetry] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const { run } = useApi(onSessionExpired);
  useEffect(() => {
    let current = true;
    setData(undefined);
    setError(null);
    void run(() => calendar(token, region)).then(result => {
      if (!current) return;
      if (result) setData(result);
      else setError('Could not load the release calendar.');
    });
    return () => { current = false; };
  }, [run, token, region, retry]);
  useEffect(() => {
    const query = new URLSearchParams({ releases: region });
    if (genre) query.set('genre', genre);
    if (text) query.set('q', text);
    history.replaceState(history.state, '', '/sources?' + query);
  }, [region, genre, text]);

  const { today, sunday, through } = releaseWindow(new Date());
  const films = data?.syncReleases.nodes ?? [];
  const hungarian = region === 'HU' && data?.syncReleases.source.kind !== 'TMDB';
  const genres = [...new Set([genre, ...films.flatMap(f => f.genres)].filter(Boolean))].sort();
  const shown = films.filter(f => (!genre || f.genres.includes(genre))
    && [f.title, f.originalTitle].some(t => t.toLowerCase().includes(text.trim().toLowerCase())));
  const weeks = [
    ['This week', shown.filter(f => f.day <= sunday)],
    ['Next week', shown.filter(f => f.day > sunday && f.day <= through)],
    ['Later', shown.filter(f => f.day > through)],
  ] as const;

  return <>
    <Back to="/sources" label="Sources" navigate={navigate} />
    <PageHead title="Upcoming releases" sub={hungarian ? 'Cinema openings · from Monday, as far as they are planned' : 'Cinema openings · 30 days from Monday'}>
      <a href="#credits">{hungarian ? 'Credits' : 'TMDB credits'}</a>
    </PageHead>
    <div className="form">
      <input type="search" aria-label="Search releases" placeholder="Search by title" value={text} onChange={e => setText(e.target.value)} />
      <div className="two">
        <select aria-label="Cinema country" value={region} onChange={e => setRegion(country(e.target.value))}>
          <option value="HU">Hungary</option><option value="US">United States</option>
        </select>
        <select aria-label="Genre" value={genre} onChange={e => setGenre(e.target.value)}>
          <option value="">All genres</option>{genres.map(g => <option key={g}>{g}</option>)}
        </select>
      </div>
    </div>
    <ErrorNote message={error} onRetry={() => setRetry(n => n + 1)} />
    {!data && !error && <p className="muted">Loading…</p>}
    {data && <>
      <ReleaseNotice data={data} />
      {data.syncReleases.refreshedAt && <p className="muted">Updated {new Date(data.syncReleases.refreshedAt).toLocaleString('en-GB')}</p>}
      {!shown.length && data.syncReleases.refreshedAt && <p className="muted">{films.length ? 'No films match these filters.' : 'No cinema openings scheduled.'}</p>}
      {weeks.map(([label, list]) => list.length > 0 && <section key={label}>
        <h2>{label}</h2>
        {[...new Set(list.map(f => f.day))].map(day => <div key={day}>
          <h3>{dateLabel(day)}{day < today ? ' · Already opened' : day === today ? ' · Today' : ''}</h3>
          <div className="card"><OpeningRows films={list.filter(f => f.day === day)} /></div>
        </div>)}
      </section>)}
    </>}
    <section id="credits" aria-label="Credits">
      <h2>Credits</h2>
      {hungarian ? <p>Dates from the weekly schedule of the <a href="https://filmforgalmazok.hu/" target="_blank" rel="noreferrer">Hungarian film distributors' association</a>. They can change.</p> : <>
      <a href="https://www.themoviedb.org/" target="_blank" rel="noreferrer"><img src="/tmdb.svg" alt="TMDB" width="116" /></a>
      <p>This product uses the TMDB API but is not endorsed or certified by TMDB.</p>
      </>}
    </section>
  </>;
}
