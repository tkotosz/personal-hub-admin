// The mock API for `npm run mock` (vite --mode mock) and the browser tests: the app runs as it
// does on the platform, unchanged, against stand-ins served by the dev server itself.
//
// - /config.json names this server as the identity provider; /mock-oidc/… answers the
//   OpenID Connect flow the app uses (discovery, authorize, token, logout) and logs in at once,
//   as the owner, without a screen.
// - /graphql runs every operation against the committed snapshot of the composed admin API
//   (schema/admin.graphql, written by personal-hub's bin/compose-schema; refresh it with
//   `make schema`), with made-up answers. An operation the real API would refuse (a field that
//   does not exist, a wrong variable type) is refused here too, so the pages and widgets are
//   checked against the real types. What `savePreferences` saves is kept in memory,
//   per `mock-session` cookie (the browser tests give each test its own).
//   So is the made-up mailbox of the sorting page (mock/mail.ts). The weekly lunch menus are in
//   mock/lunch.ts. What the tower at /base asks (operations named `Base…`) is answered by mock/base.ts.
// - Two cookies for the browser tests: `mock-fail=<operation>,…` answers those operations with an
//   error (a failing service); `mock-missing=<field>,…` leaves those root fields out of the
//   composition (a service that is not running).
// - /thumbnails/<id>.webp answers a photo's small picture, with the login only.
// - /files/… and /ids/… answer the file route's uploads and downloads with a made-up file; an activity's
//   (mock/wornways.ts) with a made-up track, and a picture that was uploaded with itself.
import { readFileSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { addMocksToSchema } from '@graphql-tools/mock';
import { makeExecutableSchema } from '@graphql-tools/schema';
import { graphql, isObjectType, type GraphQLResolveInfo, type GraphQLSchema } from 'graphql';
import type { Plugin } from 'vite';

import { animeMutations, animeQueries } from './anime.ts';
import { baseSchema, isBaseOperation } from './base.ts';
import { makeClips, sendClip } from './clips.ts';
import { connectionsStatus } from './connections.ts';
import { foodMock } from './food.ts';
import { lunchQueries, ordered } from './lunch.ts';
import { mailMutations, mailQueries } from './mail.ts';
import { morningMutations, morningQueries } from './morning.ts';
import { weatherMutations, weatherQueries } from './weather.ts';
import { journalActivity, journalEvents, pastServiceProblems, serviceStates } from './journal.ts';
import { activityOverview } from './activities.ts';
import { activityTowns, exploreMutations, exploreQueries, exploreTypes } from './explore.ts';
import { lakeForSite, lakeMutations, lakeQueries, photosOfLap } from './lakes.ts';
import { kitMutations, kitPicture, kitQueries } from './kits.ts';
import { orderMutations, orderQueries } from './orders.ts';
import { planForGuests, planMutations, planQueries, planTypes } from './plans.ts';
import { spotMutations, spotQueries } from './spots.ts';
import { thumbnailAt, thumbnailPathOf } from './thumbnails.ts';
import { endedAt, isOffSite, SITE_HOST, siteMapMutations, siteMapQueries, siteMutations } from './site.ts';
import { findForSite, photosOfOuting, trailMutations, trailQueries } from './trails.ts';
import { filesOfPhoto, guestAnswer, makeLarge, photosOfTripDay, tripMutations, tripPicture, tripQueries } from './trips.ts';
import { editorActivities, trackFile } from './wornways.ts';
import editor from '@tkotosz/wornways-embed/package.json' with { type: 'json' };
import { activitySummits, exploreSummit, exploreSummits, ignoreSummitPhotos, peaks, summitsStatus } from './summits.ts';
import { releaseWindow } from '../src/sync/releases.ts';

const OWNER = 'owner@example.com';
const food = foodMock(ordered);
const NOW = () => new Date().toISOString();
const tmdb = () => ({
  id: 'tmdb', kind: 'TMDB', name: 'tmdb', enabled: true, connection: 'tmdb', givesExports: false,
  fetchEverySeconds: 86400, keep: 1, itemLink: 'LINK', topic: 'NONE', feedUrl: null, announcing: false, fetchAsked: false,
  createdAt: NOW(), itemCount: 0, newestItemAt: null,
  status: { lastFetchAt: NOW(), lastSuccessAt: NOW(), failingSince: null, lastProblem: null },
});

const channels = [{ id: 'a', name: 'Field Studio' }, { id: 'b', name: 'Trail Journal' }];
const youtube = () => ({
  ...tmdb(), id: '01a28000-0000-7000-8000-000000000008', name: 'youtube', kind: 'YOUTUBE', connection: 'youtube',
  announcing: true, fetchEverySeconds: 7200, itemCount: 24,
  youtubeStatus: { identity: 'demo', name: 'Example viewer', count: 2, refreshedAt: NOW(), incomplete: 0, interval: 7200, channels },
});

const articleFeeds = ['City Journal', 'Science Weekly', 'The Workshop'];
const articleFeed = (name: string) => ({ ...tmdb(), id: name, name, kind: 'FEED', topic: 'HUNGARY', feedUrl: 'https://example.com/feed', connection: null });

function uploads(_: unknown, { first, after, channel, since }: { since?: string; first: number; after?: string; channel?: string }) {
  const offset = Number(after ?? 0);
  const rows = Array.from({ length: 24 }, (_, i) => ({
    id: (since ?? '') + 'video-' + i, source: 'youtube',
    firstSeenAt: since ? new Date(Date.parse(since)+ (21-i)*3600000).toISOString() : NOW(), sourceItemId: 'example' + String(i).padStart(4, '0'),
    title: ['Along the river', 'A quick sketch'][i] ?? 'Field notes ' + (i + 1),
    publishedAt: new Date(since ? Date.parse(since)+(21-i)*3600000 : Date.now() - (i + 1) * 600000).toISOString(),
    fields: [{ name: 'channel', values: [channels[i % 2].name] }, {name:'channelId', values:[channels[i%2].id]}],
  })).filter((_, i) => (!since || i < 4) && (!channel || channels[i % 2].id === channel));
  return { nodes: rows.slice(offset, offset + first), totalCount: rows.length,
    pageInfo: { hasNextPage: offset + first < rows.length, endCursor: String(offset + first) } };
}

const goodreads = () => ({
  ...tmdb(), id: 'goodreads', name: 'goodreads', kind: 'GOODREADS', connection: 'goodreads',
  givesExports: true, enabled: false, announcing: true, keep: 30,
});

const hucinema = () => ({ ...tmdb(), id: 'hucinema', name: 'hucinema', kind: 'HUCINEMA', connection: null, announcing: true, keep: 200, itemCount: 2 });

const cinemaChanges = () => [['NEW', 'Wind Rose', '2027-03-04'], ['MOVED', 'Blue Sky', '2027-02-11', '2027-01-28']].map(([change, title, day, previousDay], i) => ({
  id: 'cinema' + i, source: 'hucinema', title, url: 'https://www.imdb.com/title/tt90' + (2 + i) + '/', publishedAt: null, firstSeenAt: NOW(),
  fields: Object.entries({ change, day, previousDay, key: 'tt90' + (2 + i), originalTitle: title, genreText: 'Drama', genres: 'Drama', distributor: 'Example Film' })
    .flatMap(([name, value]) => value ? [{ name, values: [value] }] : []),
}));

function openings(_: unknown, { region, first, after, from, through }: {
  region: string; first: number; after?: string; from?: string; through?: string;
}) {
  const { today, start } = releaseWindow(new Date());
  const rows = ['River Song', 'The Day Train', 'Wind Rose', 'Blue Sky', 'Last Call', 'Late Light', 'Field Notes']
    .map((title, i) => ({
      title: region === 'HU' ? title : title + ' US', originalTitle: title, tmdbId: region === 'HU' ? null : String(20 + i),
      day: new Date(Date.parse(today) + (i === 6 ? 16 : i) * 86400000).toISOString().slice(0, 10),
      genres: [i % 2 ? 'Comedy' : 'Drama'], limited: i === 1, imdbId: i === 1 ? null : 'tt' + (900 + i),
    }));
  if (today !== start) rows.unshift({ ...rows[0], title: 'Early Birds', originalTitle: 'Early Birds', tmdbId: region === 'HU' ? null : '19', imdbId: 'tt899', day: start });
  const films = rows.filter(f => (!from || f.day >= from) && (!through || f.day <= through));
  const offset = Number(after ?? 0);
  const end = offset + Math.min(first, 5);
  return { nodes: films.slice(offset, end), totalCount: films.length, missingIds: films.filter(f => !f.imdbId).length,
    pageInfo: { hasNextPage: end < films.length, endCursor: String(end) }, source: region === 'HU' ? hucinema() : tmdb(),
    refreshedAt: new Date(Date.parse(today)).toISOString(), stale: false, failed: false };
}

const animeSource = () => ({ ...tmdb(), id: 'anime', name: 'anime', kind: 'ANIME', connection: null, announcing: true, keep: 200, itemCount: 1 });

const moviesSource = () => ({ ...tmdb(), id: 'movies', name: 'movies', kind: 'MOVIES', announcing: true, keep: 200, itemCount: 1 });

const waitedMovies = () => ([
  ['A folyó dala', 'River Song', 2027, ['A folyó dala', 'River Song'], '2027-01-28', null],
  ['Blue Sky', 'Blue Sky', null, [], null, null],
  ['Papírsárkányok', 'Paper Kites', 2026, ['Papírsárkányok'], '2026-11-05', 'Paper.Kites.2026.1080p.WEB-DL.H.264.HuN-GROUP'],
] as [string, string, number | null, string[], string | null, string | null][]).map(([title, originalTitle, year, own, opensOn, release], i) => ({
  imdbId: 'tt900000' + i, title, originalTitle, year, opensOn, release, releaseUrl: release && 'https://ncore.example/' + i,
  names: [...new Set([title, originalTitle])].map(name => ({ title: name, needsYear: !own.includes(name) })),
  url: `https://www.imdb.com/title/tt900000${i}/`,
  trailers: i > 1 ? [] : i === 1 ? [{ video: 'made-up-003', name: 'BLUE SKY | THE OFFICIAL INTERNATIONAL TRAILER WITH A VERY LONG NAME | IN CINEMAS THIS WINTER',
    language: 'en', publishedAt: '2026-10-01T14:00:00.000Z', url: 'https://www.youtube.com/watch?v=made-up-003' }] : [['made-up-002', 'Előzetes', 'hu', '2026-11-20'], ['made-up-001', 'Official Trailer', 'en', '2026-11-05']]
    .map(([video, name, language, day]) => ({ video, name, language, publishedAt: day + 'T14:00:00.000Z', url: 'https://www.youtube.com/watch?v=' + video })),
}));

const mangaSource = () => ({ ...tmdb(), id: 'manga', name: 'manga', kind: 'MANGA', connection: null, announcing: true, keep: 200, itemCount: 1 });

/** The sessions that chose which manga the one not found surely is. */
const chosenManga = new Set<string>();
const mangaSeries = (id: string, title: string, type: string, year: number) => ({ id, title, type, year, url: 'https://www.mangaupdates.com/series/' + id });
const manga = (session: string) => {
  const own = { chaptersRead: 40, candidates: [], searchedAt: NOW(), latestRelease: null };
  const starSea = mangaSeries('105', 'Hoshi to Umi', 'Manga', 2021);
  return [
    { ...own, malId: '1', title: 'Iron Garden', originalTitle: 'Tetsu no Niwa', url: 'https://myanimelist.net/manga/1',
      series: mangaSeries('101', 'Iron Garden', 'Manhwa', 2022), latestRelease: { chapter: '51', groups: ['Example Scans'], addedAt: '2026-12-22T10:00:00.000Z' } },
    { ...own, malId: '3', title: 'Star Sea', originalTitle: 'Hoshi Umi', url: 'https://myanimelist.net/manga/3',
      ...(chosenManga.has(session) ? { series: starSea } : { series: null, candidates: [starSea, mangaSeries('106', 'Hoshi', 'Manhua', 2019)] }) },
  ];
};

/** The sessions that chose a name for the anime not found. */
const namedAnime = new Set<string>();

function upcomingAnime(_: unknown, { from, through, list, first, after }: {
  from: string; through: string; list?: string; first: number; after?: string;
}) {
  const { today } = releaseWindow(new Date());
  const day = (n: number) => new Date(Date.parse(today) + n * 86400000).toISOString().slice(0, 10);
  const anime = ([['Harbor Stars', 'Hoshi no Minato', 'tv', 1, 'PLANNED'], ['Kumo no Fune', 'Kumo no Fune', 'ona', 1, null],
    ['Glass Comet Season 2', 'Garasu no Suisei 2nd Season', 'tv', 3, 'WATCHING'], ['Snow Town', 'Yuki Machi', 'movie', 4, null],
    ['Tea and Lanterns', 'Ocha to Chouchin', 'tv', 5, null], ['Paper Garden', 'Kami no Niwa', 'tv', 6, null],
    ['Night Ferry', 'Yoru no Ferry', 'tv', 20, 'PLANNED']] as [string, string, string, number, string | null][]).map(([title, originalTitle, format, start, list], i) => ({
      malId: String(900 + i), title, originalTitle, format, startsOn: day(start), list, url: 'https://myanimelist.net/anime/' + (900 + i),
    }));
  // known to the month only
  anime.push({ malId: '950', title: 'Lost Lighthouse', originalTitle: 'Maigo no Toudai', format: 'tv', startsOn: day(30).slice(0, 7), list: 'PLANNED', url: 'https://myanimelist.net/anime/950' });
  const nodes = anime.filter(a => a.startsOn >= from.slice(0, a.startsOn.length) && a.startsOn <= through && (!list || a.list === list));
  const offset = Number(after ?? 0);
  const end = offset + Math.min(first, 100);
  return { nodes: nodes.slice(offset, end), totalCount: nodes.length, pageInfo: { hasNextPage: end < nodes.length, endCursor: String(end) },
    source: { ...tmdb(), id: 'myanimelist', name: 'myanimelist', kind: 'MYANIMELIST', connection: 'myanimelist' } };
}

function discoveries() {
  const year = new Date().getFullYear();
  return [
    ['Paper Kites', year, 'Sci-Fi', 'Drama'],
    ['South of Dawn', year + 1, 'Adventure'],
    ['The Glass Observatory', null, 'Mystery'],
    ['The Winter Ferry', year - 2, 'Comedy'],
    ['After the Tide', year, 'Drama'],
    ['A Quiet Orbit', year + 2, 'Sci-Fi'],
    ['Rooftop Season', year, 'Comedy'],
    ['Midnight Trains', year, 'Thriller'],
  ].map(([title, date, ...genres], i) => {
    const id = 'tt' + (123 + i);
    return {
      id, source: 'imdbdiscovery', title, firstSeenAt: new Date(Date.now() - i * 3600000).toISOString(),
      publishedAt: null, url: 'https://www.imdb.com/title/' + id + '/',
      fields: [{ name: 'imdbId', values: [id] }, { name: 'genres', values: genres },
        { name: 'originalTitle', values: [title] }, { name: 'year', values: date ? [String(date)] : [] }],
    };
  });
}

type PhotoFilter = { from?: string; to?: string; person?: string; text?: string; kind?: string };

/** 70 photos up to the filter's end (or now), an hour apart (closer when the filter is shorter); every seventh is a video, one has no thumbnail. */
function photos(_: unknown, { first, after, filter }: { first: number; after?: string; filter?: PhotoFilter }) {
  const ofTrip = photosOfTripDay(filter?.from) ?? photosOfOuting(filter?.from) ?? photosOfLap(filter?.from);
  if (ofTrip !== null) return paged(ofTrip, first, after);
  const end = Date.parse(filter?.to ?? NOW());
  const apart = Math.min(3600000, (end - Date.parse(filter?.from ?? '2020-01-01')) / 71);
  const rows = Array.from({ length: 70 }, (_, i) => ({
    id: `photo-${i}`, link: `https://photos.google.com/photo/example-${i}`, fileName: `IMG_${1000 + i}.jpg`,
    kind: i % 7 === 3 ? 'VIDEO' : 'PHOTO', takenAt: new Date(end - (i + 1) * apart).toISOString(),
    description: i === 0 ? 'The lake at dawn' : null, durationSeconds: i % 7 === 3 ? 75 : null,
    thumbnailPath: i === 5 ? null : thumbnailPathOf(`photo-${i}`),
  })).filter((p) => (!filter?.kind || p.kind === filter.kind) && (!filter?.from || p.takenAt >= filter.from)
    && (!filter?.text || `${p.description} ${p.fileName}`.toLowerCase().includes(filter.text.toLowerCase())));
  const offset = Number(after ?? 0);
  return { nodes: rows.slice(offset, offset + first), totalCount: rows.length,
    pageInfo: { hasNextPage: offset + first < rows.length, endCursor: String(offset + first) } };
}

/** A photo of a day of Explore, whose ids are `2026-05-01-3`; the fourth of a day is gone. Or the files of one of a trip. */
const photo = (_: unknown, { id }: { id: string }, { session }: Context, { operation }: GraphQLResolveInfo) => {
  if (operation.name?.value === 'PhotoFiles' || operation.name?.value === 'VideoFiles') return { id, ...filesOfPhoto(session, id) };
  const [, day, number] = /^(\d{4}-\d\d-\d\d)-(\d+)$/.exec(id) ?? [null, '2026-05-01', '0'];
  const i = Number(number);
  return i === 3 ? null : {
    id, link: `https://photos.google.com/photo/example-${id}`, fileName: `IMG_${2000 + i}.jpg`, kind: i === 2 ? 'VIDEO' : 'PHOTO', takenAt: `${day}T1${i % 10}:20:00.000Z`,
    description: null, durationSeconds: i === 2 ? 75 : null, thumbnailPath: thumbnailPathOf(id),
  };
};

const photoImports = () => [
  { id: 'running', directory: 'photos/imports/2026-12-20', requestedAt: NOW(), finishedAt: null, parts: 103, partsRead: 41, failedParts: [],
    newPhotos: 19204, photos: 19204, withoutThumbnail: 2, leftOver: null },
  { id: 'done', directory: 'photos/imports/2026-10-20', requestedAt: NOW(), finishedAt: NOW(), parts: 2, partsRead: 1,
    failedParts: [{ path: 'photos/imports/2026-10-20/part-2.zip', problem: 'It is no ZIP file.' }], newPhotos: 12, photos: 840, withoutThumbnail: 1, leftOver: ['Photos from 2026/clip.mp'] },
];

/** 400 days of made-up weigh-ins, two of three days, up to today; the oldest one has only the weight. */
const DAY = 86400000;
const weighIns = () => Array.from({ length: 400 }, (_, back) => back).filter((back) => back % 3 !== 1).map((back) => {
  const wave = Math.sin(back / 40) * 1.5 + Math.sin(back * 1.7) * 0.4;
  const at = new Date(Date.now() - back * DAY);
  const known = <T>(value: T) => (back === 399 ? null : value);
  return { id: `weigh-in-${back}`, measuredAt: at.toISOString(), day: at.toISOString().slice(0, 10),
    weightKilograms: Number((71 + back / 100 + wave).toFixed(1)), bmi: known(22.4), bodyFatPercent: known(Number((17 + wave).toFixed(1))),
    bodyWaterPercent: known(60.2), muscleMassKilograms: known(Number((33 + wave / 5).toFixed(1))), boneMassKilograms: known(3.4) };
});
function weightTrend(_: unknown, { by, from }: { by: string; from?: string }) {
  const starts = new Map<string, ReturnType<typeof weighIns>>();
  for (const w of weighIns().reverse()) {
    if (from && w.measuredAt < from) continue;
    const day = new Date(w.day);
    const start = by === 'MONTH' ? `${w.day.slice(0, 7)}-01` : by === 'WEEK' ? new Date(day.getTime() - ((day.getUTCDay() + 6) % 7) * DAY).toISOString().slice(0, 10) : w.day;
    starts.set(start, [...(starts.get(start) ?? []), w]);
  }
  const average = (values: (number | null)[]) => {
    const known = values.filter((v) => v !== null);
    return known.length === 0 ? null : known.reduce((sum, v) => sum + v, 0) / known.length;
  };
  return [...starts].map(([startsOn, all]) => {
    const weights = all.map((w) => w.weightKilograms);
    return { startsOn, count: all.length, averageKilograms: average(weights), lowestKilograms: Math.min(...weights), highestKilograms: Math.max(...weights),
      bodyFatPercent: average(all.map((w) => w.bodyFatPercent)), muscleMassKilograms: average(all.map((w) => w.muscleMassKilograms)) };
  });
}
/** 120 made-up nights and heart rates, up to today; one night without phases, one day without the watch at night. */
const pastDay = (back: number) => new Date(Date.now() - back * DAY).toISOString().slice(0, 10);
const nights = () => Array.from({ length: 120 }, (_, back) => {
  const wave = Math.round(Math.sin(back / 9) * 40 + Math.sin(back * 1.7) * 25);
  const known = <T>(value: T) => (back === 7 ? null : value);
  return { id: pastDay(back), day: pastDay(back), startedAt: NOW(), endedAt: NOW(), bedtime: '22:50', wakeTime: '06:35', asleepMinutes: 430 + wave, napMinutes: back === 3 ? 25 : 0,
    deepMinutes: known(80 + Math.round(wave / 4)), lightMinutes: known(250 + Math.round(wave / 2)), remMinutes: known(100 + Math.round(wave / 4)), awakeMinutes: known(15), score: known(78 + Math.round(wave / 6)), averageHeartRate: known(52) };
});
const heartDays = () => Array.from({ length: 120 }, (_, back) => {
  const wave = Math.round(Math.sin(back / 11) * 3 + Math.sin(back * 1.3));
  return { id: pastDay(back), day: pastDay(back), resting: 53 + wave, lowest: 45 + wave, highest: 138 + wave * 4,
    hrv: back === 7 ? null : { lastNight: 58 - wave * 2, weekly: 57 - wave, usualFrom: 48, usualTo: 66, status: 'BALANCED' } };
});
/** Records of days by the first day of their period, the oldest first. */
function byPeriod<T extends { day: string }>(records: T[], by: string, from?: string): [string, T[]][] {
  const starts = new Map<string, T[]>();
  for (const r of records.toReversed()) {
    if (from && r.day < from) continue;
    const day = new Date(r.day);
    const start = by === 'MONTH' ? `${r.day.slice(0, 7)}-01` : by === 'WEEK' ? new Date(day.getTime() - ((day.getUTCDay() + 6) % 7) * DAY).toISOString().slice(0, 10) : r.day;
    starts.set(start, [...(starts.get(start) ?? []), r]);
  }
  return [...starts];
}
const averageOf = (values: (number | null | undefined)[]) => {
  const known = values.filter((v) => v !== null && v !== undefined);
  return known.length === 0 ? null : known.reduce((sum, v) => sum + v, 0) / known.length;
};
const minutesOf = (values: (number | null)[]) => { const average = averageOf(values); return average === null ? null : Math.round(average); };
const sleepTrend = (_: unknown, { by, from }: { by: string; from?: string }) => byPeriod(nights(), by, from).map(([startsOn, all]) => ({
  startsOn, count: all.length, averageMinutes: minutesOf(all.map((n) => n.asleepMinutes)), shortestMinutes: Math.min(...all.map((n) => n.asleepMinutes)), longestMinutes: Math.max(...all.map((n) => n.asleepMinutes)),
  deepMinutes: minutesOf(all.map((n) => n.deepMinutes)), lightMinutes: minutesOf(all.map((n) => n.lightMinutes)), remMinutes: minutesOf(all.map((n) => n.remMinutes)), awakeMinutes: minutesOf(all.map((n) => n.awakeMinutes)),
  score: averageOf(all.map((n) => n.score)), averageHeartRate: averageOf(all.map((n) => n.averageHeartRate)) }));
const heartTrend = (_: unknown, { by, from }: { by: string; from?: string }) => byPeriod(heartDays().slice(1), by, from).map(([startsOn, all]) => ({
  startsOn, count: all.length, averageResting: averageOf(all.map((d) => d.resting)), lowestResting: Math.min(...all.map((d) => d.resting)), highestResting: Math.max(...all.map((d) => d.resting)),
  averageHrv: averageOf(all.map((d) => d.hrv?.lastNight)) }));
/** A page of made-up records; the cursor is where the next one starts. */
const paged = <T>(all: T[], first: number, after?: string) => {
  const offset = Number(after ?? 0);
  return { nodes: all.slice(offset, offset + first), totalCount: all.length, pageInfo: { hasNextPage: offset + first < all.length, endCursor: String(offset + first) } };
};
const healthStatus = () => ({ lastSyncAt: NOW(), lastSuccessAt: NOW(), failingSince: null, problem: null, historyRead: true, syncAsked: false });

/** A made-up public link: a page (`asPage`) or a file to download. */
const share = ({ id, asPage = false }: { id: string; asPage?: boolean }) => ({
  id, url: `https://share.example.com/${id}`, fileName: asPage ? 'picnic.html' : 'notes.txt', asPage, file: { id: asPage ? 'page' : 'f1', path: asPage ? 'inbox/picnic.html' : 'inbox/notes.txt' },
  createdBy: 'owner', createdAt: NOW(), expiresAt: null, revokedAt: null, views: 3, lastViewedAt: NOW(), active: true,
});

/** The snapshot with made-up answers; every mutation succeeds (no user errors). */
function mockSchema(): GraphQLSchema {
  const typeDefs = readFileSync(new URL('../schema/admin.graphql', import.meta.url), 'utf8');
  const schema = makeExecutableSchema({ typeDefs });
  let n = 0;
  let track = 0;
  const mocks: Record<string, () => unknown> = {
    DateTime: NOW,
    ID: () => crypto.randomUUID(),
    // Distinct, so lists keyed by a name (folders, settings) stay unique.
    String: () => `Made-up text ${++n}`,
    Int: () => 3,
    Float: () => 1234.5,
    Notification: () => ({ kind: 'NOTIFICATION', status: 'SENT', link: '/sources?discovery=tt123', title: 'New Sci-Fi movie · Paper Kites (2026)', group: null, sticky: false }),
    // A made-up media entry is one in progress, so the screen's status buttons (Dropped, …) can be
    // pressed; picked at random, a DROPPED entry's Dropped button is disabled.
    MediaStatus: () => 'IN_PROGRESS',
    // A made-up inventory item is in use, so its page offers "No longer have it"; picked at random,
    // a gone item offers "Back in use" instead.
    ItemStatus: () => 'IN_USE',
    // Any JSON value (automations: a rule's document, a run's trigger, a step's inputs and result):
    // a small rule, so the rule editor shows real YAML and saving it sends it back.
    JSON: () => ({
      trigger: { event: 'activities.activity.imported' },
      steps: [
        { id: 'activity', call: 'activities_get', inputs: { id: '{{ trigger.data.id }}' } },
        { id: 'ready', notify: { title: 'Made-up activity', text: '{{ steps.activity.activity.name }}', link: '/activities' } },
      ],
    }),
    // A made-up run waits for an event: the run page then shows the most (what it waits for, when it goes on).
    AutomationRunStatus: () => 'WAITING',
    AutomationTriggerKind: () => 'EVENT',
    // Made-up statements are drafts, so the statement page offers its main action (mark sent).
    StatementStatus: () => 'DRAFT',
    // A made-up track: a wobbly loop of 60 points, so the activity widgets and pages draw a line.
    Track: () => ({ points: Array.from({ length: 60 }, () => ({})) }),
    TrackPoint: () => {
      const step = (track = (track + 1) % 60);
      const angle = (step / 60) * 2 * Math.PI;
      const wobble = 1 + 0.25 * Math.sin(angle * 5);
      return { time: NOW(), latitude: 47.5 + 0.03 * wobble * Math.sin(angle), longitude: 19.04 + 0.05 * wobble * Math.cos(angle), elevationMeters: 120 };
    },
  };
  for (const type of Object.values(schema.getTypeMap())) {
    if (isObjectType(type) && type.getFields().userErrors !== undefined) mocks[type.name] = () => ({ userErrors: [] });
  }
  return addMocksToSchema({
    schema,
    mocks,
    preserveResolvers: false,
    resolvers: () => ({
      Query: {
        photos,
        photo,
        photoMonths: () => [['2026-07', 412], ['2026-06', 70], ['2025-12', 1204]].map(([month, count]) => ({ month, count })),
        photoImports,
        weighIns: (_: unknown, { first, after }: { first: number; after?: string }) => paged(weighIns(), first, after),
        nights: (_: unknown, { first, after }: { first: number; after?: string }) => paged(nights(), first, after),
        heartDays: (_: unknown, { first, after }: { first: number; after?: string }) => paged(heartDays(), first, after),
        sleepTrend,
        heartTrend,
        weightTrend,
        healthStatus,
        journalEvents,
        journalActivity,
        serviceStates,
        pastServiceProblems,
        connectionsStatus,
        ...morningQueries,
        syncYouTubeUploads: uploads,
        syncReleases: openings,
        syncUpcomingAnime: upcomingAnime,
        ...animeQueries,
        syncWaitedMovies: waitedMovies,
        syncManga: (_: unknown, _arguments: unknown, { session }: Context) => manga(session),
        syncUnmatchedAnime: (_: unknown, _arguments: unknown, { session }: Context) => ({
          anime: namedAnime.has(session) ? [] : [{ malId: '990', title: 'Starport', originalTitle: 'Hoshi no Eki' }],
          releaseNames: namedAnime.has(session) ? ['Another Show'] : ['Another Show', 'Hoshi Eki'],
        }),
        syncExports: () => ({ nodes: [{ id: 'library', source: 'goodreads', export: 'library', fileId: 'csv',
          path: 'sync/goodreads/exports/example-library.csv', rows: 4, receivedAt: NOW() }] }),
        syncSources: () => ({ pageInfo: {hasNextPage:false, endCursor:null}, nodes: [tmdb(), hucinema(), animeSource(), moviesSource(), mangaSource(), goodreads(), youtube(),
          ...articleFeeds.map(articleFeed), { id: 's1', name: 'ncore', kind: 'NCORE', enabled: true },
          { ...tmdb(), id: 'discovery', name: 'imdbdiscovery', kind: 'IMDBDISCOVERY', enabled: true }] }),
        syncItems: (_: unknown, { source }: { source: string }) => source === 'imdbdiscovery'
          ? { nodes: discoveries(), pageInfo: { hasNextPage: false, endCursor: null } }
          : source === 'hucinema' ? { nodes: cinemaChanges(), totalCount: 2, pageInfo: { hasNextPage: false, endCursor: null } }
          : source === 'tmdb' ? { nodes: [], totalCount: 0, pageInfo: { hasNextPage: false, endCursor: null } }
          : ({ nodes: [{ id: 'release1', source: 'ncore', title: `Paper.Kites.${new Date().getFullYear()}.UHD`,
          firstSeenAt: NOW(), fields: [{ name: 'category', values: ['Film (HUN HD)'] }] }] }),
        automationReminder: (_: unknown, { id }: { id: string }, { session }: Context) =>
          id === 'missing' ? null : remindersOf(session).get(id) ?? reminder(id, 3),
        automationAgenda: (_: unknown, { from, to }: { from: string; to: string }, { session }: Context) => {
          const nodes = [...remindersOf(session).values()].flatMap((r) => daysOf(r, from, to)).sort((a, b) => a.date.localeCompare(b.date));
          return { nodes, totalCount: nodes.length, pageInfo: { hasNextPage: false, endCursor: null }, userErrors: [] };
        },
        automationDecisions: (_: unknown, { status }: { status?: string }, { session }: Context) => {
          const nodes = [...decisionsOf(session).values()].filter((d) => status === undefined || d.status === status);
          return { nodes, totalCount: nodes.length, pageInfo: { hasNextPage: false, endCursor: null } };
        },
        automationDecision: (_: unknown, { id }: { id: string }, { session }: Context) => decisionsOf(session).get(id) ?? null,
        brainReviewPile: (_: unknown, _arguments: unknown, { session }: Context) => {
          const nodes = answeredProposals.has(session) ? [] : [heldProposal()];
          return { nodes, totalCount: nodes.length, pageInfo: { hasNextPage: false, endCursor: null } };
        },
        automationRules: () => ({ nodes: [], pageInfo: { hasNextPage: false, endCursor: null }, totalCount: 0 }),
        syncSource: (_: unknown, { id }: { id: string }) => articleFeeds.includes(id) ? articleFeed(id) : id === youtube().id ? youtube() : id === 'tmdb' ? tmdb() : id === 'hucinema' ? hucinema() : id === 'anime' ? animeSource() : id === 'movies' ? moviesSource() : id === 'manga' ? mangaSource() : id === 'goodreads' ? goodreads() : ({
          id, kind: id === 'discovery' ? 'IMDBDISCOVERY' : 'NCORE', name: id === 'discovery' ? 'imdbdiscovery' : 'ncore',
          enabled: true, connection: id === 'discovery' ? null : 'ncore', givesExports: false,
          fetchEverySeconds: 900, keep: 200, itemLink: 'LINK', topic: 'NONE', feedUrl: null, announcing: true, fetchAsked: false,
          createdAt: NOW(), itemCount: 2, newestItemAt: NOW(),
          status: { lastFetchAt: NOW(), lastSuccessAt: NOW(), failingSince: null, lastProblem: null },
        }),
        syncItem: (_: unknown, { id }: { id: string }) => id.startsWith('cinema') ? cinemaChanges().find(item => item.id === id) ?? null : id === 'expired' || id === 'tt0' ? null : id.startsWith('tt')
          ? discoveries().find(movie => movie.id === id) ?? null : ({
          id, source: 'ncore', title: 'Paper.Kites.2026.1080p', url: 'https://ncore.pro/torrents.php?action=details&id=42',
          publishedAt: NOW(), firstSeenAt: NOW(), fields: [{ name: 'category', values: ['Film (HUN HD)'] }],
        }),
        shares: () => { const nodes = [share({ id: 'link-page', asPage: true }), share({ id: 'link-file' })]; return { nodes, totalCount: nodes.length, pageInfo: { hasNextPage: false, endCursor: null } }; },
        // `page` is an HTML file; `moved` is a file whose link names the folder it was in before; `gone` was purged
        file: (_: unknown, { id }: { id: string }) => id === 'gone' ? null : id.startsWith('gpx-') ? { id, name: id.slice(4), path: `trips/${id.slice(4)}`, size: 21, mediaType: 'application/gpx+xml', createdAt: NOW(), updatedAt: NOW(), deletedAt: null, restorable: true } : ({
          id, name: id === 'page' ? 'picnic.html' : 'notes.txt', path: id === 'moved' ? 'brain/note/new/notes.txt' : id === 'page' ? 'inbox/picnic.html' : 'inbox/notes.txt', size: 21, mediaType: id === 'page' ? 'text/html' : 'text/plain', updatedAt: NOW(), deletedAt: null, restorable: true }),
        brainGuidance: (_: unknown, _arguments: unknown, { session }: Context) => [...guidanceOf(session).values()],
        brainCore: (_: unknown, { mind }: { mind?: string }, { session }: Context) => coreOf(session, mind ?? 'OWNER'),
        brainMemories: (_: unknown, { mind = 'OWNER', kind, order }: { mind?: string; kind?: string; order?: string }, { session }: Context) => {
          const listed = (m: { id: string; links: object[] }) => {
            const votes = votedOf(session).get(m.id);
            return { ...m, score: votes === undefined ? 0 : scoreOf(votes), linkCount: m.links.length };
          };
          const nodes = kind === 'COUPON'
            ? [...couponsOf(session).values()].map(listed)
            : [...memoriesOf(session).values()].filter((m) => m.mind === mind && (!kind || m.kind === kind) && m.deletedAt === null).map(listed);
          if (order === 'SCORE') nodes.sort((a, b) => b.score - a.score);
          return { nodes, totalCount: nodes.length, pageInfo: { hasNextPage: false, endCursor: null } };
        },
        brainMemory: (_: unknown, { id }: { id: string }, { session }: Context) => couponsOf(session).get(id) ?? memoriesOf(session).get(id) ?? null,
        brainMemoryAt: (_: unknown, { address }: { address: string }, { session }: Context) => [...memoriesOf(session).values()].find((m) => m.references.some((r) => r.address === address)) ?? null,
        brainSearch: (_: unknown, { words, kind, mind = 'OWNER' }: { words: string; kind?: string; mind?: string }, { session }: Context) => {
          const has = (text: string) => text.toLowerCase().includes(words.toLowerCase());
          const hits = [...memoriesOf(session).values()].filter((m) => m.mind === mind && m.deletedAt === null && (!kind || m.kind === kind)).flatMap((m) => {
            const matchedIn = [...(has(m.title) ? ['title'] : []), ...(m.notes.some((n) => has(n.text)) ? ['a note'] : [])];
            return matchedIn.length === 0 ? [] : [{ memory: { ...m, deleted: false }, matchedIn }];
          });
          return { hits, total: hits.length, meaningSkipped: false };
        },
        // `loop` finds a ride with a memory about it and a note by its meaning; `offline` only words
        search: (_: unknown, { query }: { query: string }) => {
          const hit = (service: string, type: string, documentId: string, title: string, link: string, more: object = {}) => ({
            service, type, documentId, title, titleParts: [{ text: title, match: false }], snippet: [], link, date: NOW(),
            foundBy: ['WORDS'], memoryLink: null, ...more });
          const nodes = [
            hit('activities', 'activity', 'a1', 'Morning loop', '/activities/a1', { foundBy: ['WORDS', 'MEANING'], memoryLink: '/brain/memories/owner/boat' }),
            hit('brain', 'memory', 'owner/internet', 'The way home', '/brain/memories/owner/internet', { foundBy: ['MEANING'] }),
          ];
          return { nodes, totalCount: nodes.length, meaningSkipped: query === 'offline', pageInfo: { hasNextPage: false, endCursor: null } };
        },
        preferences: (_: unknown, { key }: { key: string }, { session }: Context) => saved.get(`${session}:${key}`) ?? null,
        ...mailQueries,
        ...lunchQueries,
        ...food.queries,
        ...weatherQueries,
        ...exploreQueries,
        ...spotQueries,
        ...tripQueries,
        ...planQueries,
        ...trailQueries,
        ...lakeQueries,
        ...siteMapQueries,
        ...orderQueries,
        ...kitQueries,
        exploreSummits,
        exploreSummit,
        peaks,
        summitsStatus,
        activities: (_: unknown, { first, after }: { first: number; after?: string }) => paged(editorActivities(), first, after),
        activity: (_: unknown, { id }: { id: string }) => id === 'deleted' ? null : activityOverview().find((a) => a.id === id) ?? { id },
        activityOverview,
      },
      Activity: {
        pendingTitlePushes: ({ pendingTitlePushes }: { pendingTitlePushes?: object[] }) => pendingTitlePushes ?? [],
        summits: activitySummits,
        towns: activityTowns,
        isOffSite,
        weather: () => ({
          temperatureCelsius: 7.4, lowestCelsius: 3.8, highestCelsius: 10.9, feelsLikeCelsius: 4.1, sky: 'SHOWERS', daylight: true,
          wind: { metersPerSecond: 3.6, gustsMetersPerSecond: 8.4, directionDegrees: 325 },
        }),
      },
      ActivityOverview: { isOffSite, endedAt },
      ...exploreTypes,
      ...planTypes,
      // as the video editor in the frame, so the hub can make its videos
      Library: { wornwaysVersion: () => editor.version },
      Mutation: {
        ...morningMutations,
        // still to go to both; the next look at the activity finds it sent
        resendActivityName: (_: unknown, { id }: { id: string }) => ({
          activity: { id, pendingTitlePushes: ['strava', 'ridewithgps'].map((target) => ({ target, attempts: 0, nextAttemptAt: null, lastError: null })) },
          userErrors: [],
        }),
        answerAutomationDecision: (_: unknown, { input }: { input: { id: string; choice: number; comment?: string; buttonKey?: string } }, { session }: Context) => {
          const asked = decisionsOf(session).get(input.id);
          const refused = (code: string, message: string) => ({ decision: null, userErrors: [{ path: ['input'], code, message }] });
          if (asked === undefined) return refused('NOT_FOUND', 'There is no such decision.');
          if (asked.status !== 'OPEN') return refused('NOT_OPEN', 'It was decided already.');
          if (input.buttonKey !== undefined && input.buttonKey !== 'k1') return refused('FORBIDDEN', 'This button no longer answers it.');
          const does = asked.choices[input.choice]!.actions.length > 0;
          const decision = { ...asked, status: 'ANSWERED', choice: input.choice, comment: input.comment ?? null, runId: does ? 'x1' : null, error: null, endedAt: NOW() };
          decisionsOf(session).set(input.id, decision);
          return { decision, userErrors: [] };
        },
        answerBrainProposal: (_: unknown, _arguments: unknown, { session }: Context) => {
          answeredProposals.add(session);
          return { userErrors: [] };
        },
        createAutomationReminder: (_: unknown, { definition, key }: { definition: Definition; key: string }, { session }: Context) => {
          const made = reminderOf(`made-${key}`, definition, 1);
          remindersOf(session).set(made.id, made);
          return { reminder: made, userErrors: [] };
        },
        updateAutomationReminder: (_: unknown, { id, occurrence, definition }: { id: string; occurrence: string; definition: Definition }, { session }: Context) => {
          const refused = stale(occurrence);
          if (refused !== null) return refused;
          const changed = reminderOf(id, definition, Number(occurrence.split('@')[1]) + 1);
          remindersOf(session).set(id, changed);
          return { reminder: changed, userErrors: [] };
        },
        doneAutomationReminder: (_: unknown, { id, occurrence }: { id: string; occurrence: string }) =>
          stale(occurrence) ?? { reminder: { ...reminder(id, 4), status: 'DONE' }, userErrors: [] },
        cancelAutomationReminder: (_: unknown, { id, occurrence }: { id: string; occurrence: string }) =>
          stale(occurrence) ?? { reminder: { ...reminder(id, 4), status: 'CANCELLED' }, userErrors: [] },
        snoozeAutomationReminder: (_: unknown, { id, occurrence, until }: { id: string; occurrence: string; until: string }) => {
          // As the service: a future instant in ISO form.
          if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d{1,6})?(Z|[+-]\d\d:\d\d)$/.test(until) || Date.parse(until) <= Date.now()) {
            return { reminder: null, userErrors: [{ path: ['until'], code: 'INVALID_REMINDER', message: 'Choose a future instant before the next occurrence.' }] };
          }
          return stale(occurrence) ?? { reminder: { ...reminder(id, 4), snoozedUntil: until }, userErrors: [] };
        },
        approveBrainGuidance: (_: unknown, { input }: { input: { memoryId: string; digest: string } }, { session }: Context) => {
          const waiting = guidanceOf(session).get(input.memoryId);
          if (waiting === undefined || waiting.current.digest !== input.digest) {
            return { guidance: null, userErrors: [{ path: ['digest'], code: 'TEXT_CHANGED', message: 'The memory says something else by now: read it again.' }] };
          }
          const guidance = { ...waiting, waits: false, inForce: waiting.current, approvedAt: NOW() };
          guidanceOf(session).set(input.memoryId, guidance);
          return { guidance, userErrors: [] };
        },
        createBrainMemory: (_: unknown, { input }: { input: { kind: string; title: string; origin: string; properties?: object } }, { session }: Context) =>
          changeMemory(session, `owner/made-${crypto.randomUUID()}`, () => ({ kind: input.kind, title: input.title, origin: input.origin, properties: input.properties ?? {} })),
        deleteBrainMemory: (_: unknown, { input }: { input: { memoryId: string } }, { session }: Context) => changeMemory(session, input.memoryId, () => ({ deletedAt: NOW() })),
        restoreBrainMemory: (_: unknown, { input }: { input: { memoryId: string } }, { session }: Context) => changeMemory(session, input.memoryId, () => ({ deletedAt: null })),
        addBrainNote: (_: unknown, { input }: { input: { memoryId: string; text: string } }, { session }: Context) =>
          changeMemory(session, input.memoryId, (m) => ({ notes: [...m.notes, memoryNote(`owner/${crypto.randomUUID()}`, input.text)] })),
        changeBrainNote: (_: unknown, { input }: { input: { noteId: string; text: string } }, { session }: Context) =>
          changeMemory(session, withNote(session, input.noteId), (m) => ({ notes: m.notes.map((n) => (n.id === input.noteId ? { ...n, text: input.text } : n)) })),
        removeBrainNote: (_: unknown, { input }: { input: { noteId: string } }, { session }: Context) =>
          changeMemory(session, withNote(session, input.noteId), (m) => ({ notes: m.notes.filter((n) => n.id !== input.noteId) })),
        createShare: (_: unknown, { input }: { input: { asPage?: boolean } }) => ({ share: share({ id: 'link-new', asPage: input.asPage ?? false }), userErrors: [] }),
        attachBrainFile: (_: unknown, { input }: { input: { memoryId: string; fileId: string; path: string; name: string } }, { session }: Context) =>
          changeMemory(session, input.memoryId, (m) => ({ references: [...m.references, memoryReference(`hub://files/${input.fileId}`, { name: input.name, path: input.path })] })),
        addBrainReference: (_: unknown, { input }: { input: { memoryId: string; address: string; smallCopy?: object } }, { session }: Context) =>
          changeMemory(session, input.memoryId, (m) => ({ references: [...m.references, memoryReference(input.address, input.smallCopy ?? {})] })),
        undoBrainAction: (_: unknown, { input }: { input: { actionId: string } }, { session }: Context) => {
          const before = memoryActions.get(input.actionId);
          if (before === undefined) return { actionId: null, undone: null, userErrors: [{ path: ['actionId'], code: 'NOT_FOUND', message: 'There is no such action.' }] };
          memoriesOf(session).set(before.id, before);
          return { actionId: 'undone', undone: null, userErrors: [] };
        },
        changeBrainMemory: (_: unknown, { input }: { input: { memoryId: string; properties: object } }, { session }: Context) => {
          const memory = { ...couponsOf(session).get(input.memoryId)!, properties: input.properties };
          couponsOf(session).set(input.memoryId, memory);
          return { memory, actionId: 'used', userErrors: [] };
        },
        voteOnBrainMemories: (_: unknown, { input }: { input: { votes: { memoryId: string; up: boolean; reason?: string }[] } }, { session }: Context) => {
          const [{ memoryId, up, reason }] = input.votes;
          const memory = votedOf(session).get(memoryId);
          if (memory === undefined) {
            return { counted: [], userErrors: [{ path: ['input', 'votes', '0'], code: 'NOT_FOUND', message: 'There is no such memory.' }] };
          }
          // As the service: a second vote of the owner today replaces the first.
          memory.votes = [
            { kind: 'VOTE', points: up ? 3 : -3, countsNow: up ? 3 : -3, by: 'OWNER', reason: reason ?? null, at: NOW() },
            ...memory.votes.filter((v) => v.by !== 'OWNER'),
          ];
          return { counted: [{ memoryId, score: scoreOf(memory), inCore: scoreOf(memory) >= 0.5 }], userErrors: [] };
        },
        saveBrainGuidance: (_: unknown, { input }: { input: { memoryId: string; name?: string; appliesWhen?: string; text?: string } }, { session }: Context) => {
          const { memoryId, name, appliesWhen, text } = input;
          const kept = guidanceOf(session).get(memoryId)!;
          const current = { ...kept.current, ...(name && { name }), ...(appliesWhen && { appliesWhen }), ...(text && { text }) };
          // As the service: it waits only while it says something else than what is in force.
          const same = kept.inForce !== null && (['name', 'appliesWhen', 'why', 'text'] as const).every((field) => current[field] === kept.inForce![field]);
          const saved = { ...kept, waits: !same, current: same ? kept.inForce! : { ...current, digest: 'saved' } };
          guidanceOf(session).set(memoryId, saved);
          return { guidance: saved, actionId: 'a1', userErrors: [] };
        },
        removeBrainGuidance: (_: unknown, { input }: { input: { memoryId: string } }, { session }: Context) => {
          guidanceOf(session).delete(input.memoryId);
          return { memoryId: input.memoryId, userErrors: [] };
        },
        ...animeMutations,
        chooseSyncReleaseName: (_: unknown, { input }: { input: { malId: string } }, { session }: Context) => {
          namedAnime.add(session);
          return { anime: { malId: input.malId }, userErrors: [] };
        },
        chooseSyncMangaSeries: (_: unknown, { input }: { input: { malId: string } }, { session }: Context) => {
          chosenManga.add(session);
          return { manga: manga(session).find(one => one.malId === input.malId) ?? null, userErrors: [] };
        },
        fetchSyncSource: (_: unknown, { id }: { id: string }) => id === 'goodreads' || id === 'hucinema' || id === 'anime' || id === 'movies' || id === 'manga' || id === youtube().id ? {
          source: { ...(id === 'goodreads' ? goodreads() : id === 'hucinema' ? hucinema() : id === 'anime' ? animeSource() : id === 'movies' ? moviesSource() : id === 'manga' ? mangaSource() : youtube()), fetchAsked: true }, newItems: [], newExports: [], queued: true,
          announced: false, problem: null, userErrors: [],
        } : null,
        makeLargePictures: (_: unknown, { input }: { input: { photoIds: string[] } }, { session }: Context) => {
          makeLarge(session, input.photoIds);
          return { photos: [], userErrors: [] };
        },
        makeClips: (_: unknown, { input }: { input: { photoIds: string[] } }, { session }: Context) => {
          makeClips(session, input.photoIds);
          return { photos: [], userErrors: [] };
        },
        savePreferences: (_: unknown, { key, document }: { key: string; document: unknown }, { session }: Context) => {
          const preferences = { key, document, updatedAt: NOW() };
          saved.set(`${session}:${key}`, preferences);
          return { preferences, userErrors: [] };
        },
        ...mailMutations,
        ...weatherMutations,
        ...exploreMutations,
        ignoreSummitPhotos,
        ...spotMutations,
        ...tripMutations,
        ...planMutations,
        ...trailMutations,
        ...lakeMutations,
        ...siteMutations((session, id) => lakeForSite(session, id) ?? findForSite(session, id)),
        ...siteMapMutations,
        ...orderMutations,
        ...kitMutations,
        ...food.mutations,
      },
    }),
  });
}

