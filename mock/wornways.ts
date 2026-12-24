// Invented activities for the video editor, each a loop near a city park, with a GPX file to read its track from.

const DAY = 24 * 3600_000;
const LOOPS = [
  { id: 'a1', name: 'Morning loop', sport: 'road_biking', daysAgo: 1, radiusMeters: 1100, metersPerSecond: 6.5 },
  { id: 'a2', name: 'Hill repeats', sport: 'running', daysAgo: 2, radiusMeters: 500, metersPerSecond: 3 },
  { id: 'a3', name: 'Valley walk', sport: 'hiking', daysAgo: 3, radiusMeters: 350, metersPerSecond: 1.3 },
  // recorded indoors: no route, so the editor never lists it
  { id: 'a4', name: 'Rainy day ride', sport: 'indoor_cycling', daysAgo: 4, radiusMeters: 0, metersPerSecond: 0 },
];
type Loop = (typeof LOOPS)[number];

const HOME = { latitude: 47.515, longitude: 19.08 };
const METERS_PER_DEGREE = 111_320;
const SECONDS_BETWEEN = 10;

/** 08:00 UTC, some days ago. */
const startOf = ({ daysAgo }: Loop) => Math.floor(Date.now() / DAY - daysAgo) * DAY + 8 * 3600_000;
const lengthOf = ({ radiusMeters }: Loop) => 2 * Math.PI * radiusMeters;

function at({ radiusMeters }: Loop, part: number) {
  const angle = part * 2 * Math.PI;
  return {
    latitude: HOME.latitude + (radiusMeters * Math.sin(angle)) / METERS_PER_DEGREE,
    longitude: HOME.longitude + (radiusMeters * (1 - Math.cos(angle))) / (METERS_PER_DEGREE * Math.cos((HOME.latitude * Math.PI) / 180)),
  };
}

export const editorActivities = () =>
  LOOPS.map((loop) => ({
    id: loop.id,
    name: loop.name,
    sport: loop.sport,
    startedAt: new Date(startOf(loop)).toISOString(),
    distanceMeters: lengthOf(loop) || 20_000,
    filePath: `activities/${loop.id}/recorded.gpx`,
    ends: loop.radiusMeters === 0 ? null : { start: at(loop, 0), end: at(loop, 1) },
  }));

/** The file at an activity's address, or null when it is not one of an activity. */
export function trackFile(address: string): string | null {
  const loop = LOOPS.find(({ id }) => address === `/files/activities/${id}/recorded.gpx`);
  if (loop === undefined) return null;
  const steps = Math.round(lengthOf(loop) / loop.metersPerSecond / SECONDS_BETWEEN);
  const points = Array.from({ length: steps + 1 }, (_, i) => {
    const { latitude, longitude } = at(loop, i / steps);
    const time = new Date(startOf(loop) + i * SECONDS_BETWEEN * 1000).toISOString();
    return `<trkpt lat="${latitude.toFixed(6)}" lon="${longitude.toFixed(6)}"><ele>${(120 + 20 * Math.sin((i / steps) * Math.PI)).toFixed(1)}</ele><time>${time}</time></trkpt>`;
  });
  return `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="mock" xmlns="http://www.topografix.com/GPX/1/1"><trk><name>${loop.name}</name><trkseg>${points.join('')}</trkseg></trk></gpx>`;
}
