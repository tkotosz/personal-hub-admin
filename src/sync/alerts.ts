import type { RuleInput } from '../automations/api.ts';
import { field, type SyncItem } from './api.ts';

const source = '{{ trigger.data.source }}';
const title = '{{ trigger.data.title }}';
const category = '{{ trigger.data.fields.category.0 }}';
const trigger = { event: 'sync.item.received' };

export function discoveryRule(genres: string[], year: string): RuleInput {
  const label = genres.join(' or ');
  const check = [
    { value: source, equals: 'imdbdiscovery' },
    { value: '{{ trigger.data.fields.genres }}', ...(genres.length === 1 ? { contains: genres[0] } : { hasAny: genres }) },
    ...(year ? [{ value: '{{ trigger.data.fields.year.0 }}', greaterThan: Number(year) - 1 }] : []),
  ];
  return {
    name: ('IMDb · ' + label + (year ? ' from ' + year : '')).slice(0, 100),
    notifyOnFailure: true,
    document: { trigger, steps: [{ check }, { notify: {
      oncePer: '{{ trigger.data.fields.imdbId.0 }}',
      title: 'New ' + (genres.length === 1 ? label + ' ' : '') + 'movie · {{ trigger.data.fields.displayTitle.0 }}',
      text: '{{ trigger.data.fields.genreText.0 }}',
      link: '/sources?discovery={{ trigger.data.fields.imdbId.0 }}',
    } }] },
  };
}

/** What an alert on the Hungarian cinema calendar is for: new films, films opening within a week, or one film. */
export type CinemaAlertFor = { what: 'NEW' | 'OPENS'; genres: string[] } | { what: 'FILM'; imdbId: string; title: string };

/** Every notification has a key of its own change, so a week with many films is no loop to Automations. */
export function cinemaRule(alert: CinemaAlertFor): RuleInput {
  const change = '{{ trigger.data.fields.change }}';
  const day = '{{ trigger.data.fields.day.0 }}';
  const check = [
    { value: source, equals: 'hucinema' },
    ...(alert.what === 'FILM'
      ? [{ value: '{{ trigger.data.fields.imdbId }}', contains: alert.imdbId }, { value: change, hasAny: ['MOVED', 'OPENS'] }]
      : [{ value: change, contains: alert.what },
        ...(alert.genres.length ? [{ value: '{{ trigger.data.fields.genres }}', hasAny: alert.genres }] : [])]),
  ];
  const label = alert.what === 'FILM' ? alert.title
    : (alert.what === 'NEW' ? 'new' : 'opening soon') + (alert.genres.length ? ' ' + alert.genres.join(' or ') : ' films');
  return {
    name: ('Cinema · ' + label).slice(0, 100),
    notifyOnFailure: true,
    document: { trigger, steps: [{ check }, { notify: {
      oncePer: alert.what === 'NEW' ? '{{ trigger.data.fields.key.0 }}' : '{{ trigger.data.sourceItemId }}',
      title: (alert.what === 'NEW' ? 'New in cinemas' : alert.what === 'OPENS' ? 'Opens soon' : 'Cinema date') + ' · ' + title,
      text: day + ' · {{ trigger.data.fields.genreText.0 }}',
      link: '/sources?item={{ trigger.data.id }}',
    } }] },
  };
}

type Filter = { value: string; equals?: string; matches?: string; hasPhrase?: string[]; lacksPhrase?: string[] };
export function movieRule(name: string, filters: Filter[], imdbId?: string): RuleInput {
  return {
    name: ('nCore · ' + name).slice(0, 100), notifyOnFailure: true,
    document: { trigger, ...(imdbId && { ruleKey: 'release_' + imdbId }), steps: [
      { check: [{ value: source, equals: 'ncore' }, ...filters] },
      { notify: { once: true, title: 'Movie available on nCore', text: title, link: '/sources?item={{ trigger.data.id }}' } },
    ] },
  };
}

export function orderedWords(words: string[]): Filter[] {
  return [{ value: category, matches: 'Film*' }, { value: title, matches: '*' + words.join('*') + '*' }];
}

export const words = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

export function releaseFilters(names: string[], year: string, hungarian: boolean, ultra: boolean): Filter[] {
  const filters: Filter[] = [
    hungarian ? { value: category, equals: 'Film (HUN HD)' } : { value: category, matches: 'Film*' },
    { value: title, hasPhrase: names },
  ];
  if (year) filters.push({ value: title, hasPhrase: [year] });
  if (ultra) filters.push(
    { value: title, hasPhrase: ['2160p', '4K', 'UHD'] },
    { value: title, lacksPhrase: ['1080p', '1080i', '720p', '576p', '480p', '360p', '1920x1080', '1280x720'] },
  );
  return filters;
}

// Preview the same conditions sent to Automations, including whole-word boundaries.
export function matchesRelease(item: SyncItem, filters: Filter[]) {
  const text = ' ' + words(item.title) + ' ';
  const has = (phrase: string) => text.includes(' ' + words(phrase) + ' ');
  const kind = field(item, 'category') ?? '';
  return item.source === 'ncore' && filters.every(f => {
    if (f.equals) return kind === f.equals;
    if (f.matches) return kind.toLowerCase().startsWith('film');
    if (f.hasPhrase) return f.hasPhrase.some(has);
    return !f.lacksPhrase?.some(has);
  });
}