type MockAction = { kind: string; tool: string | null; destructive: boolean; details: unknown; conditions: unknown };
type MockDecision = {
  id: string; question: string; text: string | null; link: string | null; askedBy: string; ruleId: string | null; status: string;
  choices: { index: number; label: string; actions: MockAction[] }[]; choice: number | null; comment: string | null; runId: string | null;
  error: string | null; askedAt: string; expiresAt: string | null; endedAt: string | null;
};
const decisions = new Map<string, Map<string, MockDecision>>();

/** Questions for the owner, per session: one of a rule, one of an agent open again after a failure, one that is over. */
function decisionsOf(session: string): Map<string, MockDecision> {
  const kept = decisions.get(session);
  if (kept !== undefined) return kept;
  const does = (kind: string, tool: string | null, details: unknown, destructive = false): MockAction => ({ kind, tool, destructive, details, conditions: null });
  const choices = (...all: [string, MockAction[]][]) => all.map(([label, actions], index) => ({ index, label, actions }));
  const asked = { link: null, ruleId: null, status: 'OPEN', choice: null, comment: null, runId: null, error: null, askedAt: NOW(), expiresAt: null, endedAt: null };
  const made = new Map<string, MockDecision>([
    { ...asked, id: 'd1', question: 'The water bill is not the usual amount. What now?', text: 'Your water bill has arrived.', link: '/mail?message=m1', askedBy: 'Water bills', ruleId: 'r1',
      choices: choices(
        ['Archive the mail', [does('call', 'mail_update', { id: 'm1', inbox: false, read: true })]],
        ['Remind me tomorrow', [does('reminder', null, { title: 'Look at the water bill', date: dayFromNow(1) })]],
        ['Leave it', []],
      ) },
    { ...asked, id: 'd2', question: 'Two bookmarks are the same page. Delete the older one?', text: null, askedBy: 'claude', runId: 'x0', error: 'The brain did not answer.',
      choices: choices(['Delete it', [does('call', 'delete_memory', { memoryId: 'owner/maps' }, true)]], ['Keep both', []]) },
    { ...asked, id: 'd0', question: 'Move the old photos?', text: null, askedBy: 'claude', status: 'ANSWERED', choice: 1, comment: 'Next year', endedAt: NOW(), choices: choices(['Move them', []], ['Leave them', []]) },
  ].map((d) => [d.id, d]));
  decisions.set(session, made);
  return made;
}

