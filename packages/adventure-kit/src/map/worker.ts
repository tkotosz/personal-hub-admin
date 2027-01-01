/** Where MapLibre's worker is: only the app's bundler knows. Apart from the engine, so that saying it does not bring MapLibre along. */
let address: string | null = null;

/**
 * To be called before the first map, with the address of `maplibre-gl/dist/maplibre-gl-worker.mjs`; Vite gives it for that
 * name with `?url`. Without it MapLibre looks for the worker beside its own file.
 */
export function setMapWorker(url: string): void {
  address = url;
}

export const mapWorker = (): string | null => address;
