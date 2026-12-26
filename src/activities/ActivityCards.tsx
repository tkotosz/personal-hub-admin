import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { SessionExpired } from '../api.ts';
import { useAvailable } from '../available.ts';
import { sportName } from '../ui/format.ts';
import { ErrorNote } from '../ui/parts.tsx';
import { SkySign } from '../weather/parts.tsx';
import { degrees } from '../weather/words.ts';
import { inGroups, isRecent, loadDetails, loadPhotosOf, type CardDetails, type CardPhotos } from './cardDetails.ts';
import { dayAndTime, firsts, numbers } from './cardWords.ts';
import { isVirtual } from './filters.ts';
import type { Overview } from './overview.ts';
import { decoded } from './polyline.ts';
import { SportSign } from './SportSign.tsx';
import type { StillMap } from './stillMap.ts';

/** What the cards were told, for as long as the app is open: coming back to them shows them as they were, at the same height. */
const details = new Map<string, CardDetails>();
const photos = new Map<string, CardPhotos>();

/** How far from the screen a card gets its details and its map. */
const NEAR = '800px';

type Props = { activities: Overview[]; token: string; onOpen: (id: string) => void; onSessionExpired: () => void };

/**
 * Activities as cards, each with its route on a map. A card has its name and numbers at once; the rest is asked for in
 * groups, when one of the group comes near the screen.
 */
export function ActivityCards({ activities, token, onOpen, onSessionExpired }: Props) {
  const drawing = useRef<Promise<StillMap> | null>(null);
  // MapLibre comes with the first map, and the hidden map goes with the cards.
  const stillMap = useCallback(() => (drawing.current ??= import('./stillMap.ts').then(({ StillMap }) => new StillMap())), []);
  useEffect(
    () => () => {
      void drawing.current?.then((map) => map.close()).catch(() => undefined);
      drawing.current = null;
    },
    [],
  );
  const groups = useMemo(() => inGroups(activities), [activities]);
  return (
    <>
      <div className="act-cards">
        {groups.map((group) => (
          <CardGroup key={group.map((a) => a.id).join()} activities={group} token={token} onOpen={onOpen} onSessionExpired={onSessionExpired} stillMap={stillMap} />
        ))}
      </div>
      {activities.length > 0 && (
        <p className="muted credit act-credit">
          Maps © <a href="https://openfreemap.org" target="_blank" rel="noreferrer">OpenFreeMap</a> © <a href="https://www.openmaptiles.org/" target="_blank" rel="noreferrer">OpenMapTiles</a>, data from{' '}
          <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a>. <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">Weather data by Open-Meteo.com</a>
        </p>
      )}
    </>
  );
}

function CardGroup({ activities, token, onOpen, onSessionExpired, stillMap }: Props & { stillMap: () => Promise<StillMap> }) {
  const box = useRef<HTMLDivElement>(null);
  const hasPhotos = useAvailable().queries.has('photos');
  const [isNear, setIsNear] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [, setAnswers] = useState(0); // the answers are in the maps above: this draws them
  const [arePhotosIn, setArePhotosIn] = useState(false);

  useEffect(() => {
    if (box.current === null) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting)) return;
        observer.disconnect();
        setIsNear(true);
      },
      { rootMargin: NEAR },
    );
    for (const card of box.current.children) observer.observe(card);
    return () => observer.disconnect();
  }, []);

  const load = useCallback(async () => {
    setError(null);
    const answered = <T,>(kept: Map<string, T>, loaded: Map<string, T>) => {
      for (const [id, one] of loaded) kept.set(id, one);
      setAnswers((n) => n + 1);
    };
    const failed = (e: unknown, words?: (message: string) => string) => {
      if (e instanceof SessionExpired) onSessionExpired();
      else if (words !== undefined) setError(words(e instanceof Error ? e.message : String(e)));
    };
    const unknown = activities.filter((a) => !details.has(a.id) || isRecent(a, Date.now())).map((a) => a.id);
    const withoutPhotos = hasPhotos ? activities.filter((a) => !photos.has(a.id)) : [];
    const askDetails = async () => {
      if (unknown.length > 0) answered(details, await loadDetails(token, unknown));
    };
    const askPhotos = async () => {
      if (withoutPhotos.length > 0) answered(photos, await loadPhotosOf(token, withoutPhotos));
    };
    await Promise.all([
      askDetails().catch((e: unknown) => failed(e, (message) => `Maps, weather and firsts: ${message}`)),
      // without its photos a card is still whole
      askPhotos().catch((e: unknown) => failed(e)).then(() => setArePhotosIn(true)),
    ]);
  }, [activities, token, hasPhotos, onSessionExpired]);
  useEffect(() => {
    if (isNear) void load();
  }, [isNear, load]);

  return (
    <>
      {error !== null && <div className="act-error"><ErrorNote message={error} onRetry={() => void load()} /></div>}
      <div className="act-group" ref={box}>
        {activities.map((a) => (
          <ActivityCard key={a.id} activity={a} details={details.get(a.id)} photos={photos.get(a.id) ?? (arePhotosIn ? null : undefined)} onOpen={onOpen} stillMap={stillMap} />
        ))}
      </div>
    </>
  );
}

/** `photos` is null when there is nothing to know of them, undefined until that is known. */
type CardProps = { activity: Overview; details?: CardDetails; photos?: CardPhotos | null; onOpen: (id: string) => void; stillMap: () => Promise<StillMap> };