/** The sessions that answered the mail the brain could not decide. */
const answeredProposals = new Set<string>();
const heldProposal = () => ({
  proposalId: 'p1', address: 'hub://mail/m7', service: 'mail', recordId: 'm7', change: 'OBSERVED', kind: 'MAIL', title: 'Your library card', sender: 'hello@library.example', status: 'HELD', outcome: null,
  reasons: ['No rule knows this sender.'], memoryId: null, arrivedAt: NOW(), decidedAt: null, error: null,
  choices: [{ index: 0, outcome: 'KEEP', memoryId: null, reasons: ['It names a card number.'] }, { index: 1, outcome: 'FORGET', memoryId: null, reasons: ['It stays in the mail.'] }],
});

/** A made-up sticky reminder: an event tomorrow, with its own one-hour snooze. */
function reminder(id: string, revision: number) {
  const day = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
  return {
    id, title: 'Lunch', date: day, occurrence: `${day}@${revision}`, dueAt: `${day}T11:30:00.000Z`, status: 'OPEN', link: null,
    source: 'owner', key: 'lunch', revision, sourceRevision: 1, nextAlert: `${day}T10:30:00.000Z`, snoozedUntil: null,
    definition: { title: 'Lunch', date: day, time: '12:30', sticky: true, snooze: '1h', steps: [{ days: 1, at: '18:00' }, { minutes: 60 }, { minutes: 0 }] },
  };
}

