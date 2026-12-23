import { useEffect, useState, type FormEvent } from 'react';
import { createRule } from '../automations/api.ts';
import type { PageProps } from '../shell/Shell.tsx';
import { ErrorNote } from '../ui/parts.tsx';
import { useApi } from '../useApi.ts';
import { cinemaRule, type CinemaAlertFor } from './alerts.ts';
import { field, type SyncItem } from './api.ts';
import { genres } from './Discovery.tsx';
import { calendar, type Opening } from './releases.ts';

type What = CinemaAlertFor['what'];
const choices: [What, string][] = [['NEW', 'New films'], ['OPENS', 'Opening within 7 days'], ['FILM', 'One film']];

/** What an item of the Hungarian cinema calendar tells, in words; null for any other item. */
export function cinemaChange(item: SyncItem): string | null {
  if (item.source !== 'hucinema') return null;
  const day = field(item, 'day');
  switch (field(item, 'change')) {
    case 'NEW': return 'New, opens ' + day;
    case 'MOVED': return 'Moved from ' + field(item, 'previousDay') + ' to ' + day;
    case 'OPENS': return 'Opens ' + day;
    default: return null;
  }
}

/** The three alerts on the Hungarian cinema calendar, each saved as a rule in Automations. */
export function CinemaAlert({ token, navigate, onSessionExpired, enabled }: Pick<PageProps, 'token' | 'navigate' | 'onSessionExpired'> & { enabled: boolean }) {
  const [what, setWhat] = useState<What>('NEW');
  const [selected, setSelected] = useState<string[]>([]);
  const [films, setFilms] = useState<Opening[]>();
  const [film, setFilm] = useState('');
  const { busy, run, error, succeeded } = useApi(onSessionExpired);
  const loading = useApi(onSessionExpired);
  const { run: load } = loading;
  useEffect(() => {
    if (what !== 'FILM' || films) return;
    void load(async () => setFilms((await calendar(token, 'HU')).syncReleases.nodes.filter(f => f.imdbId)));
  }, [what, films, load, token]);
  const chosen = films?.find(f => f.imdbId === film);
  const alert: CinemaAlertFor | null = what !== 'FILM' ? { what, genres: selected }
    : chosen?.imdbId ? { what, imdbId: chosen.imdbId, title: chosen.title } : null;
  async function save(e: FormEvent) {
    e.preventDefault();
    if (!alert) return;
    const result = await run(() => createRule(token, cinemaRule(alert)));
    if (succeeded(result) && result?.rule) navigate('/automations?rule=' + result.rule.id);
  }
  const of = selected.length ? ' matching ' + selected.join(' or ') : '';
  return <form className="form" onSubmit={e => void save(e)}>
    <ErrorNote message={error ?? loading.error} />
    <fieldset><legend>Tell me about</legend>
      <div className="opts">{choices.map(([value, label]) => <button key={value} type="button" aria-pressed={what === value}
        className={'btn' + (what === value ? ' primary' : '')} onClick={() => setWhat(value)}>{label}</button>)}</div>
    </fieldset>
    {what === 'FILM' ? <label>Film
      <select value={film} onChange={e => setFilm(e.target.value)} required>
        <option value="">{films ? 'Choose a film' : 'Loading…'}</option>
        {films?.map(f => <option key={f.imdbId + f.title} value={f.imdbId ?? ''}>{f.title} · {f.day}</option>)}
      </select></label>
      : <fieldset><legend>Match any selected genre (none: every film)</legend>
        <div className="opts">{genres.map(g => <button key={g} type="button" aria-pressed={selected.includes(g)}
          className={'btn' + (selected.includes(g) ? ' primary' : '')}
          onClick={() => setSelected(selected.includes(g) ? selected.filter(x => x !== g) : [...selected, g])}>{g}</button>)}</div>
      </fieldset>}
    <p>{what === 'NEW' ? 'Notify once for each new film' + of + ' in the schedule.'
      : what === 'OPENS' ? 'Notify a week before each film' + of + ' opens.'
      : 'Notify when its date moves, and a week before it opens.'}</p>
    {!enabled && <p>Switch on hucinema in Sources to start.</p>}
    <button className="btn primary" disabled={busy || !alert}>Save cinema alert</button>
  </form>;
}
