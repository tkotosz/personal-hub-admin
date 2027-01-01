import { decoded, type Coordinate } from '@tkotosz/adventure-kit/map';
import type { RoadDay } from './choices.ts';

const WIDTH = 400;

/** The ways of the days as a drawing, in place of a map: one day of them, or all, each with its date. */
export function DrawnLine({ days, label }: { days: RoadDay[]; label: string }) {
  const lines = days.flatMap((day) => (day.route === null || day.route.line === '' ? [] : [{ day, places: decoded(day.route.line) }]));
  if (lines.length === 0) return null;
  const all = lines.flatMap(({ places }) => places);
  const [longitudes, latitudes] = [all.map(([longitude]) => longitude), all.map(([, latitude]) => latitude)];
  const [west, east, south, north] = [longitudes.reduce((a, b) => Math.min(a, b)), longitudes.reduce((a, b) => Math.max(a, b)), latitudes.reduce((a, b) => Math.min(a, b)), latitudes.reduce((a, b) => Math.max(a, b))];
  // a degree of longitude is shorter the further north
  const narrow = Math.cos((south * Math.PI) / 180);
  const scale = WIDTH / Math.max((east - west) * narrow, (north - south) * 0.9, 1e-6);
  const at = ([longitude, latitude]: Coordinate) => [((longitude - west) * narrow * scale).toFixed(1), ((north - latitude) * scale).toFixed(1)];
  return (
    <svg className="drawn" viewBox={`-24 -24 ${(east - west) * narrow * scale + 48} ${(north - south) * scale + 48}`} role="img" aria-label={label}>
      {lines.map(({ day, places }, i) => (
        <path key={day.number} d={`M${places.map((place) => at(place).join(' ')).join('L')}`} stroke={i % 2 === 0 ? 'var(--c)' : 'color-mix(in srgb, var(--c) 62%, #000)'} strokeWidth="3" />
      ))}
      {lines.length > 1 &&
        lines.map(({ day, places }) => {
          const [x, y] = at(places[places.length >> 1]);
          return (
            <text key={day.number} x={Number(x) + 7} y={Number(y) - 5}>
              {Number(day.day.slice(8))}
            </text>
          );
        })}
    </svg>
  );
}