type Definition = { title: string; date: string; time?: string; repeat?: string } & Record<string, unknown>;
type MockReminder = ReturnType<typeof reminderOf>;
const dayFromNow = (days: number) => new Date(Date.now() + days * 86400000).toISOString().slice(0, 10);

function reminderOf(id: string, definition: Definition, revision: number) {
  const { title, date, time } = definition;
  const due = `${date}T${time ?? '09:00'}:00.000Z`;
  return {
    id, title, date, occurrence: `${date}@${revision}`, dueAt: due, status: 'OPEN', link: null, source: 'owner', key: id, revision,
    sourceRevision: 0, nextAlert: due, snoozedUntil: null, definition,
  };
}

const reminders = new Map<string, Map<string, MockReminder>>();

/** The owner's reminders, per session: one overdue, one done today and open again tomorrow, one today, and later ones. */
function remindersOf(session: string): Map<string, MockReminder> {
  const kept = reminders.get(session);
  if (kept !== undefined) return kept;
  const birthday = dayFromNow(5);
  const [, month, date] = birthday.split('-').map(Number);
  const made = new Map([
    reminderOf('meters', { title: 'Send the meter readings', date: dayFromNow(-2), type: 'deadline' }, 2),
    reminderOf('stretch', { title: 'Stretch', date: dayFromNow(0), time: '10:00', repeat: '* * *' }, 7),
    reminderOf('plants', { title: 'Water the plants', date: dayFromNow(0), time: '18:00', repeat: `* * ${new Date().getUTCDay()}`, sticky: true }, 4),
    reminderOf('birthday', { title: "Robin's birthday", date: birthday, type: 'event', repeat: `${date} ${month} *`, ageFrom: Number(birthday.slice(0, 4)) - 40, closesItself: true, context: 'brain:owner/robin' }, 3),
    reminderOf('inspection', { title: 'Car inspection', date: dayFromNow(40), type: 'deadline', steps: [{ days: 30, at: '09:00' }, { days: 7, at: '09:00' }] }, 1),
    reminderOf('passport', { title: 'Renew the passport', date: dayFromNow(800), type: 'event' }, 1),
  ].map((r) => [r.id, r]));
  reminders.set(session, made);
  return made;
}

