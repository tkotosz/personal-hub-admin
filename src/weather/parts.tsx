import { clock, dayName, degrees, kmh, skySign, skyWords, type Sky } from '@tkotosz/adventure-kit/words';
import type { DailyWeather, HourlyWeather } from './api.ts';

export function SkySign({ sky, daylight = true }: { sky: Sky; daylight?: boolean }) {
  return (
    <span className="sky" role="img" aria-label={skyWords(sky)}>
      {skySign(sky, daylight)}
    </span>
  );
}

/** Likely enough to be worth its place. */
const chance = (percent: number | null): string => (percent !== null && percent >= 10 ? `${percent}%` : '');

/** Hours beside each other, scrolled sideways when there are more than fit. */
export function Hours({ hours, timeZone, wind = false }: { hours: HourlyWeather[]; timeZone: string; wind?: boolean }) {
  return (
    <ol className={wind ? 'hours scrolled' : 'hours'} aria-label="The next hours" tabIndex={wind ? 0 : undefined}>
      {hours.map((h) => (
        <li key={h.startsAt}>
          <span className="muted">{clock(h.startsAt, timeZone)}</span>
          <SkySign sky={h.sky} daylight={h.daylight} />
          <b>{degrees(h.temperatureCelsius)}</b>
          <span className="wet">{chance(h.precipitationChancePercent)}</span>
          {wind && (
            <span className="muted">
              {/* the arrow flies with the wind, so away from where it comes */}
              <span className="arrow" style={{ transform: `rotate(${h.wind.directionDegrees + 180}deg)` }} aria-hidden="true">
                ↑
              </span>
              {kmh(h.wind.metersPerSecond)}
            </span>
          )}
        </li>
      ))}
    </ol>
  );
}

/** Days under each other, each with its lowest and highest on one scale over all of them. */
export function Days({ days, timeZone, now }: { days: DailyWeather[]; timeZone: string; now: Date }) {
  const lowest = Math.min(...days.map((d) => d.lowCelsius));
  const span = Math.max(1, Math.max(...days.map((d) => d.highCelsius)) - lowest);
  const at = (celsius: number): string => `${((celsius - lowest) / span) * 100}%`;
  return (
    <ol className="weather-days" aria-label="The coming days">
      {days.map((d) => (
        <li key={d.day}>
          <span className="name">{dayName(d.day, now, timeZone)}</span>
          <SkySign sky={d.sky} />
          <span className="wet">{chance(d.precipitationChancePercent)}</span>
          <span className="muted">{degrees(d.lowCelsius)}</span>
          <span className="range" aria-hidden="true">
            <span style={{ left: at(d.lowCelsius), right: `calc(100% - ${at(d.highCelsius)})` }} />
          </span>
          <b>{degrees(d.highCelsius)}</b>
        </li>
      ))}
    </ol>
  );
}
