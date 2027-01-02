import { webAddress, WithLinks } from '@tkotosz/adventure-kit/ui';
import { referenceLabel } from '../ideas/spots.ts';
import type { LakeSpot } from './api.ts';

/** What the owner noted about going to a lake, and where they saw it: of one still to ride. */
export function SpotNotes({ spot }: { spot: LakeSpot | null }) {
  const links = (spot?.references ?? []).filter(({ url }) => webAddress(url) !== null);
  if (spot === null || (spot.note === null && links.length === 0)) return null;
  return (
    <div className="spot-notes">
      {spot.note !== null && <p className="prose"><WithLinks text={spot.note} /></p>}
      {links.map((one) => (
        <a key={one.id} href={webAddress(one.url)!} target="_blank" rel="noopener noreferrer">
          {referenceLabel(one)}&nbsp;↗
        </a>
      ))}
    </div>
  );
}
