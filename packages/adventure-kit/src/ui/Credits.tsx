/** The licenses ask for these names wherever the data is shown. */
export function Credits() {
  const link = (href: string, text: string) => (
    <a href={href} target="_blank" rel="noreferrer">
      {text}
    </a>
  );
  return (
    <footer className="trip-credits">
      Map: {link('https://openfreemap.org/', 'OpenFreeMap')} © {link('https://www.openmaptiles.org/', 'OpenMapTiles')}, towns and summits too: © {link('https://www.openstreetmap.org/copyright', 'OpenStreetMap contributors')}.{' '}
      {link('https://open-meteo.com/', 'Weather data by Open-Meteo.com')}
    </footer>
  );
}
