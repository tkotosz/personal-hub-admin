import type { LoadVideo, Pictures } from '@tkotosz/adventure-kit/ui';
import { useEffect, useMemo, useRef } from 'react';

/** Pictures as the hub's services give them: the small one in Base64, the large one a file, null until it is made. */
type HubPictures = { thumbnail: string | null; large: { id: string } | null; id?: string; isVideo?: boolean };

/**
 * The hub's pictures for the views: a large one is loaded with `load`, once, and kept while the page is open. The owner's own pages
 * give `loadOriginal` too, and their viewer shows the photo itself: it tells where it was taken, so nobody else gets it. It is
 * megabytes, so it is loaded for the one that is looked at and let go with it. With `clipOf` videos play.
 */
export function usePictures(load: (fileId: string) => Promise<Blob>, loadOriginal?: (photoId: string, signal: AbortSignal) => Promise<Blob>, clipOf?: (photoId: string, ...how: Parameters<LoadVideo>) => ReturnType<LoadVideo>): Pictures<HubPictures> {
  const asked = useRef(new Map<string, Promise<string>>());
  const loading = useRef({ load, loadOriginal, clipOf });
  loading.current = { load, loadOriginal, clipOf };
  useEffect(() => {
    const all = asked.current;
    return () => {
      for (const address of all.values()) void address.then((one) => URL.revokeObjectURL(one), () => undefined);
      all.clear();
    };
  }, []);
  const hasOriginals = loadOriginal !== undefined;
  const hasClips = clipOf !== undefined;
  return useMemo(() => {
    return {
      small: ({ thumbnail }) => (thumbnail === null ? undefined : `data:image/webp;base64,${thumbnail}`),
      large: ({ large }) => {
        if (large === null) return null;
        const known = asked.current.get(large.id);
        if (known !== undefined) return known;
        const address = loading.current.load(large.id).then((bytes) => URL.createObjectURL(bytes));
        asked.current.set(large.id, address);
        // one that failed is asked for again the next time it is needed
        address.catch(() => asked.current.delete(large.id));
        return address;
      },
      whole: ({ id, isVideo }, signal) => {
        if (!hasOriginals || id === undefined || isVideo === true) return null;
        const address = drawn(loading.current.loadOriginal!(id, signal));
        signal.addEventListener('abort', () => void address.then((one) => URL.revokeObjectURL(one), () => undefined));
        return address;
      },
      ...(hasClips && { clip: ({ id }: HubPictures, ...how: Parameters<LoadVideo>) => loading.current.clipOf!(id!, ...how) }),
    };
  }, [hasOriginals, hasClips]);
}

/** The address of a picture that is ready to be drawn, so it takes another one's place at once. Bytes that are no picture are refused. */
export async function drawn(bytes: Promise<Blob>): Promise<string> {
  const address = URL.createObjectURL(await bytes);
  const image = new Image();
  image.src = address;
  try {
    await image.decode();
  } catch (e) {
    URL.revokeObjectURL(address);
    throw e;
  }
  return address;
}
