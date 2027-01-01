import { percent, stagesText } from '@tkotosz/adventure-kit/words';
import type { Candidate, Done, Trail } from './api.ts';

/** What only the owner's page of a trail says, and what an answer makes of the trail: pure, so unit-tested. */

/** `98% of it on the trail, stages 2 and 3` */
export const aboutCandidate = ({ share, stages }: Candidate): string => `${percent(share, 1)} of it on the trail, ${stagesText(stages).toLowerCase()}`;

/** The trail with what an answer about an activity changed. */
export function withDone(trail: Trail, { stages, stamps, ...rest }: Done): Trail {
  const byNumber = new Map(stages.map((s) => [s.number, s]));
  return { ...trail, ...rest, stages: trail.stages.map((s) => ({ ...s, ...byNumber.get(s.number) })), stamps: trail.stamps.map((s, i) => ({ ...s, ...stamps[i] })) };
}

/** The trail with another main photo of an outing, or none. */
export const withMainPhoto = (trail: Trail, activityId: string, mainPhotoId: string | null): Trail =>
  ({ ...trail, outings: trail.outings.map((o) => (o.activity.id === activityId ? { ...o, mainPhotoId } : o)) });

/** The photos the page shows now, by id. */
export const photosShown = ({ outings }: Pick<Trail, 'outings'>): string[] => outings.flatMap((outing) => outing.photos.map(({ photo }) => photo.id));
