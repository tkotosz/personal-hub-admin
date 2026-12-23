import { graphql, type UserError } from '../api.ts';

export type Sky =
  | 'CLEAR' | 'MOSTLY_CLEAR' | 'PARTLY_CLOUDY' | 'OVERCAST' | 'FOG' | 'DRIZZLE' | 'RAIN' | 'HEAVY_RAIN' | 'SHOWERS'
  | 'FREEZING_RAIN' | 'SNOW' | 'HEAVY_SNOW' | 'THUNDERSTORM' | 'UNKNOWN';

/** The wind 10 meters above open ground; its direction is where it comes from. */
export type Wind = { metersPerSecond: number; gustsMetersPerSecond: number; directionDegrees: number };

export type CurrentWeather = { at: string; temperatureCelsius: number; feelsLikeCelsius: number; sky: Sky; daylight: boolean; wind: Wind };

export type HourlyWeather = {
  startsAt: string;
  temperatureCelsius: number;
  sky: Sky;
  daylight: boolean;
  precipitationChancePercent: number | null;
  precipitationMillimeters: number;
  wind: Wind;
};

export type DailyWeather = {
  /** The day at the place, `2026-12-24`. */
  day: string;
  highCelsius: number;
  lowCelsius: number;
  sky: Sky;
  precipitationChancePercent: number | null;
  precipitationMillimeters: number;
  gustsMetersPerSecond: number;
  uvIndex: number | null;
  sunriseAt: string | null;
  sunsetAt: string | null;
};

/** A place the owner follows; without a forecast until the first one came. */
export type WeatherPlace = {
  id: string;
  name: string;
  region: string;
  timeZone: string;
  updatedAt: string | null;
  current: CurrentWeather | null;
  hours: HourlyWeather[];
  days: DailyWeather[];
};

export type FoundPlace = { name: string; region: string; latitude: number; longitude: number; timeZone: string };

const WIND = 'wind { metersPerSecond gustsMetersPerSecond directionDegrees }';
export const CURRENT = `current { at temperatureCelsius feelsLikeCelsius sky daylight ${WIND} }`;
export const HOUR = `startsAt temperatureCelsius sky daylight precipitationChancePercent precipitationMillimeters ${WIND}`;
export const DAY = 'day highCelsius lowCelsius sky precipitationChancePercent precipitationMillimeters gustsMetersPerSecond uvIndex sunriseAt sunsetAt';
const PLACE = `id name region timeZone updatedAt ${CURRENT} hours { ${HOUR} } days { ${DAY} }`;
const ERRORS = 'userErrors { path code message }';

export async function getPlaces(token: string): Promise<WeatherPlace[]> {
  return (await graphql<{ weatherPlaces: WeatherPlace[] }>(token, `query WeatherPlaces { weatherPlaces { ${PLACE} } }`)).weatherPlaces;
}

export async function findPlaces(token: string, name: string): Promise<{ places: FoundPlace[]; problem: string | null }> {
  const data = await graphql<{ findWeatherPlaces: { places: FoundPlace[]; problem: string | null } }>(
    token,
    'query FindWeatherPlaces($name: String!) { findWeatherPlaces(name: $name) { places { name region latitude longitude timeZone } problem } }',
    { name },
  );
  return data.findWeatherPlaces;
}

export async function addPlace(token: string, input: FoundPlace): Promise<{ place: { id: string } | null; userErrors: UserError[] }> {
  const data = await graphql<{ addWeatherPlace: { place: { id: string } | null; userErrors: UserError[] } }>(
    token,
    `mutation AddWeatherPlace($input: AddWeatherPlaceInput!) { addWeatherPlace(input: $input) { place { id } ${ERRORS} } }`,
    { input },
  );
  return data.addWeatherPlace;
}

export type PlacesAnswer = { places: WeatherPlace[]; userErrors: UserError[] };

export async function removePlace(token: string, id: string): Promise<PlacesAnswer> {
  return (await graphql<{ removeWeatherPlace: PlacesAnswer }>(token, `mutation RemoveWeatherPlace($id: ID!) { removeWeatherPlace(id: $id) { places { ${PLACE} } ${ERRORS} } }`, { id })).removeWeatherPlace;
}

/** Puts a place before the others: the first one is Home's. */
export async function promotePlace(token: string, id: string): Promise<PlacesAnswer> {
  return (await graphql<{ promoteWeatherPlace: PlacesAnswer }>(token, `mutation PromoteWeatherPlace($id: ID!) { promoteWeatherPlace(id: $id) { places { ${PLACE} } ${ERRORS} } }`, { id })).promoteWeatherPlace;
}
