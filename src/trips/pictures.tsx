import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import type { TripPhoto } from './api.ts';

/** Gives the bytes of a large picture. */
export type LoadPicture = (fileId: string) => Promise<Blob>;

/** The address of a large picture, asked for once while the page is open. */
const Large = createContext<(fileId: string) => Promise<string>>(() => Promise.reject(new Error('No pictures here.')));

export function Pictures({ load, children }: { load: LoadPicture; children: ReactNode }) {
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
  const large = useCallback((fileId: string) => {
    const known = asked.current.get(fileId);
    if (known !== undefined) return known;
    const address = loading.current(fileId).then((bytes) => URL.createObjectURL(bytes));
    asked.current.set(fileId, address);
    // one that failed is asked for again the next time it is needed
    address.catch(() => asked.current.delete(fileId));
    return address;
  }, []);
  return <Large.Provider value={large}>{children}</Large.Provider>;
}

/**
 * A photo: the small picture at once and, when `isLarge`, the large one in its place as soon as it is there, asked for when it
 * comes near the screen.
 */
export function Picture({ photo, alt, isLarge = false }: { photo: Pick<TripPhoto, 'thumbnail' | 'large'>; alt: string; isLarge?: boolean }) {
  const large = useContext(Large);
  const box = useRef<HTMLImageElement>(null);
  const [address, setAddress] = useState<string | null>(null);
  const fileId = isLarge ? (photo.large?.id ?? null) : null;
  useEffect(() => {
    const image = box.current;
    setAddress(null);
    if (fileId === null || image === null) return;
    let isGone = false;
    const near = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        near.disconnect();
        // the small one stays when the large one can't be had
        void large(fileId).then((one) => !isGone && setAddress(one), () => undefined);
      },
      { rootMargin: '600px' },
    );
    near.observe(image);
    return () => {
      isGone = true;
      near.disconnect();
    };
  }, [fileId, large]);
  const small = photo.thumbnail === null ? undefined : `data:image/webp;base64,${photo.thumbnail}`;
  return <img ref={box} src={address ?? small} alt={alt} decoding="async" />;
}
