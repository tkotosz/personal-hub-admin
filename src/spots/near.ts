import { count } from '@tkotosz/adventure-kit/words';
import type { Near, Spot, SpotRoute } from './api.ts';

/** What is near a spot, in words: without React, so unit-tested. */

/** Lines this near to each other meet: they are kept to 10 meters, and roads have two sides. */
const MEETING_METERS = 100;

/** 340 → `300 m`, 3 420 → `3.4 km`, 12 345 → `12 km`; one that is not exact without the decimal it can't know. */
export function distance(meters: number, isExact = true): string {
  const hundreds = Math.max(1, Math.round(meters / 100));
  if (hundreds < 10) return `${hundreds}00 m`;
  return `${hundreds < 100 && isExact ? hundreds / 10 : count(meters / 1000)} km`;
}

/** `34 km`; a line that is not exact cuts every corner. */
export const lengthText = ({ isExact, meters }: Pick<SpotRoute, 'isExact' | 'meters'>): string => (isExact ? distance(meters) : `over ${distance(meters, false)}`);

/** Where along a route something is: at one of its ends, or at a kilometer. */
type Along = 'start' | 'end' | { km: string };

function along(meters: number | null, route: SpotRoute | null): Along | null {
  if (meters === null || route === null) return null;
  // of a short route not everything is its start and its end
  const edge = Math.min(Math.max(2000, route.meters * 0.03), route.meters / 4);
  if (meters <= edge) return 'start';
  return meters >= route.meters - edge ? 'end' : { km: `km ${count(Math.max(1, meters / 1000))}` };
}

type Lines = { route: SpotRoute | null };

/**
 * How the other spot lies to this one, in a sentence: `12 km away, near the end of this route`, `Crosses it at km 120`,
 * `Its start is 3 km from here`. A number says "about" when one of the two lines is not exact.
 */
export function nearText({ meters, alongMeters, alongSpotMeters }: Omit<Near, 'id'>, own: Lines, other: Lines): string {
  const isExact = [own, other].every(({ route }) => route?.isExact !== false);
  const about = isExact ? '' : 'about ';
  const [here, there] = [along(alongMeters, own.route), along(alongSpotMeters, other.route)];
  const at = (where: Along) => (typeof where === 'object' ? `at ${about}${where.km}` : `near the ${where} of this route`);
  const isAtItsEnd = there === 'start' || there === 'end';

  if (meters < MEETING_METERS) {
    if (here === null) {
      if (there === null) return 'In the same place';
      return isAtItsEnd ? `${there === 'start' ? 'Starts' : 'Ends'} here` : `Goes through here, at ${about}its ${there.km}`;
    }
    if (there === null) return typeof here === 'object' ? `On this route, ${at(here)}` : `On this route, near its ${here}`;
    if (isAtItsEnd) return `${there === 'start' ? 'Starts' : 'Ends'} ${typeof here === 'object' ? 'on it, ' : ''}${at(here)}`;
    return typeof here === 'object' ? `Crosses it ${at(here)}` : `Crosses ${at(here)}`;
  }
  const away = `${about}${distance(meters, isExact)}`;
  const beside = here === null ? null : typeof here === 'object' ? `near ${here.km} of this route` : at(here);
  if (isAtItsEnd) return `Its ${there} is ${away} ${beside === null ? 'from here' : `away, ${beside}`}`;
  const sentence = [`${away} away`, beside ?? (there === null ? null : `near its ${there.km}`)].filter((part) => part !== null).join(', ');
  return sentence.charAt(0).toUpperCase() + sentence.slice(1);
}

/** A spot near another one, and how it lies to it. */
export type Neighbor = { spot: Spot; text: string };

/** What the service found near the spot, in its order; one that was saved since the page read them is left out. */
export function neighborsOf(spot: Spot, near: Near[], spots: Spot[]): Neighbor[] {
  const byId = new Map(spots.map((s) => [s.id, s]));
  return near.flatMap((n) => {
    const other = byId.get(n.id);
    return other === undefined ? [] : [{ spot: other, text: nearText(n, spot, other) }];
  });
}
