import { useCallback, useEffect, useState, type FormEvent } from 'react';
import type { PageProps } from '../shell/Shell.tsx';
import { Chips, ErrorNote, Facts, PageHead, Rows, Sheet } from '../ui/parts.tsx';
import { useApi } from '../useApi.ts';
import { addPlace, findPlaces, getPlaces, promotePlace, removePlace, type FoundPlace, type PlacesAnswer, type WeatherPlace } from './api.ts';
import { Days, Hours, SkySign } from './parts.tsx';
import { age, clock, degrees, kmh, skyWords, windWords } from './words.ts';

/** The weather at each place the owner follows, one at a time (`?place=<id>`; the first without one). */
export function WeatherPage({ token, search, navigate, onSessionExpired }: PageProps) {
  const { busy, error, run, succeeded } = useApi(onSessionExpired);
  const [places, setPlaces] = useState<WeatherPlace[] | null>(null);
  const [adding, setAdding] = useState(false);

  const reload = useCallback(() => run(async () => setPlaces(await getPlaces(token))), [run, token]);
  useEffect(() => void reload(), [reload]);

  const change = async (action: () => Promise<PlacesAnswer>) => {
    const answer = await run(action);
    if (!succeeded(answer) || answer === undefined) return;
    setPlaces(answer.places);
    navigate('/weather');
  };

  const place = places?.find((p) => p.id === search.get('place')) ?? places?.at(0);
  const isFirst = place !== undefined && place.id === places?.at(0)?.id;
  return (
    <>
      <PageHead title="Weather" sub={place === undefined ? 'The forecast for your places' : [place.name, place.region].filter((part) => part !== '').join(', ')}>
        <button className="btn" onClick={() => setAdding(true)}>
          Add a place
        </button>
      </PageHead>
      <ErrorNote message={error} onRetry={() => void reload()} />
      {places === null && error === null && <p className="muted">Loading…</p>}
      {places?.length === 0 && <p className="card muted">No place yet. Add one: the first is the one Home shows.</p>}
      {places !== null && places.length > 1 && place !== undefined && (
        <Chips label="Place" value={place.id} choices={places.map((p) => ({ value: p.id, label: p.name }))} onChange={(id) => navigate(`/weather?place=${id}`)} />
      )}
      {place !== undefined && (
        <>
          <Forecast place={place} />
          <div className="weather-place">
            {!isFirst && (
              <button className="btn quiet" disabled={busy} onClick={() => void change(() => promotePlace(token, place.id))}>
                Show it on Home
              </button>
            )}
            <button className="btn quiet" disabled={busy} onClick={() => confirm(`Stop following ${place.name}?`) && void change(() => removePlace(token, place.id))}>
              Remove {place.name}
            </button>
          </div>
        </>
      )}
      <p className="muted credit">
        <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">
          Weather data by Open-Meteo.com
        </a>
      </p>
      {adding && (
        <AddPlace
          token={token}
          onSessionExpired={onSessionExpired}
          onClose={() => setAdding(false)}
          onAdded={(id) => {
            setAdding(false);
            void reload().then(() => navigate(`/weather?place=${id}`));
          }}
        />
      )}
    </>
  );
}

function Forecast({ place }: { place: WeatherPlace }) {
  const { current, hours, days, timeZone } = place;
  if (current === null) return <p className="card muted">No forecast yet. The hub asks for it again within a quarter of an hour.</p>;
  const now = new Date();
  const [today, old] = [days.at(0), age(place.updatedAt, now)];
  return (
    <>
      <section className="card" aria-label="Now">
        <div className="weather-now">
          <span className="number">
            <SkySign sky={current.sky} daylight={current.daylight} /> {degrees(current.temperatureCelsius)}
          </span>
          <span>
            {skyWords(current.sky)}, feels like {degrees(current.feelsLikeCelsius)}
            {old !== null && (
              <>
                <br />
                <span className="warn">The forecast is {old}: Open-Meteo gave no newer one.</span>
              </>
            )}
          </span>
        </div>
        <Facts
          facts={[
            ['Wind', windWords(current.wind)],
            ['Strongest gust today', today === undefined ? null : `${kmh(today.gustsMetersPerSecond)} km/h`],
            ['Rain or snow today', today === undefined ? null : `${today.precipitationMillimeters.toFixed(1)} mm`],
            ['Sun', today?.sunriseAt && today.sunsetAt ? `${clock(today.sunriseAt, timeZone)} to ${clock(today.sunsetAt, timeZone)}` : null],
            ['UV index', today === undefined || today.uvIndex === null ? null : String(Math.round(today.uvIndex))],
          ]}
        />
      </section>
      <section className="card weather-card" aria-label="By the hour">
        <h3>By the hour, wind in km/h</h3>
        <Hours hours={hours} timeZone={timeZone} wind />
      </section>
      <section className="card weather-card" aria-label="The week">
        <h3>The week</h3>
        <Days days={days} timeZone={timeZone} now={now} />
      </section>
    </>
  );
}

function AddPlace({ token, onSessionExpired, onClose, onAdded }: { token: string; onSessionExpired: () => void; onClose: () => void; onAdded: (id: string) => void }) {
  const { busy, error, setError, run, succeeded } = useApi(onSessionExpired);
  const [name, setName] = useState('');
  const [found, setFound] = useState<FoundPlace[] | null>(null);

  const find = async (event: FormEvent) => {
    event.preventDefault();
    const answer = await run(() => findPlaces(token, name));
    if (answer === undefined) return;
    setFound(answer.places);
    if (answer.problem !== null) setError(`${answer.problem}. Try again shortly.`);
  };
  const add = async (place: FoundPlace) => {
    const answer = await run(() => addPlace(token, place));
    if (succeeded(answer) && answer?.place) onAdded(answer.place.id);
  };

  return (
    <Sheet title="Add a place" onClose={onClose}>
      <form className="find-place" onSubmit={(e) => void find(e)}>
        <input type="search" aria-label="Name of the place" placeholder="A town, a mountain, a lake" value={name} onChange={(e) => setName(e.target.value)} maxLength={100} autoFocus required />
        <button className="btn" disabled={busy}>
          Find
        </button>
      </form>
      <ErrorNote message={error} />
      {found !== null && error === null && (
        <Rows
          empty="Nothing found by this name."
          rows={found.map((p, i) => ({
            key: String(i),
            title: p.name,
            sub: p.region,
            end: (
              <button className="btn" disabled={busy} aria-label={`Add ${p.name}, ${p.region}`} onClick={() => void add(p)}>
                Add
              </button>
            ),
          }))}
        />
      )}
    </Sheet>
  );
}
