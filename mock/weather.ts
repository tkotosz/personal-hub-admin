/**
 * Made-up weather, one list of places per mock session: two of them at first, more by adding what a search finds.
 */
const HOUR = 3_600_000;
const SKIES = ['CLEAR', 'PARTLY_CLOUDY', 'OVERCAST', 'RAIN', 'SHOWERS', 'SNOW', 'FOG', 'THUNDERSTORM'];

type Place = { id: string; name: string; region: string; latitude: number; longitude: number; timeZone: string };
type Context = { session: string };

const sessions = new Map<string, Place[]>();

function placesOf(session: string): Place[] {
  if (!sessions.has(session)) {
    sessions.set(session, [
      { id: 'riverton', name: 'Riverton', region: 'Westland', latitude: 10, longitude: 20, timeZone: 'UTC' },
      { id: 'lakeside', name: 'Lakeside', region: 'Westland', latitude: 11, longitude: 21, timeZone: 'UTC' },
    ]);
  }
  return sessions.get(session)!;
}

const wind = (i: number) => ({ metersPerSecond: 3 + (i % 5), gustsMetersPerSecond: 8 + (i % 5) * 1.6, directionDegrees: (300 + i * 9) % 360 });

function forecast(place: Place) {
  const start = Math.floor(Date.now() / HOUR) * HOUR;
  return {
    ...place,
    updatedAt: new Date(Date.now() - (place.id === 'lakeside' ? 5 * HOUR : 60_000)).toISOString(),
    failing: place.id === 'lakeside',
    current: { at: new Date(start).toISOString(), temperatureCelsius: 6.6, feelsLikeCelsius: 3.8, sky: 'PARTLY_CLOUDY', daylight: true, wind: wind(0) },
    hours: ({ first }: { first: number }) =>
      Array.from({ length: Math.min(48, first) }, (_, i) => {
        const at = new Date(start + i * HOUR);
        return {
          startsAt: at.toISOString(), temperatureCelsius: 6 + 5 * Math.sin(((at.getUTCHours() - 8) / 24) * 2 * Math.PI), sky: SKIES[Math.floor(i / 4) % SKIES.length],
          daylight: at.getUTCHours() > 7 && at.getUTCHours() < 16, precipitationChancePercent: (i * 7) % 90, precipitationMillimeters: 0.3, wind: wind(i),
        };
      }),
    days: Array.from({ length: 7 }, (_, i) => {
      const day = new Date(start + i * 24 * HOUR).toISOString().slice(0, 10);
      return {
        day, highCelsius: 8 - i, lowCelsius: 1 - i * 1.4, sky: SKIES[(i + 2) % SKIES.length], precipitationChancePercent: [60, 5, 80, 35, 90, 0, 20][i], precipitationMillimeters: 2.4,
        gustsMetersPerSecond: 9 + i, uvIndex: 0.8, sunriseAt: `${day}T07:20:00.000Z`, sunsetAt: `${day}T15:50:00.000Z`,
      };
    }),
  };
}

export const weatherQueries = {
  weatherPlaces: (_: unknown, _arguments: unknown, { session }: Context) => placesOf(session).map(forecast),
  weather: (_: unknown, _arguments: unknown, { session }: Context) => placesOf(session).slice(0, 1).map(forecast).at(0) ?? null,
  findWeatherPlaces: (_: unknown, { name }: { name: string }) => ({
    places: name === 'nowhere' ? [] : [{ name: 'Eastport', region: 'Eastland', latitude: 12, longitude: 22, timeZone: 'UTC' }],
    problem: null,
  }),
};

export const weatherMutations = {
  addWeatherPlace: (_: unknown, { input }: { input: Omit<Place, 'id'> }, { session }: Context) => {
    const refused = { place: null, userErrors: [{ path: ['input'], code: 'ALREADY_THERE', message: 'This place is followed already.' }] };
    if (placesOf(session).some((p) => p.latitude === input.latitude && p.longitude === input.longitude)) return refused;
    const place = { ...input, id: input.name.toLowerCase() };
    placesOf(session).push(place);
    return { place: forecast(place), userErrors: [] };
  },
  removeWeatherPlace: (_: unknown, { id }: { id: string }, { session }: Context) => {
    sessions.set(session, placesOf(session).filter((p) => p.id !== id));
    return { places: placesOf(session).map(forecast), userErrors: [] };
  },
  promoteWeatherPlace: (_: unknown, { id }: { id: string }, { session }: Context) => {
    sessions.set(session, placesOf(session).toSorted((a, b) => Number(b.id === id) - Number(a.id === id)));
    return { places: placesOf(session).map(forecast), userErrors: [] };
  },
};