function ActivityCard({ activity, details, photos, onOpen, stillMap }: CardProps) {
  const isDrawn = activity.ends !== null && (details === undefined || details.route.length > 0);
  const sport = (
    <span className="act-sport">
      <SportSign sport={activity.sport} />
      {sportName(activity.sport)}
    </span>
  );
  const strip = photos != null && photos.count > 0 && <PhotoStrip photos={photos} />;
  const weather = details?.weather ?? null;
  // a virtual ride has no map
  const Picture = isVirtual(activity.sport) ? RouteLine : RoutePicture;
  const isNew = details === undefined ? [] : firsts(details);
  return (
    <a
      className="card act"
      href={`/activities?activity=${encodeURIComponent(activity.id)}`}
      onClick={(e) => {
        e.preventDefault();
        onOpen(activity.id);
      }}
    >
      {isDrawn && (
        <div className={`act-picture${isVirtual(activity.sport) ? ' virtual' : ''}`}>
          {/* once it is known whether photos lie on it: the route leaves room for them */}
          {details !== undefined && photos !== undefined && <Picture id={activity.id} route={details.route} bottom={strip === false ? 44 : 70} stillMap={stillMap} />}
          {sport}
          {strip}
        </div>
      )}
      <div className="act-body">
        {!isDrawn && sport}
        <div>
          <h2>{activity.name}</h2>
          <p className="muted">
            {dayAndTime(activity.startedAt, new Date())}
            {details?.place != null && ` · ${details.place}`}
            {weather !== null && (
              <>
                {' · '}
                <span className="act-weather">
                  {weather.sky !== 'UNKNOWN' && <SkySign sky={weather.sky} daylight={weather.daylight} />} {degrees(weather.temperatureCelsius)}
                </span>
              </>
            )}
          </p>
        </div>
        <div className="act-numbers">
          {numbers(activity).map(({ value, of }) => (
            <div key={of}>
              <b>{value}</b>
              <span>{of}</span>
            </div>
          ))}
        </div>
        {isNew.length > 0 && (
          <div className="act-firsts">
            {isNew.map(({ of, words }) => (
              <div key={of}>
                <i aria-hidden="true">{of === 'summits' ? '▲' : '★'}</i>
                <span>{words}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </a>
  );
}

/** Up to three photos; the last one says how many more there are. */
function PhotoStrip({ photos: { count, thumbnails } }: { photos: CardPhotos }) {
  const more = count - thumbnails.length;
  return (
    <div className="act-photos" role="img" aria-label={count === 1 ? '1 photo' : `${count} photos`}>
      {thumbnails.map((thumbnail, i) => (
        <span key={i}>
          {thumbnail !== null && <img src={`data:image/webp;base64,${thumbnail}`} alt="" />}
          {more > 0 && i === thumbnails.length - 1 && <em>+{more + 1}</em>}
        </span>
      ))}
    </div>
  );
}

/** The route on a map, as a still picture drawn when the card comes near; the plain line when it can't be. */
function RoutePicture({ id, route, bottom, stillMap }: { id: string; route: string[]; bottom: number; stillMap: () => Promise<StillMap> }) {
  const box = useRef<HTMLDivElement>(null);
  const [address, setAddress] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    const container = box.current;
    if (container === null) return;
    let isGone = false;
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting)) return;
        observer.disconnect();
        const { width, height } = container.getBoundingClientRect();
        const color = getComputedStyle(container).getPropertyValue('--activities').trim();
        stillMap()
          .then((map) => map.picture({ id, route, color, width: Math.round(width), height: Math.round(height), padding: { top: 22, left: 30, right: 30, bottom } }, () => !isGone))
          .then((picture) => !isGone && setAddress(picture), () => !isGone && setAddress(null));
      },
      { rootMargin: NEAR },
    );
    observer.observe(container);
    return () => {
      isGone = true;
      observer.disconnect();
    };
  }, [id, route, bottom, stillMap]);
  return (
    <div ref={box} className="act-map">
      {address === null && <RouteLine route={route} bottom={bottom} />}
      {address != null && <img src={address} alt="The route on a map" onLoad={(e) => e.currentTarget.classList.add('shown')} />}
    </div>
  );
}

const WIDTH = 360;
const HEIGHT = 184;

/** Only the line of a route: of one in a game's world, or without the map. */
function RouteLine({ route, bottom }: { route: string[]; bottom: number }) {
  const lines = useMemo(() => {
    const all = route.map(decoded);
    const places = all.flat();
    const latitudes = places.map(([, latitude]) => latitude);
    const [south, north] = [Math.min(...latitudes), Math.max(...latitudes)];
    const narrower = Math.cos((((south + north) / 2) * Math.PI) / 180);
    const xs = places.map(([longitude]) => longitude * narrower);
    const [west, east] = [Math.min(...xs), Math.max(...xs)];
    const [top, side] = [22, 30];
    const scale = Math.min((WIDTH - 2 * side) / Math.max(east - west, 1e-6), (HEIGHT - top - bottom) / Math.max(north - south, 1e-6));
    const left = (WIDTH - (east - west) * scale) / 2;
    const above = top + (HEIGHT - top - bottom - (north - south) * scale) / 2;
    return all.map((line) => line.map(([longitude, latitude]) => `${(left + (longitude * narrower - west) * scale).toFixed(1)},${(above + (north - latitude) * scale).toFixed(1)}`).join(' '));
  }, [route, bottom]);
  return (
    <svg className="act-line" viewBox={`0 0 ${WIDTH} ${HEIGHT}`} role="img" aria-label="The route">
      {lines.map((points, i) => (
        <polyline key={i} points={points} />
      ))}
    </svg>
  );
}
