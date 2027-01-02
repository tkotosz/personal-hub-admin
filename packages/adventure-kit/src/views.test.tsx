import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { encoded } from './map/polyline.ts';
import { TrailView, type TrailShown, type TrailTools } from './trail/index.ts';
import { TripView, type TripShown, type TripTools } from './trip/index.ts';
import type { Pictures } from './ui/index.ts';
import type { PhotoShown } from './ui/pictures.tsx';

const pictures: Pictures<PhotoShown> = { small: ({ id }) => `/pictures/${id}-small.webp`, large: ({ id }) => `/pictures/${id}-large.webp` };
const photo: PhotoShown = { id: 'p1', isVideo: false, caption: null, position: null, width: 1600, height: 1067 };
const route = encoded([[5, 45], [5.1, 45], [5.2, 45]]);

const trip: TripShown = {
  name: 'The Lantern Way', from: '2026-05-01', to: null, text: 'To Owl Rock.', cover: photo, distanceMeters: 42_000, elevationGainMeters: 900,
  days: [{
    number: 1, day: '2026-05-01', title: 'Mill – Harbor', note: null, sport: 'cycling', distanceMeters: 42_000, durationSeconds: 7200, elevationGainMeters: 900, weather: null, towns: [{ name: 'Mill' }], summits: [], photos: [photo],
    activities: [{ sport: 'cycling', name: 'Morning ride', durationSeconds: 7200, distanceMeters: 42_000, route: [route], heights: [100, 200, 100] }, { sport: 'walking', name: 'To the harbor', durationSeconds: 600, distanceMeters: 800, route: [], heights: [] }],
  }],
};
const trail: TrailShown = {
  name: 'The Lantern Way', kind: 'ON_FOOT', state: 'ONGOING', text: null, distanceMeters: 20_000, officialMeters: null, doneMeters: 10_000, cover: { id: 'p1' },
  stages: [1, 2].map((number) => ({ number, name: `Place ${number} – Place ${number + 1}`, distanceMeters: 10_000, climbMeters: 100, isDone: number === 1, doneParts: [], route, heights: [100, 200, 100] })),
  stamps: [{ name: 'Owl Rock', latitude: 45, longitude: 5, stage: 1, alongMeters: 4_000, stampedOn: '2026-05-01' }],
  outings: [{ activity: { name: 'First steps', distanceMeters: 11_000, elevationGainMeters: 100 }, day: '2026-05-01', note: null, stages: [1], onTrailMeters: 10_000, towns: [], summits: [], photos: [{ photo, stage: 1, alongMeters: 3_000 }] }],
};
const photoTools = { busy: false, problem: null, onCaption: null, onCover: () => Promise.resolve(true), onMain: () => Promise.resolve(true) };
const tripTools: TripTools = { ...photoTools, noNote: () => <button>Write about the day</button>, activity: (_, name) => <a href="/activity">{name}</a>, underDay: () => <button>Edit the day</button> };
const trailTools: TrailTools = {
  ...photoTools,
  outingKey: ({ activity }) => activity.name,
  underOuting: () => <button>Edit the outing</button>,
  asked: { routes: [], likely: () => <h2>Is this part of it?</h2>, others: () => <p>Not part of it</p> },
};

const shown = (page: ReactNode) => renderToStaticMarkup(page);
const OWNERS = /Write about|Edit the|href="\/activity|part of it|<form|<input|\bstamps?\b/i;

it('has nothing of the owner on a trip without tools', () => {
  const page = shown(<TripView trip={trip} pictures={pictures} bar={<nav>Back</nav>} tools={null} foot={<p>The end</p>} />);
  expect(page).toContain('Since 1 May 2026');
  expect(page).toContain('Morning ride');
  expect(page).toContain('src="/pictures/p1-small.webp"');
  expect(page).toContain('The end');
  expect(page).not.toMatch(OWNERS);
  expect(shown(<TripView trip={trip} pictures={pictures} bar={null} tools={tripTools} />)).toMatch(/Write about the day.*Edit the day/);
});

it('says how far down a trip and its days went, to be heard as well', () => {
  const page = (elevationLossMeters?: number | null) => shown(<TripView trip={{ ...trip, elevationLossMeters, days: [{ ...trip.days[0], elevationLossMeters }] }} pictures={pictures} bar={null} tools={null} />);
  const both = /<span role="img" aria-label="up">↑<\/span> 900 m<\/span> <span><span role="img" aria-label="down">↓<\/span> 1 080 m</g;
  expect(page(1080).match(both)).toHaveLength(2);
  for (const unknown of [page(null), page()]) expect([unknown.match(/<b>900 m<\/b><span>climb<\/span>/g)?.length, unknown.includes('↓')]).toEqual([2, false]);
});

