import { percent, stagesText } from '@tkotosz/adventure-kit/words';
import type { Candidate, Done, MainPhotos, Trail } from './api.ts';

/** What only the owner's page of a trail says, and what an answer makes of the trail: pure, so unit-tested. */

/** `98% of it on the trail, stages 2 and 3` */
export const aboutCandidate = ({ share, stages }: Candidate): string => `${percent(share, 1)} of it on the trail, ${stagesText(stages).toLowerCase()}`;

/** The trail with what an answer about an activity changed. */
export function withDone(trail: Trail, { stages, stamps, ...rest }: Done): Trail {
  const byNumber = new Map(stages.map((s) => [s.number, s]));
  return { ...trail, ...rest, stages: trail.stages.map((s) => ({ ...s, ...byNumber.get(s.number) })), stamps: trail.stamps.map((s, i) => ({ ...s, ...stamps[i] })) };
}

/** The trail with the main photos its outings have now. */
export function withMainPhotos(trail: Trail, { outings }: MainPhotos): Trail {
  const byActivity = new Map(outings.map((o) => [o.activity.id, o.mainPhotoId]));
  return { ...trail, outings: trail.outings.map((o) => ({ ...o, mainPhotoId: byActivity.get(o.activity.id) ?? null })) };
}

/** The photos the page shows now, by id. */
export const photosShown = ({ outings }: Pick<Trail, 'outings'>): string[] => outings.flatMap((outing) => outing.photos.map(({ photo }) => photo.id));
