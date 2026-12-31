import type { Pictures } from '@tkotosz/adventure-kit/ui';
import { useEffect, useMemo, useRef } from 'react';

/** Pictures as the hub's services give them: the small one in Base64, the large one a file, null until it is made. */
type HubPictures = { thumbnail: string | null; large: { id: string } | null };

/** The hub's pictures for the views: a large one is loaded with `load`, once, and kept while the page is open. */
export function usePictures(load: (fileId: string) => Promise<Blob>): Pictures<HubPictures> {
  const asked = useRef(new Map<string, Promise<string>>());
  const loading = useRef(load);
  loading.current = load;
  useEffect(() => {
    const all = asked.current;
    return () => {
      for (const address of all.values()) void address.then((one) => URL.revokeObjectURL(one), () => undefined);
      all.clear();
    };
  }, []);
  return useMemo(
    () => ({
      small: ({ thumbnail }) => (thumbnail === null ? undefined : `data:image/webp;base64,${thumbnail}`),
      large: ({ large }) => {
        if (large === null) return null;
        const known = asked.current.get(large.id);
        if (known !== undefined) return known;
        const address = loading.current(large.id).then((bytes) => URL.createObjectURL(bytes));
        asked.current.set(large.id, address);
        // one that failed is asked for again the next time it is needed
        address.catch(() => asked.current.delete(large.id));
        return address;
      },
    }),
    [],
  );
}
