import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import type { PhotoOnMap } from '../map/types.ts';

/** A photo as the views draw it. */
export type PhotoShown = {
  id: string;
  isVideo: boolean;
  caption: string | null;
  /** Null when nobody knows where it was taken. */
  position: { latitude: number; longitude: number } | null;
  width: number | null;
  height: number | null;
  /** Without it only the day is told. */
  takenAt?: string;
};

/** Where an app has the pictures of its photos: addresses of any kind an `<img>` takes. Keep it: another one asks for the large ones again. */
export type Pictures<P> = {
  /** Its longer side about 400 pixels; undefined when there is none. */
  small(photo: P): string | undefined;
  /** About 1600 pixels, asked for only when it comes near the screen; null when there is none. One in a promise is taken as loaded. */
  large(photo: P): string | Promise<string> | null;
};

/** The photos of which it is known where they were taken, for a map. */
export const locatedOf = (photos: PhotoShown[], pictures: Pictures<PhotoShown>): PhotoOnMap[] =>
  photos.flatMap((p) => (p.position === null ? [] : [{ id: p.id, picture: pictures.small(p), at: [p.position.longitude, p.position.latitude] }]));

const Given = createContext<Pictures<unknown>>({ small: () => undefined, large: () => null });

export function PicturesFrom<P>({ pictures, children }: { pictures: Pictures<P>; children: ReactNode }) {
  return <Given.Provider value={pictures as Pictures<unknown>}>{children}</Given.Provider>;
}

/** The photo a list was loaded with again is the same one: its large picture stays. */
const idOf = (photo: object): unknown => ('id' in photo ? photo.id : undefined);

/**
 * A photo: the small picture at once and, when `isLarge`, the large one in its place as soon as it is there, asked for when it
 * comes near the screen.
 */
export function Picture({ photo, alt, isLarge = false }: { photo: object; alt: string; isLarge?: boolean }) {
  const pictures = useContext(Given);
  const box = useRef<HTMLImageElement>(null);
  const small = pictures.small(photo);
  /** The large one, and what it is of: another photo starts with its small one again. */
  const [large, setLarge] = useState<{ id: unknown; small: string | undefined; address: string } | null>(null);
  useEffect(() => {
    const image = box.current;
    if (!isLarge || image === null) return;
    let isGone = false;
    const near = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        near.disconnect();
        const address = pictures.large(photo);
        // the small one stays when the large one can't be had
        if (address !== null) void loaded(address).then((one) => !isGone && setLarge({ id: idOf(photo), small, address: one }), () => undefined);
      },
      { rootMargin: '600px' },
    );
    near.observe(image);
    return () => {
      isGone = true;
      near.disconnect();
    };
  }, [photo, small, isLarge, pictures]);
  const address = isLarge && large !== null && large.id === idOf(photo) && large.small === small ? large.address : small;
  return <img ref={box} src={address} alt={alt} decoding="async" />;
}

/** The address once its picture is there: put into the page before, it would take the small one's place even if it can't be loaded. */
function loaded(address: string | Promise<string>): Promise<string> {
  if (typeof address !== 'string') return address;
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(address);
    image.onerror = () => reject(new Error(`No picture at ${address}`));
    image.src = address;
  });
}
