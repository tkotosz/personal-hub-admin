import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import type { PhotoOnMap } from '../map/types.ts';
import { whenAgain, whenNear } from './near.ts';
import type { LoadVideo } from './Video.tsx';

/** A photo as the views draw it. */
export type PhotoShown = {
  id: string;
  isVideo: boolean;
  /** False: there is nothing to play of the video yet. Left out where that is only known once it is asked for. */
  hasClip?: boolean;
  caption: string | null;
  /** Null when nobody knows where it was taken. */
  position: { latitude: number; longitude: number } | null;
  width: number | null;
  height: number | null;
  /** Without it only the day is told. */
  takenAt?: string;
  /** On a trip of one day: how far along its way it was taken. Null, or left out, where nobody knows. */
  alongMeters?: number | null;
};

/** Where an app has the pictures of its photos: addresses of any kind an `<img>` takes. Keep it: another one asks for the large ones again. */
export type Pictures<P> = {
  /** Its longer side about 400 pixels; undefined when there is none. */
  small(photo: P): string | undefined;
  /**
   * Gives an address an `<img>` can load for that of a small one, where it can't by itself, such as behind a login. Asked for when the photo
   * comes near the screen. Left out where an `<img>` takes the small ones as they are.
   */
  loadSmall?(address: string): Promise<string>;
  /** About 1600 pixels, asked for only when it comes near the screen; null when there is none. One in a promise is taken as loaded. */
  large(photo: P): string | Promise<string> | null;
  /** The photo itself, for the one that is looked at: it takes the large one's place until `signal` ends. Left out where there are only large ones. */
  whole?(photo: P, signal: AbortSignal): string | Promise<string> | null;
  /** What plays of a video, asked for with a tap on it in the viewer. Left out where videos are only pictures. */
  clip?(photo: P, ...how: Parameters<LoadVideo>): ReturnType<LoadVideo>;
};

/** The photos of which it is known where they were taken, for a map. */
export const locatedOf = (photos: PhotoShown[], pictures: Pictures<PhotoShown>): PhotoOnMap[] =>
  photos.flatMap((p) => {
    if (p.position === null) return [];
    const small = pictures.small(p);
    return [{ id: p.id, picture: small === undefined || pictures.loadSmall === undefined ? small : () => pictures.loadSmall!(small), at: [p.position.longitude, p.position.latitude] }];
  });

const Given = createContext<Pictures<unknown>>({ small: () => undefined, large: () => null });

export function PicturesFrom<P>({ pictures, children }: { pictures: Pictures<P>; children: ReactNode }) {
  return <Given.Provider value={pictures as Pictures<unknown>}>{children}</Given.Provider>;
}

export const useGiven = (): Pictures<unknown> => useContext(Given);

/** The photo a list was loaded with again is the same one: its large picture stays. */
const idOf = (photo: object): unknown => ('id' in photo ? photo.id : undefined);

/**
 * A photo: the small picture and, when `isLarge`, the large one in its place as soon as it is there, both asked for when it
 * comes near the screen: a long trip has hundreds. With `isNext` the small one is asked for at once: it is about to be looked at.
 * With `isWhole` the whole photo follows, where the app has it. A small one that had to be loaded and can't be had is
 * asked for again when it comes onto the screen the next time, or when the connection is back; until then `instead` is beside the empty image.
 */
export function Picture({ photo, alt, isLarge = false, isWhole = false, isNext = false, instead }: { photo: object; alt: string; isLarge?: boolean; isWhole?: boolean; isNext?: boolean; instead?: ReactNode }) {
  const pictures = useGiven();
  const box = useRef<HTMLImageElement>(null);
  const small = pictures.small(photo);
  /** Without an address it could not be loaded. */
  const [loadedSmall, setLoadedSmall] = useState<{ of: string; address: string | undefined } | null>(null);
  useEffect(() => {
    if (small === undefined || pictures.loadSmall === undefined) return;
    let isGone = false;
    const load = () =>
      void pictures.loadSmall!(small).then(
        (address) => !isGone && setLoadedSmall({ of: small, address }),
        () => {
          if (isGone) return;
          setLoadedSmall({ of: small, address: undefined });
          stop = whenAgain(box.current!, load);
        },
      );
    let stop = isNext ? load() : whenNear(box.current!, load);
    return () => {
      isGone = true;
      stop?.();
    };
  }, [small, isNext, pictures]);
  /** The large one, and what it is of: another photo starts with its small one again. */
  const [large, setLarge] = useState<{ id: unknown; small: string | undefined; address: string } | null>(null);
  useEffect(() => {
    const image = box.current;
    if (!isLarge || image === null) return;
    let isGone = false;
    const stop = whenNear(image, () => {
      const address = pictures.large(photo);
      // the small one stays when the large one can't be had
      if (address !== null) void loaded(address).then((one) => !isGone && setLarge({ id: idOf(photo), small, address: one }), () => undefined);
    });
    return () => {
      isGone = true;
      stop();
    };
  }, [photo, small, isLarge, pictures]);
  const [whole, setWhole] = useState<string | null>(null);
  const shown = useRef(photo);
  shown.current = photo;
  const id = idOf(photo);
  useEffect(() => {
    if (!isWhole || pictures.whole === undefined) return;
    const stop = new AbortController();
    const load = async () => {
      // the large one first: it is there sooner, and they would share the line
      const before = pictures.large(shown.current);
      if (before !== null) await loaded(before).catch(() => undefined);
      const address = stop.signal.aborted ? null : pictures.whole!(shown.current, stop.signal);
      if (address === null) return;
      const one = await loaded(address);
      if (!stop.signal.aborted) setWhole(one);
    };
    // what is there stays when it can't be had
    void load().catch(() => undefined);
    return () => {
      stop.abort();
      setWhole(null);
    };
  }, [id, isWhole, pictures]);
  const ofSmall = loadedSmall?.of === small ? loadedSmall : null;
  const smallThere = pictures.loadSmall === undefined ? small : ofSmall?.address;
  const address = whole !== null ? whole : isLarge && large !== null && large.id === idOf(photo) && large.small === small ? large.address : smallThere;
  return (
    <>
      {/* with a text but no address, browsers draw the sign of a broken picture */}
      <img ref={box} loading={isNext || pictures.loadSmall !== undefined ? undefined : 'lazy'} src={address} alt={address === undefined ? '' : alt} decoding="async" />
      {address === undefined && ofSmall !== null && instead}
    </>
  );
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
