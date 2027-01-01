import { Picture, PicturesFrom } from '@tkotosz/adventure-kit/ui';
import { useMemo } from 'react';
import { SessionExpired } from '../api.ts';
import { downloadFile } from '../files/api.ts';
import { Pill } from '../ui/parts.tsx';
import { usePictures } from '../ui/pictures.ts';
import './site.css';

/** The photos of an item, each loaded once. */
export const usePhotos = (token: string, onSessionExpired: () => void) =>
  usePictures(async (fileId) => {
    try {
      return await downloadFile(token, fileId);
    } catch (e) {
      if (e instanceof SessionExpired) onSessionExpired();
      throw e;
    }
  });

/** One of an item's photos, small, beside its name: what visitors will see is not chosen by the name of a file. */
export function SmallPhoto({ fileId, pictures }: { fileId: string; pictures: ReturnType<typeof usePhotos> }) {
  const photo = useMemo(() => ({ id: fileId, thumbnail: null, large: { id: fileId } }), [fileId]);
  return (
    <span className="site-photo">
      <PicturesFrom pictures={pictures}>
        <Picture photo={photo} alt="" isLarge />
      </PicturesFrom>
    </span>
  );
}

/** Whether a photo of an item is the one chosen for the owner's site, and the choice. It may be in no kit there, so it is not said to be on the site. */
export function PhotoChoice({ name, isChosen, busy, onChoose }: { name: string; isChosen: boolean; busy: boolean; onChoose: (isChosen: boolean) => void }) {
  return (
    <div className="site-choice">
      {isChosen && <Pill tone="ok">Chosen for my site</Pill>}
      <button type="button" className="btn small" aria-label={isChosen ? `Don’t show it: ${name}` : `Show this one on my site: ${name}`} disabled={busy} onClick={() => onChoose(!isChosen)}>
        {isChosen ? 'Don’t show it' : 'Show this one on my site'}
      </button>
    </div>
  );
}
