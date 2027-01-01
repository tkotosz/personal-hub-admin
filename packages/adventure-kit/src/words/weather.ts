import { addDays, shortDay } from './days.ts';

export type Sky =
  | 'CLEAR' | 'MOSTLY_CLEAR' | 'PARTLY_CLOUDY' | 'OVERCAST' | 'FOG' | 'DRIZZLE' | 'RAIN' | 'HEAVY_RAIN' | 'SHOWERS'
  | 'FREEZING_RAIN' | 'SNOW' | 'HEAVY_SNOW' | 'THUNDERSTORM' | 'UNKNOWN';

/** The wind 10 meters above open ground; its direction is where it comes from. */
export type Wind = { metersPerSecond: number; gustsMetersPerSecond: number; directionDegrees: number };

/** What there is to say of a day's rain and wind. */
type DaysWeather = { sky: Sky; precipitationChancePercent: number | null; precipitationMillimeters: number; gustsMetersPerSecond: number };

/** How the weather is written: pure, so unit-tested. Hours are the place's own, not the browser's. */
const SKIES: Record<Sky, { words: string; day: string; night?: string }> = {
  CLEAR: { words: 'clear', day: '☀️', night: '🌙' },
  MOSTLY_CLEAR: { words: 'mostly clear', day: '🌤️', night: '🌙' },
  PARTLY_CLOUDY: { words: 'partly cloudy', day: '⛅', night: '☁️' },
  OVERCAST: { words: 'overcast', day: '☁️' },
  FOG: { words: 'fog', day: '🌫️' },
  DRIZZLE: { words: 'drizzle', day: '🌦️', night: '🌧️' },
  RAIN: { words: 'rain', day: '🌧️' },
  HEAVY_RAIN: { words: 'heavy rain', day: '🌧️' },
  SHOWERS: { words: 'showers', day: '🌦️', night: '🌧️' },
  FREEZING_RAIN: { words: 'freezing rain', day: '🧊' },
  SNOW: { words: 'snow', day: '🌨️' },
  HEAVY_SNOW: { words: 'heavy snow', day: '❄️' },
  THUNDERSTORM: { words: 'thunderstorm', day: '⛈️' },
  UNKNOWN: { words: 'unknown', day: '–' },
};

export const skyWords = (sky: Sky): string => (SKIES[sky] ?? SKIES.UNKNOWN).words;

export function skySign(sky: Sky, daylight = true): string {
  const { day, night = day } = SKIES[sky] ?? SKIES.UNKNOWN;
  return daylight ? day : night;
}

/** `7°`, `−3°`; never `−0°`. */
export function degrees(celsius: number): string {
  const whole = Math.round(celsius);
  return `${whole < 0 ? '−' : ''}${Math.abs(whole)}°`;
}

/** `7°`, or `4 to 11°` when it changed by five degrees or more. */
export const temperatures = (average: number, lowest: number, highest: number): string =>
  highest - lowest < 5 ? degrees(average) : `${degrees(lowest).slice(0, -1)} to ${degrees(highest)}`;

export const kmh = (metersPerSecond: number): number => Math.round(metersPerSecond * 3.6);
/** In km/h. */
const STRONG_GUSTS = 40;

const POINTS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];

/** Where the wind comes from, by eight points: 325 → `NW`. */
export const compass = (directionDegrees: number): string => POINTS[Math.round(directionDegrees / 45) % 8];

/** `13 km/h NW, gusts 30`; gusts only when they are clearly above the wind. */
export function windWords({ metersPerSecond, gustsMetersPerSecond, directionDegrees }: Wind): string {
  const [wind, gusts] = [kmh(metersPerSecond), kmh(gustsMetersPerSecond)];
  return `${wind} km/h ${compass(directionDegrees)}${gusts >= wind + 10 ? `, gusts ${gusts}` : ''}`;
}

/** On a page of a day: `💨 13 km/h NW`; gusts only when they were strong. */
export function windOfDay(wind: Wind): string {
  const gusts = kmh(wind.gustsMetersPerSecond);
  return `💨 ${kmh(wind.metersPerSecond)} km/h ${compass(wind.directionDegrees)}${gusts >= STRONG_GUSTS ? `, gusts ${gusts}` : ''}`;
}

/** What a day brings worth a word: likely rain or snow, else strong gusts; null for a quiet one. */
export function warning(day: DaysWeather): string | null {
  const chance = day.precipitationChancePercent;
  if (chance !== null && chance >= 30 && day.precipitationMillimeters >= 0.1) {
    return `${isSnow(day.sky) ? 'snow' : 'rain'} ${chance}%`;
  }
  return kmh(day.gustsMetersPerSecond) >= STRONG_GUSTS ? `gusts ${kmh(day.gustsMetersPerSecond)} km/h` : null;
}

const isSnow = (sky: Sky): boolean => sky === 'SNOW' || sky === 'HEAVY_SNOW';

/** `14:00` at the place. */
export function clock(moment: string, timeZone: string): string {
  return new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', timeZone }).format(new Date(moment));
}

/** The day it is at the place, `2026-12-24`. */
export function dayAt(now: Date, timeZone: string): string {
  return new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit', timeZone }).format(now);
}

/** `Today`, `Tomorrow`, `Sat`. */
export function dayName(day: string, now: Date, timeZone: string): string {
  const today = dayAt(now, timeZone);
  if (day === today) return 'Today';
  if (day === addDays(today, 1)) return 'Tomorrow';
  return shortDay(day).split(' ')[0];
}

const HOUR_MS = 3_600_000;

/** How old a forecast is, once it is worth saying (over three hours): `5 h old`, `2 days old`. */
export function age(updatedAt: string | null, now: Date): string | null {
  if (updatedAt === null) return null;
  const hours = Math.floor((now.getTime() - new Date(updatedAt).getTime()) / HOUR_MS);
  if (hours < 3) return null;
  return hours < 48 ? `${hours} h old` : `${Math.floor(hours / 24)} days old`;
}
