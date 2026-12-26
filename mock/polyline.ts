export type Place = { latitude: number; longitude: number };

/** As the services encode a route or a border: precision 5, latitude first. */
export function encoded(places: Place[]): string {
  let [text, latitude, longitude] = ['', 0, 0];
  const add = (difference: number) => {
    let value = difference < 0 ? ~(difference << 1) : difference << 1;
    while (value >= 0x20) {
      text += String.fromCharCode((0x20 | (value & 0x1f)) + 63);
      value >>= 5;
    }
    text += String.fromCharCode(value + 63);
  };
  for (const place of places) {
    const [lat, lon] = [Math.round(place.latitude * 1e5), Math.round(place.longitude * 1e5)];
    add(lat - latitude);
    add(lon - longitude);
    [latitude, longitude] = [lat, lon];
  }
  return text;
}
