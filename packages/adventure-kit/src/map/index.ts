/** What the maps are given, and what is worked out for them: without MapLibre, which comes with `./engine`. */
export { areasByZoom, beenAreas, regionsOf, type BeenCountry, type BeenTown } from './been.ts';
export { decoded, decoded4, encoded, encoded4 } from './polyline.ts';
export { drawable, shaded, townAreas, type Borders, type Measure } from './shading.ts';
export { boxOf, doMeet, linesOnce, polygonsOf, type Box, type Ring } from './shapes.ts';
export type { AdventureOnMap, Area, AreaLevel, Areas, Coordinate, Covered, Focus, OnMap, Peak, PhotoOnMap, Pin, Route, Tap, View } from './types.ts';
export { setMapWorker } from './worker.ts';
