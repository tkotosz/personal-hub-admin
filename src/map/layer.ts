import type { ExpressionSpecification, Map as LiveMap } from 'maplibre-gl';

/** One kind of thing on the map. It draws only what is another object than before: there can be thousands. */
export type Layer<T> = {
  /** Makes its sources and layers, under the map's names (`names`: the first of them) where it can cover them. Once, when the style is there. */
  add: (names: string | undefined) => void;
  /** What it shows from now on; undefined: nothing. Also before `add`. */
  draw: (content: T | undefined) => void;
};

export const LINE = { 'line-join': 'round', 'line-cap': 'round' } as const;
/** The map's own font; without the style's fonts there are no names. */
export const FONT = ['Noto Sans Regular'];
export const hasFonts = (map: LiveMap): boolean => map.getGlyphs() !== null;

export const byZoom = (...stops: (number | ExpressionSpecification)[]): ExpressionSpecification => ['interpolate', ['linear'], ['zoom'], ...stops] as unknown as ExpressionSpecification;

export function setShown(map: LiveMap, layers: string[], isShown: boolean): void {
  for (const id of layers) if (map.getLayer(id) !== undefined) map.setLayoutProperty(id, 'visibility', isShown ? 'visible' : 'none');
}

export const collection = <F>(features: F[]) => ({ type: 'FeatureCollection' as const, features });
