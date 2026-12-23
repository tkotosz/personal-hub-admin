import type { Wind } from './api.ts';
import { compass, degrees, kmh, temperatures } from './words.ts';

/** The weather an activity had, from the activities service: averages along its track. */
export type ActivityWeather = { temperatureCelsius: number; lowestCelsius: number; highestCelsius: number; feelsLikeCelsius: number; wind: Wind };

/** Two more of an opened activity's numbers (`.stats`). */
export function WeatherStats({ weather: { temperatureCelsius, lowestCelsius, highestCelsius, feelsLikeCelsius, wind } }: { weather: ActivityWeather }) {
  return (
    <>
      <div>
        <b>{temperatures(temperatureCelsius, lowestCelsius, highestCelsius)}</b>
        <span>felt like {degrees(feelsLikeCelsius)}</span>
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
