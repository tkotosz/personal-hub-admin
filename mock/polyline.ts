import { encoded as encodedLine } from '@tkotosz/adventure-kit/map';

export type Place = { latitude: number; longitude: number };

/** As the services encode a route or a border. */
export const encoded = (places: Place[]): string => encodedLine(places.map((p) => [p.longitude, p.latitude]));
