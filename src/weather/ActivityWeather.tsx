import type { Sky, Wind } from './api.ts';
import { SkySign } from './parts.tsx';
import { compass, degrees, kmh, skyWords, temperatures } from './words.ts';

/** The weather an activity had, from the activities service: averages along its track. */
export type ActivityWeather = {
  temperatureCelsius: number;
  lowestCelsius: number;
  highestCelsius: number;
  feelsLikeCelsius: number;
  /** Rain or snow when it fell at any time; `UNKNOWN` until it is looked up. */
  sky: Sky;
  daylight: boolean;
  wind: Wind;
};

/** Two more of an opened activity's numbers (`.stats`). */
export function WeatherStats({ weather }: { weather: ActivityWeather }) {
  const { temperatureCelsius, lowestCelsius, highestCelsius, feelsLikeCelsius, sky, daylight, wind } = weather;
  const known = sky !== 'UNKNOWN';
  return (
    <>
      <div>
        <b>
          {known && <SkySign sky={sky} daylight={daylight} />} {temperatures(temperatureCelsius, lowestCelsius, highestCelsius)}
        </b>
        <span>
          {known && `${skyWords(sky)}, `}felt like {degrees(feelsLikeCelsius)}
        </span>
      </div>
      <div>
        <b>
          {kmh(wind.metersPerSecond)} km/h {compass(wind.directionDegrees)}
        </b>
        <span>wind, gusts {kmh(wind.gustsMetersPerSecond)}</span>
      </div>
    </>
  );
}

/** The license asks for it wherever the data is shown. */
export function WeatherCredit() {
  return (
    <p className="muted credit">
      <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">
        Weather data by Open-Meteo.com
      </a>
    </p>
  );
}
