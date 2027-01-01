import type { Coordinate } from '@tkotosz/adventure-kit/map';
import type { PlanPoint, PlanPointKind, PlanSight } from '../api.ts';

/** What is along the way and what there is to see, as one list: pure, so unit-tested. */

export type Place = Pick<PlanPoint, 'name' | 'offMeters' | 'opening' | 'note' | 'url'> & Pick<PlanSight, 'where' | 'text'> & {
  /** Where it is on the page. */
  id: string;
  /** A sight that is a point, too, has both: it is shown as long as one of them is. */
  kinds: PlanPointKind[];
  /** Null: not on the way. */
  alongMeters: number | null;
  at: Coordinate | null;
  isSight: boolean;
  picture: string | null;
};
export type Along = { onTheWay: Place[]; elsewhere: Place[] };

/** Nearer to each other than this a sight and a point for sights are the same place. */
const SAME_PLACE = 60;
const FOR_SIGHTS: PlanPointKind[] = ['SIGHT', 'VIEW'];
const DEGREE = 111_195;

/** Infinite for a sight nobody knows the place of. */
function metersTo(point: PlanPoint, { latitude, longitude }: PlanSight): number {
  if (latitude === null || longitude === null) return Infinity;
  return Math.hypot((point.latitude - latitude) * DEGREE, (point.longitude - longitude) * DEGREE * Math.cos((latitude * Math.PI) / 180));
}
const plain = (name: string) => name.trim().toLowerCase();
const isNamedAs = (point: PlanPoint, sight: PlanSight) => plain(point.name) === plain(sight.name);
const isBeside = (point: PlanPoint, sight: PlanSight) => FOR_SIGHTS.includes(point.kind) && metersTo(point, sight) <= SAME_PLACE;

/** The point each sight is the same place as. By the names first: a neighbor must not take the point of another sight. */
function pointsOf(points: PlanPoint[], sights: PlanSight[]): Map<PlanSight, PlanPoint> {
  const found = new Map<PlanSight, PlanPoint>();
  const taken = new Set<PlanPoint>();
  for (const isSame of [isNamedAs, isBeside]) {
    for (const sight of sights.filter((one) => !found.has(one))) {
      const [point] = points.filter((one) => !taken.has(one) && isSame(one, sight)).sort((a, b) => metersTo(a, sight) - metersTo(b, sight) || 0);
      if (point === undefined) continue;
      found.set(sight, point);
      taken.add(point);
    }
  }
  return found;
}

const ofPoint = ({ kind, latitude, longitude, ...point }: PlanPoint): Omit<Place, 'id'> => ({ ...point, kinds: [kind], at: [longitude, latitude], where: null, text: null, picture: null, isSight: false });
const ofSight = ({ name, where, text, url, latitude, longitude, alongMeters, offMeters, picture }: PlanSight, point: PlanPoint | undefined): Omit<Place, 'id'> => ({
  name, where, text, picture: picture ?? null, isSight: true,
  kinds: ['SIGHT', ...(point === undefined || point.kind === 'SIGHT' ? [] : [point.kind])],
  url: url ?? point?.url ?? null,
  alongMeters: alongMeters ?? point?.alongMeters ?? null,
  offMeters: offMeters ?? point?.offMeters ?? null,
  opening: point?.opening ?? null,
  note: point?.note ?? null,
  at: latitude !== null && longitude !== null ? [longitude, latitude] : point === undefined ? null : [point.longitude, point.latitude],
});

/** The points and sights of a day in the order of the way, a sight that is a point, too, once. Then the sights that are not on the way. */
export function alongTheWay(points: PlanPoint[], sights: PlanSight[]): Along {
  const same = pointsOf(points, sights);
  const isSight = new Set(same.values());
  const places = [...points.filter((point) => !isSight.has(point)).map(ofPoint), ...sights.map((sight) => ofSight(sight, same.get(sight)))];
  const inOrder = [...places.filter((place) => place.alongMeters !== null).sort((a, b) => a.alongMeters! - b.alongMeters!), ...places.filter((place) => place.alongMeters === null)].map((place, i) => ({ ...place, id: `plan-place-${i}` }));
  return { onTheWay: inOrder.filter(({ alongMeters }) => alongMeters !== null), elsewhere: inOrder.filter(({ alongMeters }) => alongMeters === null) };
}

/** The kinds of a place that are shown; none: it is hidden, in the list and on the map. */
export const shownKinds = ({ kinds }: Place, hidden: ReadonlySet<PlanPointKind>): PlanPointKind[] => kinds.filter((kind) => !hidden.has(kind));
