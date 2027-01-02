import type { ReactNode } from 'react';

const link = (href: string, text: string) => (
  <a href={href} target="_blank" rel="noreferrer">
    {text}
  </a>
);

/** The licenses ask for these names wherever the data is shown. `also`: what else comes from OpenStreetMap. */
export const MapCredits = ({ also, children }: { also: string; children?: ReactNode }) => (
  <footer className="trip-credits">
    Map: {link('https://openfreemap.org/', 'OpenFreeMap')} © {link('https://www.openmaptiles.org/', 'OpenMapTiles')}, {also} too: © {link('https://www.openstreetmap.org/copyright', 'OpenStreetMap contributors')}.{children}
  </footer>
);

/** Those of a trip and a trail. */
export const Credits = () => <MapCredits also="towns and summits"> {link('https://open-meteo.com/', 'Weather data by Open-Meteo.com')}</MapCredits>;
