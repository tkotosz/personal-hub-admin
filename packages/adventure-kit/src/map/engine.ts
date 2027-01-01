/**
 * What needs MapLibre, which is larger than the rest of a page: import this only when a map is shown, with `import()`. What the
 * maps are given, and what is worked out for them, is in `./map`.
 */
export { boundsOf, dress, firstName, FIT, keptFitted, lighten, mapOf, STYLE } from './base.ts';
export { FONT, hasFonts } from './layer.ts';
export { showHubMap, type HubMap } from './hubMap.ts';
