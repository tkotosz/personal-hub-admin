import { field, type SyncItem } from '../sync/api.ts';
import type { Opening } from '../sync/releases.ts';

export const zone = 'Europe/Budapest';
const calendar = new Intl.DateTimeFormat('sv-SE', { timeZone: zone });
const hour = new Intl.DateTimeFormat('en-GB', { timeZone: zone, hour: '2-digit', hourCycle: 'h23' });
export function shift(day: string, count: number) {
  const date = new Date(day + 'T00:00:00Z');
  date.setUTCDate(date.getUTCDate() + count);
  return date.toISOString().slice(0, 10);
}

// At 08:00 UTC the local clock is past both possible DST switches in Budapest.
export function cutoff(day: string) {
  const utc = Date.parse(day + 'T08:00:00Z');
  return utc + (8 - Number(hour.format(utc))) * 3600000;
}
export function editionDay(now: Date) {
  const day = calendar.format(now);
  return now.getTime() < cutoff(day) ? shift(day, -1) : day;
}
export function editionDate(day: string) {
  return new Date(cutoff(day)).toLocaleDateString('en-GB', { timeZone: zone, weekday: 'long', month: 'long', day: 'numeric' });
}

export type Story = {
  id: string;
  section: 'News' | 'YouTube' | 'Cinema';
  source: string;
  title: string;
  summary: string;
  tag: string;
  url: string;
  time: string | null;
  group: string;
};
export type Item = SyncItem & { sourceItemId: string };

function link(raw: string | null) {
  if (!raw) return;
  try {
    const url = new URL(raw);
    if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) return;
    return url.href;
  } catch {
    return;
  }
}

export function stories(items: Item[], day: string, kind: 'feed' | 'video' | 'movie'): Story[] {
  const start = cutoff(shift(day, -1));
  const end = cutoff(day);
  const result: Story[] = [];
  for (const item of items) {
    const seen = Date.parse(item.firstSeenAt);
    if (!(seen >= start && seen < end) || !item.title.trim()) continue;
    const base = {
      id: item.id,
      title: item.title,
      time: item.publishedAt && Number.isFinite(Date.parse(item.publishedAt)) ? item.publishedAt : item.firstSeenAt,
    };
    if (kind === 'video') {
      if (field(item, 'baseline') === 'yes' || !item.sourceItemId) continue;
      const source = field(item, 'channel') || 'YouTube';
      result.push({
        ...base,
        section: 'YouTube',
        source,
        group: field(item, 'channelId') || source,
        tag: 'Subscriptions',
        summary: '',
        url: 'https://www.youtube.com/watch?v=' + encodeURIComponent(item.sourceItemId),
      });
    } else if (kind === 'movie') {
      const imdb = field(item, 'imdbId');
      const first = Date.parse(field(item, 'firstSeen') ?? item.firstSeenAt);
      if (!imdb || !/^tt\d+$/.test(imdb) || !(first >= start && first < end)) continue;
      result.push({
        ...base,
        section: 'Cinema',
        source: 'IMDb',
        group: 'discoveries',
        tag: 'New discovery',
        summary: [field(item, 'year'), field(item, 'genres')].filter(Boolean).join(' · '),
        url: 'https://www.imdb.com/title/' + imdb + '/',
      });
    } else {
      const url = link(item.url);
      if (!url) continue;
      result.push({
        ...base,
        section: 'News',
        source: item.source,
        group: item.source,
        url,
        tag: field(item, 'category')?.split(', ')[0] || '',
        summary: field(item, 'summary') || '',
      });
    }
  }
  return result;
}

export function opening(film: Opening): Story {
  return {
    id: 'cinema-' + film.tmdbId,
    title: film.title,
    time: null,
    source: 'Hungary',
    group: 'openings',
    section: 'Cinema',
    tag: 'In cinemas today',
    summary: film.genres.join(' · '),
    url:
      film.imdbId && /^tt\d+$/.test(film.imdbId)
        ? 'https://www.imdb.com/title/' + film.imdbId + '/'
        : 'https://www.themoviedb.org/movie/' + encodeURIComponent(film.tmdbId),
  };
}

// Take one per publisher/channel before returning to any of them.
function rotate(items: Story[]) {
  const groups = new Map<string, Story[]>();
  for (const item of items) {
    if (!groups.has(item.group)) groups.set(item.group, []);
    groups.get(item.group)!.push(item);
  }
  const result: Story[] = [];
  for (let i = 0; result.length < items.length; i++) {
    for (const group of groups.values()) if (group[i]) result.push(group[i]);
  }
  return result;
}

export function mix(input: Story[], limit = 18) {
  const links = new Set<string>();
  const headlines = new Set<string>();
  const stories = input.filter((item) => {
    const url = new URL(item.url);
    url.hash = '';
    for (const key of [...url.searchParams.keys()]) if (/^(utm_|fbclid$|gclid$)/i.test(key)) url.searchParams.delete(key);
    const title = item.section + ':' + item.title.toLowerCase().replace(/\s+/g, ' ').trim();
    if (links.has(url.href) || (item.section === 'News' && headlines.has(title))) return false;
    links.add(url.href);
    headlines.add(title);
    return true;
  });
  const news = rotate(stories.filter((s) => s.section === 'News'));
  const video = rotate(stories.filter((s) => s.section === 'YouTube'));
  const film = rotate(stories.filter((s) => s.section === 'Cinema')).slice(0, 3);
  const edition: Story[] = [];
  while (news.length || video.length || film.length) {
    for (const pool of [news, video, news, film, news, video]) {
      if (pool.length) edition.push(pool.shift()!);
      if (edition.length === limit) return edition;
    }
  }
  return edition;
}
