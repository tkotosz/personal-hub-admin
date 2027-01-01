import type { LoadVideo, Pictures } from '@tkotosz/adventure-kit/ui';
import { useEffect, useMemo, useRef } from 'react';

/**
 * Pictures as the hub's services give them: the small one at an address behind the login or, in the copy guests get, in Base64; the large
 * one a file, null until it is made.
 */
type HubPictures = { thumbnailPath?: string | null; thumbnail?: string | null; large?: { id: string } | null; id?: string; isVideo?: boolean };

/** What else a page can have; guests have only the clips. */
type More = {
  /** The small picture at its address, which needs the login, so an `<img>` can't load it by itself. */
  loadSmall: (path: string) => Promise<Blob>;
  loadOriginal: (photoId: string, signal: AbortSignal) => Promise<Blob>;
  clipOf: (photoId: string, ...how: Parameters<LoadVideo>) => ReturnType<LoadVideo>;
};

/**
 * The hub's pictures for the views: a large one is loaded with `load`, once, and kept while the page is open, and so is a small one with
 * `loadSmall`. The owner's own pages give `loadOriginal` too, and their viewer shows the photo itself: it tells where it was taken, so
 * nobody else gets it. It is megabytes, so it is loaded for the one that is looked at and let go with it. With `clipOf` videos play.
 */
export function usePictures(load: (fileId: string) => Promise<Blob>, { loadSmall, loadOriginal, clipOf }: Partial<More> = {}): Pictures<HubPictures> {
  const asked = useRef(new Map<string, Promise<string>>());
  const loading = useRef({ load, loadSmall, loadOriginal, clipOf });
  loading.current = { load, loadSmall, loadOriginal, clipOf };
  useEffect(() => {
    const all = asked.current;
    return () => {
      for (const address of all.values()) void address.then((one) => URL.revokeObjectURL(one), () => undefined);
      all.clear();
    };
  }, []);
  const hasSmall = loadSmall !== undefined;
  const hasOriginals = loadOriginal !== undefined;
  const hasClips = clipOf !== undefined;
  return useMemo(() => {
    const once = (key: string, ask: () => Promise<string>): Promise<string> => {
      const known = asked.current.get(key);
      if (known !== undefined) return known;
      const address = ask();
      asked.current.set(key, address);
      // one that failed is asked for again the next time it is needed
      address.catch(() => asked.current.delete(key));
      return address;
    };
    return {
      small: ({ thumbnailPath, thumbnail }) => (thumbnail == null ? (thumbnailPath ?? undefined) : `data:image/webp;base64,${thumbnail}`),
      ...(hasSmall && { loadSmall: (path: string) => once(path, () => drawn(loading.current.loadSmall!(path))) }),
      large: ({ large }) => (large == null ? null : once(large.id, async () => URL.createObjectURL(await loading.current.load(large.id)))),
      whole: ({ id, isVideo }, signal) => {
        if (!hasOriginals || id === undefined || isVideo === true) return null;
        const address = drawn(loading.current.loadOriginal!(id, signal));
        signal.addEventListener('abort', () => void address.then((one) => URL.revokeObjectURL(one), () => undefined));
        return address;
      },
      ...(hasClips && { clip: ({ id }: HubPictures, ...how: Parameters<LoadVideo>) => loading.current.clipOf!(id!, ...how) }),
    };
  }, [hasSmall, hasOriginals, hasClips]);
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
