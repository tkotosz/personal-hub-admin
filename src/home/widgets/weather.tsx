import { age, degrees, skyWords, warning, windWords } from '@tkotosz/adventure-kit/words';
import { CURRENT, DAY, HOUR, type WeatherPlace } from '../../weather/api.ts';
import { Days, Hours, SkySign } from '../../weather/parts.tsx';
import { Tile } from '../../ui/parts.tsx';
import { defineWidget } from '../widget.ts';

type Answer = { weather: WeatherPlace | null };

const nothing = ({ weather }: Answer) => <Tile big="–" sub={weather === null ? 'add a place to begin' : `no forecast for ${weather.name} yet`} />;

export const weatherWidgets = [
  defineWidget<Answer>({
    id: 'weather.now',
    service: 'weather',
    title: 'Weather',
    description: 'The temperature and the sky now, and what today brings',
    shape: 'tile',
    query: `query WeatherNow { weather { name timeZone updatedAt ${CURRENT} days { ${DAY} } } }`,
    draw: (data, _option, now) => {
      const { weather } = data;
      if (weather === null || weather.current === null) return nothing(data);
      const { current, days } = weather;
      const today = days.at(0);
      const old = age(weather.updatedAt, now);
      const rest = old ?? (today === undefined ? null : warning(today)) ?? skyWords(current.sky);
      return (
        <Tile
          big={
            <>
              <SkySign sky={current.sky} daylight={current.daylight} /> {degrees(current.temperatureCelsius)}
            </>
          }
          sub={`${today === undefined ? '' : `${degrees(today.lowCelsius)} to ${degrees(today.highCelsius)} · `}${rest}`}
        />
      );
    },
    link: () => '/weather',
  }),
  defineWidget<Answer>({
    id: 'weather.days',
    service: 'weather',
    title: 'Weather ahead',
    description: 'Now, the next hours and the coming days',
    shape: 'visual',
    query: `query WeatherAhead { weather { name timeZone updatedAt ${CURRENT} hours(first: 7) { ${HOUR} } days { ${DAY} } } }`,
    draw: (data, _option, now) => {
      const { weather } = data;
      if (weather === null || weather.current === null) return nothing(data);
      const { current, hours, days, timeZone } = weather;
      const old = age(weather.updatedAt, now);
      return (
        <div className="weather-ahead">
          <div className="weather-now">
            <span className="big">
              <SkySign sky={current.sky} daylight={current.daylight} /> {degrees(current.temperatureCelsius)}
            </span>
            <span className="sub">
              {weather.name}
              {old !== null && ` · ${old}`}
              <br />
              feels like {degrees(current.feelsLikeCelsius)} · {windWords(current.wind)}
            </span>
          </div>
          {/* the hour it is shows in "now" already */}
          <Hours hours={hours.slice(1)} timeZone={timeZone} />
          <Days days={days.slice(0, 4)} timeZone={timeZone} now={now} />
        </div>
      );
    },
    link: () => '/weather',
  }),
];
