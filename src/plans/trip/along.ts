import type { Coordinate } from '@tkotosz/adventure-kit/map';
import type { PlanPoint, PlanPointKind, PlanSight } from '../api.ts';

/** What is along the way and what there is to see, as one list: pure, so unit-tested. */

export type Place = Pick<PlanPoint, 'name' | 'offMeters' | 'opening' | 'note' | 'url'> & Pick<PlanSight, 'where' | 'text'> & {
  /** Where it is on the page. */
  id: string;
  /** A sight that is a point, too, has both. */
  kinds: PlanPointKind[];
  /** Null: not on the way. */
  alongMeters: number | null;
  at: Coordinate | null;
  isSight: boolean;
  picture: string | null;
  /** The point a sight is, too: it stands there while the sights are hidden. */
  point: Omit<Place, 'id'> | null;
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

const ofPoint = ({ kind, latitude, longitude, ...point }: PlanPoint): Omit<Place, 'id'> => ({ ...point, kinds: [kind], at: [longitude, latitude], where: null, text: null, picture: null, isSight: false, point: null });
const ofSight = ({ name, where, text, url, latitude, longitude, alongMeters, offMeters, picture }: PlanSight, point: PlanPoint | undefined): Omit<Place, 'id'> => ({
  name, where, text, picture: picture ?? null, isSight: true,
  point: point === undefined ? null : ofPoint(point),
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
  const withId = (place: Omit<Place, 'id'>, i: number): Place => ({ ...place, id: `plan-place-${i}` });
  const onTheWay = inOrder(places.filter(({ alongMeters }) => alongMeters !== null)).map(withId);
  return { onTheWay, elsewhere: places.filter(({ alongMeters }) => alongMeters === null).map((place, i) => withId(place, onTheWay.length + i)) };
}
const inOrder = <T extends { alongMeters: number | null }>(places: T[]): T[] => [...places].sort((a, b) => a.alongMeters! - b.alongMeters!);

/** What the list and the map show while some kinds are hidden. Without the sights, one that is a point, too, is only that point. */
export function withoutKinds({ onTheWay, elsewhere }: Along, hidden: ReadonlySet<PlanPointKind>): Along {
  const shown = (places: Place[]) =>
    places.flatMap((place): Place[] => {
      const kinds = place.kinds.filter((kind) => !hidden.has(kind));
      if (kinds.length === 0) return [];
      return [place.point !== null && hidden.has('SIGHT') ? { ...place.point, id: place.id } : { ...place, kinds }];
    });
  return { onTheWay: inOrder(shown(onTheWay)), elsewhere: shown(elsewhere) };
}