/** A reminder's days in a stretch, as the service lists them: an overdue one always, a daily one once a day. */
function daysOf(r: MockReminder, from: string, to: string): MockReminder[] {
  if (r.date < from && r.date < dayFromNow(0)) return [r];
  if (r.definition.repeat !== '* * *') return r.date >= from && r.date <= to ? [r] : [];
  const days = [];
  for (let i = 0; dayFromNow(i) <= to && days.length < 92; i++) {
    if (dayFromNow(i) >= from) days.push({ ...r, date: dayFromNow(i), status: i === 0 ? 'DONE' : 'OPEN' });
  }
  return days;
}

/** What the service answers for an occurrence that is no longer the reminder's (here: one that says so). */
function stale(occurrence: string) {
  return occurrence.includes('stale')
    ? { reminder: null, userErrors: [{ path: ['occurrence'], code: 'INVALID_REMINDER', message: 'Missing, closed or stale occurrence.' }] }
    : null;
}

type GuidanceText = { name: string; appliesWhen: string | null; why: string | null; text: string; digest: string };
type Guidance = { memoryId: string; role: string; waits: boolean; current: GuidanceText; inForce: GuidanceText | null; askedBy: string; askedAt: string; approvedAt: string | null };
const guidance = new Map<string, Map<string, Guidance>>();

