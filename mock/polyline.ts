import { encoded as encodedLine } from '../src/activities/polyline.ts';

export type Place = { latitude: number; longitude: number };

/** As the services encode a route or a border. */
export const encoded = (places: Place[]): string => encodedLine(places.map((p) => [p.longitude, p.latitude]));
