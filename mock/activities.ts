import { editorActivities } from './wornways.ts';

// Invented activities for the list, its filters and the map of the routes: a year and a half of them, from two
// places, one trip, and a game's roads. The first few are the video editor's.

const DAY = 24 * 3600_000;
const METERS_PER_DEGREE = 111_320;

type Place = { latitude: number; longitude: number };
type Kind = { sport: string; name: string; from: Place; kilometers: number; metersPerSecond: number };

const TOWN = { latitude: 47.52, longitude: 19.09 };
const LAKE = { latitude: 46.95, longitude: 17.89 };
const TRIP = { latitude: 57.32, longitude: -4.44 };
const GAME = { latitude: -11.64, longitude: 166.95 };
const KINDS: Kind[] = [
  { sport: 'road_biking', name: 'Out and around', from: TOWN, kilometers: 48, metersPerSecond: 7 },
  { sport: 'running', name: 'Evening run', from: TOWN, kilometers: 8, metersPerSecond: 2.9 },
  { sport: 'virtual_ride', name: 'Island laps', from: GAME, kilometers: 30, metersPerSecond: 8.5 },
  { sport: 'road_biking', name: 'By the lake', from: LAKE, kilometers: 72, metersPerSecond: 7.4 },
  { sport: 'hiking', name: 'Up the hill', from: LAKE, kilometers: 12, metersPerSecond: 1.2 },
  { sport: 'gravel_cycling', name: 'Forest roads', from: TOWN, kilometers: 35, metersPerSecond: 5.5 },
  { sport: 'indoor_cycling', name: 'On the trainer', from: TOWN, kilometers: 20, metersPerSecond: 8 },
  { sport: 'hiking', name: 'Around the mountain lake', from: TRIP, kilometers: 9, metersPerSecond: 1.1 },
];

/** A closed loop that starts at the place, wobbly, and different each time. */
function loop(from: Place, kilometers: number, turn: number): Place[] {
  const radius = (kilometers * 1000) / (2 * Math.PI) / METERS_PER_DEGREE;
  const across = Math.cos((from.latitude * Math.PI) / 180);
  return Array.from({ length: 81 }, (_, i) => {
    const angle = (i / 80) * 2 * Math.PI;
    const wobble = 1 + 0.12 * Math.sin(5 * angle);
    const x = radius * (1 - Math.cos(angle)) * wobble;
    const y = radius * Math.sin(angle) * wobble;
    return { latitude: from.latitude + x * Math.sin(turn) + y * Math.cos(turn), longitude: from.longitude + (x * Math.cos(turn) - y * Math.sin(turn)) / across };
  });
}

/** As the service encodes a route: precision 5, latitude first. */
function encoded(places: Place[]): string {
  let [text, latitude, longitude] = ['', 0, 0];
  const add = (difference: number) => {
    let value = difference < 0 ? ~(difference << 1) : difference << 1;
    while (value >= 0x20) {
      text += String.fromCharCode((0x20 | (value & 0x1f)) + 63);
      value >>= 5;
    }
    text += String.fromCharCode(value + 63);
  };
  for (const place of places) {
    const [lat, lon] = [Math.round(place.latitude * 1e5), Math.round(place.longitude * 1e5)];
    add(lat - latitude);
    add(lon - longitude);
    [latitude, longitude] = [lat, lon];
  }
  return text;
}

/** Every activity, newest first. */
export function activityOverview() {
  const today = Math.floor(Date.now() / DAY) * DAY;
  const editors = editorActivities().map((a) => {
    const route = a.ends === null ? [] : loop(a.ends.start, a.distanceMeters / 1000, 0);
    return { ...a, durationSeconds: 3000, elevationGainMeters: 120, route: route.length === 0 ? [] : [encoded(route)] };
  });
  const others = Array.from({ length: 64 }, (_, i) => {
    const kind = KINDS[i % KINDS.length];
    const kilometers = kind.kilometers * (0.8 + ((i * 7) % 10) / 20);
    const route = kind.sport === 'indoor_cycling' ? [] : loop(kind.from, kilometers, i * 0.9);
    return {
      id: `m${i + 1}`,
      name: kind.name,
      sport: kind.sport,
      startedAt: new Date(today - (6 + i * 8) * DAY + 9 * 3600_000).toISOString(),
      durationSeconds: Math.round((kilometers * 1000) / kind.metersPerSecond),
      distanceMeters: Math.round(kilometers * 1000),
      elevationGainMeters: Math.round(kilometers * 9),
      ends: route.length === 0 ? null : { start: route[0], end: route[80] },
      route: route.length === 0 ? [] : [encoded(route)],
    };
  });
  return [...editors, ...others];
}