it('draws no address of a small picture that has to be loaded first', () => {
  const page = shown(<TripView trip={trip} pictures={{ ...pictures, loadSmall: (address) => Promise.resolve(address) }} bar={null} tools={null} />);
  expect(page).toContain('class="trip-shot"');
  expect(page).not.toContain('p1-small.webp');
  // it is asked for near the screen already
  expect(page).not.toContain('loading=');
});

/** The photos of a page, the large one of its day or chapter first. */
const shots = (page: string) => [...page.matchAll(/<button[^>]*class="trip-shot.*?<\/button>/g)].map(([shot]) => /pictures\/(\w+)-/.exec(shot)![1]);

it('shows the main photo of a day first, and never the cover because it is the cover', () => {
  const [q, r] = ['p2', 'p3'].map((id) => ({ ...photo, id }));
  const first = (mainPhotoId?: string | null) => shots(shown(<TripView trip={{ ...trip, cover: q, days: [{ ...trip.days[0], photos: [photo, q, r], mainPhotoId }] }} pictures={pictures} bar={null} tools={null} />));
  expect([first(), first(null), first('p3'), first('gone')]).toEqual([['p1', 'p2', 'p3'], ['p1', 'p2', 'p3'], ['p3', 'p1', 'p2'], ['p1', 'p2', 'p3']]);
});

it('leaves every picture of a page until it comes near the screen', () => {
  const pages = [<TripView trip={trip} pictures={pictures} bar={null} tools={null} />, <TrailView trail={trail} pictures={pictures} bar={null} tools={null} />];
  const images = pages.flatMap((page) => shown(page).match(/<img[^>]*>/g) ?? []);
  expect(images.length).toBeGreaterThan(2);
  // before the address: a browser begins with it at once
  for (const image of images) expect(image).toMatch(/^<img loading="lazy" src=/);
});

it('shows the main photo of the first outing that has one as the large one of a stage', () => {
  const ids = (...mains: (string | null | undefined)[]) => {
    const outings = mains.map((mainPhotoId, i) => ({ ...trail.outings[0], photos: [1, 2].map((n) => ({ photo: { ...photo, id: `o${i}n${n}` }, stage: 1, alongMeters: null })), mainPhotoId }));
    return shots(shown(<TrailView trail={{ ...trail, cover: { id: 'o1n1' }, outings }} pictures={pictures} bar={null} tools={null} />))[0];
  };
  expect([ids(null, undefined), ids(null, 'o1n2'), ids('o0n2', 'o1n2'), ids('gone', 'o1n2')]).toEqual(['o0n1', 'o1n2', 'o0n2', 'o1n2']);
});

it('has nothing of the owner on a trail without tools', () => {
  const page = shown(<TrailView trail={trail} pictures={pictures} bar={<nav>Back</nav>} tools={null} foot={<p>The end</p>} />);
  expect(page).toContain('of 1 stamping point passed');
  expect(page).toContain('aria-label="Stamping points passed"');
  expect(page).toContain('First steps');
  expect(page).toContain('The end');
  expect(page).toContain('--trail:#4aa8ff');
  expect(shown(<TrailView trail={trail} pictures={pictures} bar={null} tools={null} color="#a48bff" />)).toContain('--trail:#a48bff');
  expect(page.replaceAll(/class="[^"]*"/g, '')).not.toMatch(OWNERS);
  const owners = shown(<TrailView trail={trail} pictures={pictures} bar={null} tools={trailTools} />);
  expect(owners).toMatch(/Is this part of it\?.*Edit the outing.*Not part of it/);
  expect(owners).toContain('of 1 stamp<');
});

const ride = { sport: 'cycling', name: 'To the top', startedAt: '2026-06-13T03:48:00Z', endedAt: '2026-06-13T17:12:00Z', durationSeconds: 33_600, distanceMeters: 187_000, route: [route], heights: [96, 110, 100, 1341] };
const oneDay: TripShown = {
  name: 'Up Kettle Hill in a Day', from: '2026-06-13', to: '2026-06-13', timeZone: 'Europe/Paris', text: 'And then up.', cover: photo, distanceMeters: 187_000, elevationGainMeters: 1480,
  days: [{
    number: 1, day: '2026-06-13', title: 'To the top', note: null, sport: 'cycling', distanceMeters: 187_000, durationSeconds: 33_600, elevationGainMeters: 1480, elevationLossMeters: 230, weather: null, towns: [{ name: 'Lower Whistle' }],
    summits: [{ name: 'Kettle Hill', elevationMeters: 1345, latitude: 45, longitude: 5.2 }], activities: [ride],
    photos: [{ ...photo, takenAt: '2026-06-13T05:20:00Z', alongMeters: 38_000 }, { ...photo, id: 'p2', takenAt: '2026-06-13T17:20:00Z', alongMeters: 187_000 }],
  }],
};
const withDay = (more: Partial<TripShown['days'][number]>): TripShown => ({ ...oneDay, days: [{ ...oneDay.days[0], ...more }] });
const oneDayPage = (trip: TripShown, tools: TripTools | null = null) => shown(<TripView trip={trip} pictures={pictures} bar={<nav>Back</nav>} tools={tools} foot={<p>The end</p>} />);
/** What can be read, without the signs around it. */
const words = (page: string) => page.replaceAll(/<[^>]*>/g, ' ').replaceAll(/\s+/g, ' ');

it('draws a trip of one day as a climb and by the clock, without a number for the day', () => {
  const page = oneDayPage(oneDay);
  expect(page).toContain('aria-label="Heights along the way: 96 m at the start, 1 345 m on Kettle Hill, 187 km in all"');
  expect(words(page)).toMatch(/Back Up Kettle Hill in a Day 13 June 2026 And then up\. 187 km 9h 20m riding .*1 town 1 summit/);
  expect(words(page)).toMatch(/05:48 Set off 07:20 after 38 km, at \d+ m 19:12 Arrived at the top, Kettle Hill 19:20 /);
  expect(words(page)).toContain('The end');
  expect(page).not.toMatch(/day 1\b|1 day|whole trip|trip-ribbon|trip-number/i);
  expect(page).not.toMatch(OWNERS);
  const owners = oneDayPage(oneDay, tripTools);
  expect(owners).toMatch(/Write about the day.*Set off.*<a href="\/activity">To the top<\/a>.*Edit the day/);
  expect(oneDayPage({ ...oneDay, to: '2026-06-14' })).toMatch(/Day 1.*1<\/span>/);
});

it('tells of a day what is known, and leaves out the rest', () => {
  const noTimes = oneDayPage({ ...oneDay, timeZone: undefined });
  expect(noTimes).not.toMatch(/<time|Set off|Arrived|after 38/);
  expect(shots(noTimes)).toEqual(['p1', 'p2']);
  expect(oneDayPage(withDay({ activities: [{ ...ride, endedAt: null }] }))).not.toContain('Arrived');
  const night = withDay({ activities: [{ ...ride, endedAt: '2026-06-14T00:18:00Z' }] });
  expect(words(oneDayPage(night))).toMatch(/02:18 Arrived at the top, Kettle Hill Sun 14 Jun /);
  const noHeights = oneDayPage(withDay({ activities: [{ ...ride, heights: [] }] }));
  expect(noHeights).not.toContain('trip-climb');
  expect(words(noHeights)).toMatch(/07:20 after 38 km 19:12 Arrived 19:20 /);
  const quiet = oneDayPage(withDay({ activities: [], photos: [], towns: [], summits: [], title: null, distanceMeters: 0, durationSeconds: 0, elevationGainMeters: 0, elevationLossMeters: null }));
  expect(quiet).not.toMatch(/trip-climb|trail-done|trail-facts|trip-clock|trip-places/);
  expect(quiet).toContain('<h2>The day</h2>');
});

it('names each of several activities of one day where it began', () => {
  const walk = { ...ride, sport: 'hiking', name: 'The last bit', startedAt: '2026-06-13T14:00:00Z', distanceMeters: 4_000, heights: [] };
  expect(words(oneDayPage(withDay({ activities: [ride, walk] })))).toMatch(/05:48 To the top 187 km .*16:00 The last bit 4\.0 km .*Arrived/);
  expect(oneDayPage(withDay({ activities: [ride, walk] }), tripTools).match(/href="\/activity"/g)).toHaveLength(2);
});

it('has a button for the whole window on a map, and none for all of it while all of it is shown', () => {
  for (const page of [<TripView trip={trip} pictures={pictures} bar={null} tools={null} />, <TrailView trail={trail} pictures={pictures} bar={null} tools={null} />].map(shown)) {
    expect(page).toMatch(/<dialog class="map-frame" role="group">.*aria-label="Full screen".*<\/dialog>/);
    expect(page).not.toMatch(/Whole tr/);
  }
});

it('tells what is planned on a trail only when it is given', () => {
  // also when what the page was loaded with knows of it
  const known = { ...trail, planned: [{ tripId: 't1', name: 'Over Kettle Hill', from: '2026-08-21', to: '2026-08-22', stages: [2] }] };
  expect(shown(<TrailView trail={known} pictures={pictures} bar={null} tools={null} />)).not.toMatch(/planned|Kettle Hill/i);
  const page = shown(<TrailView trail={known} pictures={pictures} bar={null} tools={trailTools} planned={{ stages: [2], part: <h2>What is planned</h2> }} />);
  expect(page).toMatch(/What is planned.*Is this part of it\?/);
  expect(page).toContain('aria-label="Stage 1, Place 1 – Place 2"');
  expect(page).toContain('aria-label="Stage 2, Place 2 – Place 3, planned"');
  expect(page).toContain('Place 2 – Place 3<small>Planned</small>');
});