/** What guides the agents, per session: a rule in force, a changed skill and a new one that wait. */
function guidanceOf(session: string): Map<string, Guidance> {
  const kept = guidance.get(session);
  if (kept !== undefined) return kept;
  const text = (name: string, appliesWhen: string | null, words: string, digest: string) => ({ name, appliesWhen, why: null, text: words, digest });
  const about = { askedBy: 'CLAUDE', askedAt: NOW() };
  const brevity = text('Short answers', null, 'Answer in a few sentences.', 'd1');
  const made = new Map<string, Guidance>([
    ['owner/g1', { ...about, memoryId: 'owner/g1', role: 'RULE', waits: false, current: brevity, inForce: brevity, approvedAt: NOW() }],
    ['owner/g2', { ...about, memoryId: 'owner/g2', role: 'SKILL', waits: true, approvedAt: NOW(),
      inForce: text('tea', 'making tea', 'Warm the pot.\nWait three minutes.', 'd2'),
      current: text('tea', 'making tea', 'Warm the pot.\nWait five minutes.', 'd3') }],
    ['owner/g3', { ...about, memoryId: 'owner/g3', role: 'SKILL', waits: true, approvedAt: null, inForce: null,
      current: text('packing', 'packing for a trip', 'List the days first.', 'd4') }],
  ]);
  guidance.set(session, made);
  return made;
}

