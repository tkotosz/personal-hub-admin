import type { PlanDay, PlanOtherWay, PlanPictures, PlanRoute, PlanSight, PlanTodo, PlanVersion, TripPlan, TripPlanHead } from '../plans/api.ts';
import { inOrder } from '../plans/shape.ts';
import { save, saveLine, type Download } from '../plans/trip/files.ts';
import type { OnSite } from '../site/api.ts';
import type { AdventureState } from '../trails/api.ts';
import type { Trip, TripActivity, TripDay, TripPhoto } from '../trips/api.ts';

/**
 * What the service `trips` gives a guest: the names of the owner's trip, without what is only the owner's. `plan`: what is planned for it,
 * until it is over and something was done on it.
 */
export type GuestTrip = Omit<Trip, 'id' | 'share' | 'cover' | 'days' | keyof OnSite> & { cover: GuestPhoto | null; days: GuestDay[]; plan: GuestPlan | null };
/** The small picture comes with it (WebP in Base64): a guest has no login for its address. */
type GuestPhoto = Omit<TripPhoto, 'thumbnailPath' | 'alongMeters'> & { thumbnail: string | null; hasClip: boolean; alongMeters?: number | null };
/** What only a trip of one day tells is left out on a longer one. */
type GuestActivity = Omit<TripActivity, 'id' | 'endedAt'> & { endedAt?: string | null };
type GuestDay = Omit<TripDay, 'startsAt' | 'endsAt' | 'ownTitle' | 'leftOut' | 'photoCount' | 'activities' | 'photos'> & { activities: GuestActivity[]; photos: GuestPhoto[] };

/** `file`: its name at the address, always a GPX file. */
export type GuestPlan = Pick<TripPlanHead, 'summary' | 'color' | 'sleep' | 'people' | 'areDatesSettled' | 'stages' | 'tickets' | 'weather' | 'files'> & {
  state: AdventureState;
  distanceMeters: number;
  climbMeters: number;
  rideDayCount: number;
  /** The name of the one it is an outing on. */
  trail: string | null;
  todos: Omit<PlanTodo, 'id'>[];
  days: GuestPlanDay[];
};
type GuestPlanDay = Omit<PlanDay, 'version' | 'drives' | 'sights' | 'route' | 'versions' | 'otherWays'> & {
  isPlanned: boolean;
  route: PlanRoute | null;
  versions: PlanVersion[];
  otherWays: PlanOtherWay[];
  drives: Omit<PlanDay['drives'][number], 'line'>[];
  sights: Omit<PlanSight, 'picture'>[];
};

/** The plan as the owner's page draws it. What a guest is not told is empty, as if there was none. */
export function planOf({ name, from, to, timeZone, plan }: GuestTrip): TripPlan | null {
  if (plan === null) return null;
  const { state, distanceMeters, climbMeters, rideDayCount, trail, todos, days, ...told } = plan;
  const head: TripPlanHead = {
    ...told, trail: trail === null ? null : { id: '', name: trail }, todos: todos.map((todo, i) => ({ ...todo, id: String(i) })),
    otherDates: [], daysOff: [], areDaysOffApproved: false, daysOffNote: null, workDays: [], leftBehind: [], isOnSite: false,
  };
  return inOrder({
    trip: { id: '', name, from, to, state, plan: head, rideDayCount, distanceMeters, climbMeters, outline: [] },
    timeZone, head,
    days: days.map(({ isPlanned, drives, ...day }) => ({ ...day, version: isPlanned ? 1 : 0, drives: drives.map((drive) => ({ ...drive, line: '' })) })),
  });
}

/** The trip at an address (`/trip/<address>`); null when it is not shared, or no longer. */
export async function loadShared(address: string): Promise<GuestTrip | null> {
  const answer = await fetch(`${address}/data`);
  if (answer.status === 404) return null;
  if (!answer.ok) throw new Error(String(answer.status));
  return (await answer.json()) as GuestTrip;
}

/** The pictures of the sights of its plan: most of it, so they come after the page. */
export async function loadSights(address: string): Promise<PlanPictures> {
  const answer = await fetch(`${address}/sights`);
  if (!answer.ok) throw new Error(String(answer.status));
  return (await answer.json()) as PlanPictures;
}

/** A file of the plan; one of the whole trip has a title, which may have no ending. */
export async function saveShared(address: string, download: Download): Promise<void> {
  const { name, file } = download;
  if (file === null) return saveLine(download);
  save(await loadBytes(`${address}/files/${file.id}`), /\.gpx$/i.test(name) ? name : `${name}.gpx`);
}

export const loadPicture = (address: string, name: string): Promise<Blob> => loadBytes(`${address}/photos/${name}`);

async function loadBytes(at: string): Promise<Blob> {
  const answer = await fetch(at);
  if (!answer.ok) throw new Error(String(answer.status));
  return answer.blob();
}
