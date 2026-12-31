/** What the maps are given, and what is worked out for them: without MapLibre, which comes with `./engine`. */
export { beenAreas, regionsOf, type BeenCountry, type BeenTown } from './been.ts';
export { decoded, decoded4, encoded, encoded4 } from './polyline.ts';
export { drawable, shaded, townAreas, type Borders, type Measure } from './shading.ts';
export { boxOf, doMeet, linesOnce, polygonsOf, type Box, type Ring } from './shapes.ts';
export type { Area, AreaLevel, Areas, Coordinate, Focus, OnMap, Peak, Pin, Route, Tap, View } from './types.ts';
export { setMapWorker } from './worker.ts';
