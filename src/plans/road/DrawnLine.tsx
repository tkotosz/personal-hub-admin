import { decoded } from '@tkotosz/adventure-kit/map';

const WIDTH = 400;

/** The way of the day as a drawing, in place of a map. `line` is encoded. */
export function DrawnLine({ line }: { line: string }) {
  const places = decoded(line);
  const [longitudes, latitudes] = [places.map(([longitude]) => longitude), places.map(([, latitude]) => latitude)];
  const [west, east, south, north] = [Math.min(...longitudes), Math.max(...longitudes), Math.min(...latitudes), Math.max(...latitudes)];
  // a degree of longitude is shorter the further north
  const narrow = Math.cos((south * Math.PI) / 180);
  const scale = WIDTH / Math.max((east - west) * narrow, (north - south) * 0.9, 1e-6);
  return (
    <svg className="drawn" viewBox={`-24 -24 ${(east - west) * narrow * scale + 48} ${(north - south) * scale + 48}`} role="img" aria-label="The line of the day">
      <path d={`M${places.map(([longitude, latitude]) => `${((longitude - west) * narrow * scale).toFixed(1)} ${((north - latitude) * scale).toFixed(1)}`).join('L')}`} stroke="var(--c)" strokeWidth="3" />
    </svg>
  );
}