type MockVote = { kind: string; points: number; countsNow: number; by: string; reason: string | null; at: string };
type Voted = { memoryId: string; kind: string; title: string; appliesWhen: string | null; text: string | null; isCut: boolean; votes: MockVote[] };
const voted = new Map<string, Map<string, Voted>>();
const scoreOf = (memory: Voted) => memory.votes.reduce((sum, v) => sum + v.countsNow, 0);

/** Memories with votes, per session: two of the core and one with too few; and one in ChatGPT's own mind. */
function votedOf(session: string): Map<string, Voted> {
  const kept = voted.get(session);
  if (kept !== undefined) return kept;
  const vote = (kind: string, points: number, countsNow: number, reason: string | null = null, by = 'CLAUDE') => ({ kind, points, countsNow, by, reason, at: NOW() });
  const made = new Map<string, Voted>([
    ['owner/boat', { memoryId: 'owner/boat', kind: 'TOPIC', title: 'The model boat', appliesWhen: 'the model boat is worked on', text: 'The hull is glued. Next: the mast.', isCut: true,
      votes: [vote('VOTE', 1, 1, 'Knew where the work had stopped'), vote('STARTING', 3, 1.5)] }],
    ['owner/tea', { memoryId: 'owner/tea', kind: 'NOTE', title: 'Prefers green tea', appliesWhen: null, text: null, isCut: false, votes: [vote('VOTE', 1, 0.9)] }],
    ['owner/kite', { memoryId: 'owner/kite', kind: 'NOTE', title: 'The red kite', appliesWhen: null, text: 'In the attic.', isCut: false, votes: [vote('OPENED', 0.2, 0.2)] }],
    ['chatgpt/knots', { memoryId: 'chatgpt/knots', kind: 'NOTE', title: 'How the knots are drawn', appliesWhen: null, text: 'Three steps to a picture.', isCut: false,
      votes: [vote('VOTE', 1, 0.7, null, 'CHATGPT')] }],
  ]);
  voted.set(session, made);
  return made;
}

/** The core as the service gives it: from half a point up, the highest score first, of the minds that agent reaches. */
function coreOf(session: string, mind: string) {
  const reached = (id: string) => mind === 'OWNER' || id.startsWith('owner/') || id.startsWith(`${mind.toLowerCase()}/`);
  const all = [...votedOf(session).values()].filter((m) => reached(m.memoryId)).map((m) => ({ ...m, score: scoreOf(m) })).sort((a, b) => b.score - a.score);
  return { memories: all.filter((m) => m.score >= 0.5), next: all.filter((m) => m.score > 0 && m.score < 0.5), length: 1240, longest: 10000 };
}

type Coupon = { id: string; kind: string; title: string; deletedAt: null; happenedFrom: string; happenedTo: string; properties: object; notes: object[]; links: object[] };
const coupons = new Map<string, Map<string, Coupon>>();

/** Store coupons, per session: one on its last day, one valid for days, one that starts later. */
function couponsOf(session: string): Map<string, Coupon> {
  const kept = coupons.get(session);
  if (kept !== undefined) return kept;
  const coupon = (id: string, title: string, from: number, to: number, properties: object): [string, Coupon] => {
    const midnight = (days: number, seconds = 0) => {
      const now = new Date();
      return new Date(now.getFullYear(), now.getMonth(), now.getDate() + days, 0, 0, seconds).toISOString();
    };
    return [`owner/${id}`, {
      id: `owner/${id}`, kind: 'COUPON', title, deletedAt: null, happenedFrom: midnight(from), happenedTo: midnight(to + 1, -1), properties,
      notes: [{ id: `${id}-note`, text: 'Once only. Not with other coupons.' }],
      links: [{ type: 'WITH', other: { id: 'owner/shop', kind: 'PLACE', title: 'Corner Shop' } }],
    }];
  };
  const made = new Map([
    coupon('c1', 'Corner Shop: 500 Ft off from 5000 Ft', -5, 9, { barcode: '1234567890128', barcode_format: 'code128', minimum_spend: 5000, paper_only: true }),
    coupon('c2', 'Corner Shop: free coffee', -5, 0, { barcode: '1234567890128', barcode_format: 'ean13' }),
    coupon('c3', 'Corner Shop: 10% off tea', 3, 9, { barcode: 'https://example.com/c3', barcode_format: 'qr', paper_only: false }),
  ]);
  coupons.set(session, made);
  return made;
}

const memoryNote = (id: string, text: string) => ({ id, text, madeBy: 'OWNER', writtenAt: NOW() });
const memoryReference = (address: string, smallCopy: object) => ({ id: `owner/${address}`, address, smallCopy, goneAt: null, brokenAt: null, madeBy: 'OWNER', addedAt: NOW() });
const memory = (id: string, fields: Partial<{ kind: string; title: string; origin: string; properties: object }> = {}) => ({
  id, mind: id.slice(0, id.indexOf('/')).toUpperCase(), kind: 'NOTE', title: id, why: null, appliesWhen: null, origin: 'the owner said so', evidence: null as string | null,
  happenedFrom: null as string | null, happenedTo: null, happenedIn: null, recordedAt: NOW(), properties: {}, madeBy: 'CLAUDE', deletedAt: null as string | null,
  notes: [] as ReturnType<typeof memoryNote>[], references: [] as ReturnType<typeof memoryReference>[], aliases: [] as { id: string; name: string; madeBy: string }[],
  links: [] as object[], happenedHere: [], happenedHereCount: 0, ...fields,
});
type MockMemory = ReturnType<typeof memory>;
const memories = new Map<string, Map<string, MockMemory>>();
/** The memory as it was before each change, by the change's action: undoing puts it back. */
const memoryActions = new Map<string, MockMemory>();

/** The brain's memories, per session: a person, a contract with its provider, a note, a topic, and one in each of two agents' minds. */
function memoriesOf(session: string): Map<string, MockMemory> {
  const kept = memories.get(session);
  if (kept !== undefined) return kept;
  const link = (type: string, outgoing: boolean, id: string, kind: string, title: string) => ({
    id: `owner/${type}-${id}`, type, status: 'CONFIRMED', outgoing, other: { id: id.includes('/') ? id : `owner/${id}`, kind, title, happenedFrom: null, deleted: false }, madeBy: 'CLAUDE', madeAt: NOW(),
  });
  const made = new Map([
    { ...memory('owner/robin', { kind: 'PERSON', title: 'Robin Field', properties: { birthday: '03-15', birth_year: 1990 } }), notes: [memoryNote('owner/n1', 'Likes green tea.\nAllergic to nuts.')] },
    {
      ...memory('owner/internet', { kind: 'CONTRACT', title: 'Home internet', properties: { number: 'EX-1234' } }), happenedFrom: '2025-05-01T00:00:00Z',
      evidence: 'Two years, then month by month.',
      references: [
        memoryReference('hub://files/f1', { name: 'contract.pdf', path: 'brain/contract/internet/contract.pdf' }),
        memoryReference('https://example.com/plans', { title: 'The plans' }),
      ],
      links: [link('WITH', true, 'example-net', 'ORGANIZATION', 'Example Net')],
    },
    { ...memory('owner/example-net', { kind: 'ORGANIZATION', title: 'Example Net' }), links: [link('WITH', false, 'internet', 'CONTRACT', 'Home internet')] },
    { ...memory('owner/maps', { kind: 'BOOKMARK', title: 'Maps for cyclists', properties: { site: 'example.com' } }), references: [memoryReference('https://example.com/maps', { title: 'Maps for cyclists' })] },
    {
      ...memory('owner/boat', { kind: 'TOPIC', title: 'The model boat' }), notes: [memoryNote('owner/n3', 'The hull is glued. Next: the mast.')],
      links: [link('ABOUT', false, 'claude/varnish', 'NOTE', 'Which varnish dries clear'), link('RELATED', true, 'paint', 'NOTE', 'The color of the living room')],
    },
    { ...memory('claude/varnish', { title: 'Which varnish dries clear' }), links: [link('ABOUT', true, 'boat', 'TOPIC', 'The model boat')] },
    { ...memory('chatgpt/knots', { title: 'How the knots are drawn' }), notes: [memoryNote('chatgpt/n4', 'Three steps to a picture.')] },
    { ...memory('owner/paint', { title: 'The color of the living room' }), notes: [memoryNote('owner/n2', 'Warm white, number 12.')] },
  ].map((m) => [m.id, m]));
  memories.set(session, made);
  return made;
}

