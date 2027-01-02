/** What the one map can show. Nothing here knows the app: whoever has the data turns it into these. */

export type Coordinate = [longitude: number, latitude: number];
/** What part of the world the map shows. */
export type View = { center: Coordinate; zoom: number };

/**
 * A country, a region or a town, its border as closed rings, each polygon's holes after its outer one. How strong its color
 * is, from 0 (light) to 1; `pale`: lighter than any of them; null: only its border.
 */
export type Area = { id: string; name: string; polygons: Coordinate[][][]; strength: number | 'pale' | null };
export type AreaLevel = 'countries' | 'regions' | 'towns';
/** The areas of a level. Towns are drawn finer, with their names on them. */
export type Areas = {
  areas: Area[];
  /** Stronger lines over the areas: the borders of the regions their towns are in. */
  outline?: Coordinate[][];
  /** Only shown from here, and up to there: countries turn into regions, regions into towns. */
  minZoom?: number;
  maxZoom?: number;
};

/** Where an activity went: a line for each part without a pause in the recording. `name` is told under the mouse. */
export type Route = { id: string; lines: Coordinate[][]; name?: string };

/** A summit, reached or not. */
export type Peak = { id: string; name: string; latitude: number; longitude: number; elevationMeters: number | null; isReached: boolean };

/** A place with a sign (the outline of an SVG path in a box of 24) in its color, only a ring once it is `isDone`; a way to go has its lines. */
export type Pin = {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
  color: string;
  sign: string;
  isDone: boolean;
  /** Not exact: dashed. */
  route: { isExact: boolean; lines: Coordinate[][] } | null;
};

/**
 * A trip or a trail: what was done of it as bright lines in its color, and what is ahead dashed. `note`: a few words after its
 * name. `href`: where it leads, for another tab. `isUnder`: it lies under the others, and its name takes only a place they leave.
 */
export type AdventureOnMap = { id: string; name: string; note: string | null; color: string; done: Coordinate[][]; ahead: Coordinate[][]; href?: string; isUnder?: boolean };

/** A photo where it was taken; without a picture it is an empty pin. One that has to be loaded is asked for when the pin comes near the screen. */
export type PhotoOnMap = { id: string; picture: string | (() => Promise<string>) | undefined; at: Coordinate };

/**
 * Everything on the map at one time; what is left out is not shown. A layer is drawn again only when it is another object, so
 * keep them (useMemo). `isQuiet`: there beside what the map is about, so it holds back. `isBackground`: only to be seen, fainter
 * still; a tap goes to what is under it.
 */
export type OnMap = {
  areas?: Partial<Record<AreaLevel, Areas>> & { isQuiet?: boolean; isBackground?: boolean };
  /** `marked`: these stand out, the others step back. */
  routes?: { routes: Route[]; marked?: string[]; isQuiet?: boolean; isBackground?: boolean };
  /** `marked`: the opened one, with a light around it. */
  summits?: { peaks: Peak[]; marked?: string | null; isQuiet?: boolean };
  /** `marked`: the one whose lines stand out. */
  pins?: { pins: Pin[]; marked?: string | null };
  /**
   * `lit`: this one stands out, the others step back. `hasLabels: false`: their names are not there yet, as while the map flies to
   * them. `unlit`: these are not lit yet, as dim as the others are beside a `lit` one; one that is taken off the list comes up
   * softly. It counts only while none is lit or under the mouse. `onDrawn`: their lines are there, told once. `onPoint`: the one
   * under the mouse or with the focus, or null, so that the page can light up what it has of it.
   */
  adventures?: { adventures: AdventureOnMap[]; lit?: string | null; unlit?: string[]; hasLabels?: boolean; onOpen: (id: string) => void; onDrawn?: () => void; onPoint?: (id: string | null) => void };
  /** Those close together are one pin, with their number. */
  photos?: { photos: PhotoOnMap[]; onOpen: (ids: string[]) => void };
};

/** What lies over the edges of the map, in pixels. */
export type Covered = { top: number; right: number; bottom: number; left: number };

/** Where the map goes: it moves only when the `key` is another one, so the owner can look around meanwhile. Not closer than `maxZoom`. */
export type Focus = { key: string; points: Coordinate[]; maxZoom?: number };

/** What was tapped, the smallest thing there: one id, or every route under the finger. */
export type Tap = { on: AreaLevel | 'routes' | 'summits' | 'pins'; ids: string[] } | { on: 'nothing' };
