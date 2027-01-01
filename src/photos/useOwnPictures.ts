import { useRef } from 'react';
import { SessionExpired } from '../api.ts';
import { downloadFile } from '../files/api.ts';
import { usePictures } from '../ui/pictures.ts';
import { loadThumbnail } from './api.ts';
import { loadOriginal } from './original.ts';
import { loadVideo } from './video.ts';

/** How long a login that ended while the phone slept takes to be renewed, in milliseconds. */
const RENEWED = 3000;

/** The pictures of the owner's photos, for everything that draws them on the owner's pages. */
export function useOwnPictures(token: string) {
  const current = useRef(token);
  current.current = token;
  const loadSmall = async (path: string): Promise<Blob> => {
    try {
      return await loadThumbnail(token, path);
    } catch (e) {
      if (!(e instanceof SessionExpired)) throw e;
      // else what is scrolled to right after the phone wakes up would stay empty
      await new Promise((resolve) => setTimeout(resolve, RENEWED));
      if (current.current === token) throw e;
      return loadThumbnail(current.current, path);
    }
  };
  return usePictures((fileId) => downloadFile(token, fileId), {
    loadSmall,
    loadOriginal: (photoId, signal) => loadOriginal(token, photoId, signal),
    clipOf: (photoId, ...how) => loadVideo(token, photoId, ...how),
  });
}