/** The memory a note is on. */
const withNote = (session: string, noteId: string) => [...memoriesOf(session).values()].find((m) => m.notes.some((n) => n.id === noteId))?.id ?? '';

/** Changes a memory (or makes one) and records the change, to undo it by. */
function changeMemory(session: string, id: string, change: (memory: MockMemory) => object) {
  const before = memoriesOf(session).get(id) ?? memory(id);
  const after = { ...before, ...change(before) };
  const actionId = crypto.randomUUID();
  memoryActions.set(actionId, before);
  memoriesOf(session).set(id, after);
  return { memory: after, actionId, userErrors: [] };
}

type Context = { session: string; origin: string };
/** What was saved through `savePreferences`, by session and key. */
const saved = new Map<string, { key: string; document: unknown; updatedAt: string }>();

/** A cookie's comma-separated values. */
function cookieList(request: IncomingMessage, name: string): string[] {
  const cookie = (request.headers.cookie ?? '').split(/;\s*/).find((c) => c.startsWith(`${name}=`));
  return cookie === undefined ? [] : decodeURIComponent(cookie.slice(name.length + 1)).split(',').filter((v) => v !== '');
}

/** The introspection answer without the root fields the test left out. */
function withoutFields(result: { data?: unknown }, missing: string[]): typeof result {
  const schema = (result.data as { __schema?: { queryType: { fields: { name: string }[] }; mutationType?: { fields: { name: string }[] } } } | undefined)?.__schema;
  if (schema === undefined || missing.length === 0) return result;
  schema.queryType.fields = schema.queryType.fields.filter((f) => !missing.includes(f.name));
  if (schema.mutationType) schema.mutationType.fields = schema.mutationType.fields.filter((f) => !missing.includes(f.name));
  return result;
}

const base64url = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');

/** An unsigned token with the owner's claims (the app does not check signatures; the gateway would). */
function idToken(issuer: string): string {
  const now = Math.floor(Date.now() / 1000);
  const claims = { iss: issuer, aud: 'admin', sub: 'mock-owner', name: 'Alex Stone', email: OWNER, email_verified: true, iat: now, exp: now + 3600 };
  return `${base64url({ alg: 'none', typ: 'JWT' })}.${base64url(claims)}.`;
}

async function bytesOf(request: IncomingMessage): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(chunk as Buffer);
  return Buffer.concat(chunks);
}
const body = async (request: IncomingMessage): Promise<string> => (await bytesOf(request)).toString();

/** The pictures uploaded since the mock started, by their address: a page shows what it was given. Any other file's content is forgotten. */
const uploadedPictures = new Map<string, { bytes: Buffer; mediaType: string }>();

function json(response: ServerResponse, value: unknown, status = 200): void {
  response.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(value));
}

const madeUpFile = (path: string) => ({
  id: crypto.randomUUID(),
  path,
  size: 21,
  mediaType: 'text/plain',
  sha256: '0'.repeat(64),
  createdAt: NOW(),
  updatedAt: NOW(),
});

/**
 * Made-up answers report no failures: a field named `error` or `…Error` (a sync's or a render's
 * last error) is null, and so are `deletedAt` (nothing made up is in a bin) and `pausedReason`
 * (no rule paused itself), so a screen shows its normal state. GraphQL errors (the operation does
 * not fit the API) stay.
 */
function withoutFailures<T>(value: T): T {
  if (Array.isArray(value)) return value.map(withoutFailures) as T;
  if (value === null || typeof value !== 'object') return value;
  return Object.fromEntries(
    Object.entries(value).map(([key, field]) =>
      // A memory, a decision and a connection come from the mock's own store: deleted or failed there means it.
      key === 'connectionsStatus' || key === 'automationDecisions' || key === 'automationDecision' || key === 'brainMemory' || key === 'brainMemoryAt' ? [key, field] : key !== 'errors' && (/(^e|E)rror$/.test(key) || key === 'deletedAt' || key === 'pausedReason') && typeof field === 'string'
        ? [key, null]
        : [key, withoutFailures(field)],
    ),
  ) as T;
}

export function mockApi(): Plugin {
  const schema = mockSchema();
  const base = baseSchema();
  return {
    name: 'personal-hub-mock-api',
    configureServer(server) {
      server.middlewares.use(async (request, response, next) => {
        const origin = `http://${request.headers.host}`;
        const issuer = `${origin}/mock-oidc`;
        const url = new URL(request.url ?? '/', origin);
        switch (url.pathname) {
          case '/config.json':
            return json(response, { authority: issuer, clientId: 'admin', siteHost: SITE_HOST });
          case '/mock-oidc/.well-known/openid-configuration':
            return json(response, {
              issuer,
              authorization_endpoint: `${issuer}/auth`,
              token_endpoint: `${issuer}/token`,
              end_session_endpoint: `${issuer}/logout`,
              jwks_uri: `${issuer}/keys`,
              response_types_supported: ['code'],
              code_challenge_methods_supported: ['S256'],
            });
          case '/mock-oidc/auth': {
            // Logged in at once, also for a silent login (prompt=none).
            const back = new URL(url.searchParams.get('redirect_uri') ?? `${origin}/callback`);
            back.searchParams.set('code', 'mock-code');
            back.searchParams.set('state', url.searchParams.get('state') ?? '');
            response.writeHead(302, { location: back.toString() }).end();
            return;
          }
          case '/mock-oidc/token':
            await body(request);
            return json(response, {
              access_token: 'mock-access-token',
              id_token: idToken(issuer),
              refresh_token: 'mock-refresh-token',
              token_type: 'Bearer',
              expires_in: 3600,
              scope: 'openid email profile offline_access',
            });
          case '/mock-oidc/logout': {
            const back = url.searchParams.get('post_logout_redirect_uri') ?? `${origin}/`;
            response.writeHead(302, { location: back }).end();
            return;
          }
          case '/graphql': {
            const { query, variables } = JSON.parse(await body(request)) as { query: string; variables?: Record<string, unknown> };
            const operation = /^\s*(?:query|mutation)\s+(\w+)/.exec(query)?.[1] ?? '';
            if (cookieList(request, 'mock-fail').includes(operation)) return json(response, { errors: [{ message: `${operation}: made-up failure` }] });
            const missing = cookieList(request, 'mock-missing');
            const contextValue: Context = { session: cookieList(request, 'mock-session')[0] ?? 'default', origin };
            if (isBaseOperation(operation)) return json(response, await graphql({ schema: base, source: query, variableValues: variables }));
            const result = await graphql({ schema, source: query, variableValues: variables, contextValue });
            return json(response, withoutFields(withoutFailures(result), missing));
          }
        }
        if (url.pathname.startsWith('/files/') && request.method === 'PUT') {
          const bytes = await bytesOf(request);
          // As the service: `If-None-Match: *` refuses to replace a file. One named taken.txt or taken.png is always there.
          if (request.headers['if-none-match'] === '*' && /\/taken\.(txt|png)$/.test(url.pathname)) return json(response, { error: 'precondition_failed', message: 'There is a file.' }, 412);
          const file = madeUpFile(decodeURIComponent(url.pathname.slice('/files/'.length)));
          const mediaType = request.headers['content-type'] ?? '';
          if (mediaType.startsWith('image/')) {
            uploadedPictures.set(`/ids/${file.id}`, { bytes, mediaType });
            return json(response, { ...file, size: bytes.length, mediaType }, 201);
          }
          return json(response, file, 201);
        }
        const uploaded = uploadedPictures.get(url.pathname);
        if (uploaded !== undefined) {
          response.writeHead(200, { 'content-type': uploaded.mediaType }).end(uploaded.bytes);
          return;
        }
        const guest = guestAnswer(url.pathname, planForGuests);
        if (guest !== null) {
          if (guest === 'clip') return sendClip(request, response);
          if (guest === 'file') {
            response.writeHead(200, { 'content-type': 'application/gpx+xml' }).end('A made-up file body.\n');
            return;
          }
          if (guest === 'none') return json(response, { error: 'not_found' }, 404);
          if ('json' in guest) return cookieList(request, 'mock-fail').includes('guest') ? json(response, { error: 'made-up failure' }, 500) : json(response, guest.json);
          if ('picture' in guest) {
            response.writeHead(200, { 'content-type': 'image/svg+xml' }).end(guest.picture);
            return;
          }
          // Vite answers with the page guests get
          request.url = '/trip.html';
          return next();
        }
        if (url.pathname.startsWith('/thumbnails/')) {
          // as the proxy, which asks for the login first
          if (!request.headers.authorization?.startsWith('Bearer ')) return json(response, { error: 'unauthenticated' }, 401);
          const small = thumbnailAt(url.pathname);
          if (small === null) return json(response, { error: 'not_found' }, 404);
          response.writeHead(200, { 'content-type': 'image/webp', 'cache-control': 'private, max-age=31536000, immutable', 'x-content-type-options': 'nosniff' }).end(small);
          return;
        }
        if (url.pathname === '/ids/trip-clip') return sendClip(request, response);
        const picture = tripPicture(url.pathname) ?? kitPicture(url.pathname);
        if (picture !== null) {
          response.writeHead(200, { 'content-type': 'image/svg+xml' }).end(picture);
          return;
        }
        const recorded = trackFile(url.pathname);
        if (recorded !== null) {
          response.writeHead(200, { 'content-type': 'application/gpx+xml' }).end(recorded);
          return;
        }
        if (url.pathname.startsWith('/files/') || url.pathname.startsWith('/ids/')) {
          response.writeHead(200, { 'content-type': 'text/plain' }).end('A made-up file body.\n');
          return;
        }
        next();
      });
    },
  };
}
