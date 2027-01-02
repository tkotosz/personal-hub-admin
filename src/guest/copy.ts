import type { OnSite } from '../site/api.ts';
import type { Trip, TripActivity, TripDay, TripPhoto } from '../trips/api.ts';

/** What the service `trips` gives a guest: the names of the owner's trip, without what is only the owner's. */
export type GuestTrip = Omit<Trip, 'id' | 'share' | 'cover' | 'days' | keyof OnSite> & { cover: GuestPhoto | null; days: GuestDay[] };
/** The small picture comes with it (WebP in Base64): a guest has no login for its address. */
type GuestPhoto = Omit<TripPhoto, 'thumbnailPath' | 'alongMeters'> & { thumbnail: string | null; hasClip: boolean; alongMeters?: number | null };
/** What only a trip of one day tells is left out on a longer one. */
type GuestActivity = Omit<TripActivity, 'id' | 'endedAt'> & { endedAt?: string | null };
type GuestDay = Omit<TripDay, 'startsAt' | 'endsAt' | 'ownTitle' | 'leftOut' | 'photoCount' | 'activities' | 'photos'> & { activities: GuestActivity[]; photos: GuestPhoto[] };

/** The trip at an address (`/trip/<address>`); null when it is not shared, or no longer. */
export async function loadShared(address: string): Promise<GuestTrip | null> {
  const answer = await fetch(`${address}/data`);
  if (answer.status === 404) return null;
  if (!answer.ok) throw new Error(String(answer.status));
  return (await answer.json()) as GuestTrip;
}

export async function loadPicture(address: string, name: string): Promise<Blob> {
  const answer = await fetch(`${address}/photos/${name}`);
  if (!answer.ok) throw new Error(String(answer.status));
  return answer.blob();
}
