import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { createRule, listRules } from '../automations/api.ts';
import { createEntry } from '../media/api.ts';
import { useAvailable } from '../available.ts';
import type { PageProps } from '../shell/Shell.tsx';
import { Back, ErrorNote, Facts, PageHead, Sheet } from '../ui/parts.tsx';
import { useApi } from '../useApi.ts';
import { field, loadItem, loadItems, loadSources, type SyncItem } from './api.ts';
import { discoveryRule, matchesRelease, movieRule, releaseFilters, words } from './alerts.ts';

type Props = Pick<PageProps, 'token' | 'navigate' | 'onSessionExpired'>;
export const genres = 'Action Adventure Animation Biography Comedy Crime Documentary Drama Family Fantasy Film-Noir History Horror Music Musical Mystery News Reality-TV Romance Sci-Fi Sport Thriller War Western'.split(' ');
export const credit = <p className="muted">Information courtesy of IMDb (<a href="https://www.imdb.com" target="_blank" rel="noreferrer">https://www.imdb.com</a>). Used with permission.</p>;

export function DiscoveryAlert({ token, navigate, onSessionExpired }: Props) {
  const [selected, setSelected] = useState(['Sci-Fi']);
  const [year, setYear] = useState('');
  const { busy, run, error, succeeded } = useApi(onSessionExpired);
  async function save(e: FormEvent) {
    e.preventDefault();
    const result = await run(() => createRule(token, discoveryRule(selected, year)));
    if (succeeded(result) && result?.rule) navigate('/automations?rule=' + result.rule.id);
  }
  return <form className="form" onSubmit={e => void save(e)}>
    <ErrorNote message={error} />
    <fieldset><legend>Match any selected genre</legend>
      <div className="opts">{genres.map(g => <button key={g} type="button" aria-pressed={selected.includes(g)}
        className={'btn' + (selected.includes(g) ? ' primary' : '')}
        onClick={() => setSelected(selected.includes(g) ? selected.filter(x => x !== g) : [...selected, g])}>{g}</button>)}</div>
    </fieldset>
    <label>Minimum release year (optional)<input type="number" min="1800" max="2200" value={year} onChange={e => setYear(e.target.value)} /></label>
    <p>{selected.length ? 'Notify once per movie matching ' + selected.join(' or ') + (year ? ' from ' + year + '. Unknown years wait for a year.' : ', any year.') : 'Choose at least one genre.'}</p>
    <p className="muted">Future scans only. Older films can appear when first seen by the Hub. Edit or pause this recurring rule in Automations.</p>
    <button className="btn primary" disabled={busy || !selected.length}>Save discovery alert</button>
  </form>;
}

export function Discovery({ token, navigate, onSessionExpired, id, search }: PageProps & { id: string }) {
  const [movie, setMovie] = useState<SyncItem | null>();
  const available = useAvailable();
  const api = useApi(onSessionExpired);
  const planning = useApi(onSessionExpired);
  const back = new URLSearchParams(search);
  back.delete('discovery');
  const valid = /^tt[0-9]+$/.test(id);
  const url = 'https://www.imdb.com/title/' + id + '/';
  const reload = useCallback(() => api.run(async () => setMovie(valid ? await loadItem(token, id) : null)), [api.run, valid, token, id]);
  useEffect(() => void reload(), [reload]);
  const original = movie && field(movie, 'originalTitle');
  const year = movie && field(movie, 'year');
  async function plan() {
    if (!movie) return;
    const result = await planning.run(() => createEntry(token, {
      kind: 'MOVIE', status: 'WANT_TO', englishTitle: movie.title, originalTitle: original,
      year: year ? Number(year) : null, links: [{ site: 'imdb', url }],
    }));
    if (planning.succeeded(result) && result?.entry) navigate('/media?entry=' + result.entry.id);
  }
  return <>
    {search.has('movies') ? <Back to={'/sources?' + back} label="Movie discoveries" navigate={navigate} /> : <Back to="/sources" label="Sources" navigate={navigate} />}
    <PageHead title={movie?.title ?? 'IMDb Discovery'} sub={year ?? 'First seen by the Hub'} />
    <ErrorNote message={api.error} onRetry={() => void reload()} />
    {movie === null && <p>This discovery is unavailable.</p>}
    {movie && <Facts facts={[
      ['Original title', original], ['Genres', field(movie, 'genres')], ['Release year', year ?? 'Unknown'],
      ['First seen', new Date(movie.firstSeenAt).toLocaleString('en-GB')],
    ]} />}
    <div className="opts">
      {valid && <a className="btn" target="_blank" rel="noreferrer" href={url}>View on IMDb</a>}
      {movie && (available.mutations.has('createMediaEntry')
        ? <button className="btn" disabled={planning.busy} onClick={() => void plan()}>Add to planning</button>
        : <a href="/media">Media is unavailable for planning</a>)}
    </div>
    <ErrorNote message={planning.error} />
    {movie && (available.mutations.has('createAutomationRule')
      ? <ReleaseAlert {...{ token, navigate, onSessionExpired, movie, id }} />
      : <p>Release alerts need <a href="/automations">Automations</a>.</p>)}
    {credit}
  </>;
}

async function savedAlert(token: string, id: string) {
  let after: string | null = null;
  do {
    const page = await listRules(token, after);
    const rule = page.nodes.find(r => (r.document as { ruleKey?: string })?.ruleKey === 'release_' + id);
    if (rule) return rule.id;
    after = page.pageInfo.hasNextPage ? page.pageInfo.endCursor : null;
  } while (after);
  return null;
}

function ReleaseAlert({ token, navigate, onSessionExpired, movie, id }: Props & {
  movie: SyncItem; id: string;
}) {
  const [open, setOpen] = useState(false);
  const setup = useApi(onSessionExpired);
  const { busy, run, error, succeeded } = useApi(onSessionExpired);
  const [enabled, setEnabled] = useState(false);
  const [existing, setExisting] = useState<string | null>();
  const [recent, setRecent] = useState<SyncItem[]>([]);
  const [source, setSource] = useState<string | null>(null);
  const [names, setNames] = useState([...new Set([movie.title, field(movie, 'originalTitle')].filter(Boolean))].join('\n'));
  const [year, setYear] = useState(field(movie, 'year') ?? '');
  const [hun, setHun] = useState(true);
  const [ultra, setUltra] = useState(true);
  const load = useCallback(() => setup.run(async () => {
    const rule = await savedAlert(token, id);
    setExisting(rule);
    if (rule) return;
    const ncore = (await loadSources(token)).find(s => s.kind === 'NCORE');
    setSource(ncore ? '/sources?source=' + ncore.id : '/sources');
    if (ncore?.enabled) setRecent(await loadItems(token, 'ncore'));
    else setRecent([]);
    setEnabled(!!ncore?.enabled);
  }), [setup.run, token, id]);
  useEffect(() => void load(), [load]);
  const aliases = names.split('\n').map(words).filter(Boolean);
  const short = aliases.some(n => n.replaceAll(' ', '').length <= 4);
  const filters = releaseFilters(aliases, year, hun, ultra);
  const found = recent.filter(item => matchesRelease(item, filters));
  const view = (rule: string) => navigate('/automations?rule=' + rule);
  async function save(e: FormEvent) {
    e.preventDefault();
    const result = await run(async () => {
      const rule = await savedAlert(token, id);
      if (rule) { view(rule); return; }
      return createRule(token, movieRule(movie.title + ' · ' + id, filters, id));
    });
    if (succeeded(result) && result?.rule) view(result.rule.id);
  }
  if (existing) return <button className="btn" onClick={() => view(existing)}>View nCore alert</button>;
  if (setup.error) return <ErrorNote message={setup.error} onRetry={() => void load()} />;
  if (!enabled) return source && !setup.busy ? <p><a href={source}>Enable nCore in Sources</a> to check releases.</p> : null;
  return <>
    <button className="btn primary" onClick={() => setOpen(true)}>Alert me on nCore</button>
    {open && <Sheet title="Alert me on nCore" onClose={() => setOpen(false)}>
      <form className="form" onSubmit={e => void save(e)}>
        <ErrorNote message={error} />
        <label>Titles, one per line. Add Hungarian aliases if known.
          <textarea rows={3} value={names} onChange={e => setNames(e.target.value)} required maxLength={1500} /></label>
        <label>Release year {short ? '(required for short titles)' : '(optional)'}
          <input type="number" min="1800" max="2200" required={short} value={year} onChange={e => setYear(e.target.value)} /></label>
        <label><input type="checkbox" checked={hun} onChange={e => setHun(e.target.checked)} /> Hungarian HD films only</label>
        <label><input type="checkbox" checked={ultra} onChange={e => setUltra(e.target.checked)} /> 4K only</label>
        <p>{aliases.join(' or ')} · {year || 'any year'} · {hun ? 'Film (HUN HD)' : 'all film categories'} · {ultra ? '2160p, 4K or UHD, excluding lower resolutions' : 'any resolution'}</p>
        <p className="muted">Approximate title match, ignoring punctuation. The first new match turns this rule off. Planning stays separate.</p>
        <p>{found.length} matches in the latest {recent.length} retained uploads{recent.length ? ', back to ' + new Date(recent[recent.length - 1].firstSeenAt).toLocaleDateString('en-GB') : ''}.</p>
        {found.map(item => <a key={item.id} href={'/sources?item=' + item.id}>{item.title}</a>)}
        <button className="btn primary" disabled={busy || !aliases.length || (short && !year)}>Create alert</button>
      </form>
    </Sheet>}
  </>;
}
