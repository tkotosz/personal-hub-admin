import type { Trip, TripActivity, TripDay } from '../trips/api.ts';

/** What the service `trips` gives a guest: the names of the owner's trip, without what is only the owner's. */
export type GuestTrip = Omit<Trip, 'id' | 'share' | 'days'> & { days: GuestDay[] };
type GuestDay = Omit<TripDay, 'startsAt' | 'endsAt' | 'ownTitle' | 'leftOut' | 'photoCount' | 'activities'> & { activities: Omit<TripActivity, 'id'>[] };

/** The guest's trip as the page draws one. */
export const asTrip = (copy: GuestTrip): Trip => ({
  ...copy,
  id: '',
  share: null,
  days: copy.days.map((day) => ({
    ...day,
    startsAt: '',
    endsAt: '',
    ownTitle: null,
    leftOut: [],
    photoCount: day.photos.length,
    activities: day.activities.map((activity, i) => ({ ...activity, id: `${day.number}.${i}` })),
  })),
});

/** The trip at an address (`/trip/<address>`); null when it is not shared, or no longer. */
export async function loadShared(address: string): Promise<Trip | null> {
  const answer = await fetch(`${address}/data`);
  if (answer.status === 404) return null;
  if (!answer.ok) throw new Error(String(answer.status));
  return asTrip((await answer.json()) as GuestTrip);
}

export async function loadPicture(address: string, name: string): Promise<Blob> {
  const answer = await fetch(`${address}/photos/${name}`);
  if (!answer.ok) throw new Error(String(answer.status));
  return answer.blob();
}
