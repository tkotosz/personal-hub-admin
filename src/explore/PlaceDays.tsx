import { sportName } from '@tkotosz/adventure-kit/words';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useAvailable } from '../available.ts';
import type { Photo } from '../photos/api.ts';
import { PhotoGrid } from '../photos/PhotoGrid.tsx';
import { ErrorNote } from '../ui/parts.tsx';
import { useApi } from '../useApi.ts';
import { loadDays, loadPhotos, type Day, type DayPlace, type Days, type FilterInput } from './api.ts';
import { dayText, many } from './places.ts';

type Props = { place: DayPlace; filter: FilterInput; token: string; navigate: (to: string) => void; onSessionExpired: () => void };

const AT_ONCE = 20;

/** The days as they were left, for coming back from an activity. */
const kept = new Map<string, Days>();

/** The days at a region, a town or a summit, the latest first, more of them on a tap. Mount it anew (`key`) for another filter. */
export function PlaceDays({ place, filter, token, navigate, onSessionExpired }: Props) {
  const { busy, error, run } = useApi(onSessionExpired);
  // Of the place and filter it was mounted with.
  const [asked] = useState({ place, filter, key: `${place.at} ${place.id} ${JSON.stringify(filter)}` });
  const [days, setDays] = useState(() => kept.get(asked.key));
  const show = useCallback(
    (next: Days) => {
      kept.set(asked.key, next);
      setDays(next);
    },
    [asked],
  );

  const loadFirst = useCallback(
    () =>
      run(async () => {
        const first = await loadDays(token, asked.place, asked.filter, AT_ONCE, 0);
        // Nothing is new: the list stays as long as it was.
        const before = kept.get(asked.key);
        const isSame = before !== undefined && before.totalCount === first.totalCount && JSON.stringify(before.nodes.slice(0, first.nodes.length)) === JSON.stringify(first.nodes);
        if (!isSame) show(first);
      }),
    [run, token, asked, show],
  );
  useEffect(() => void loadFirst(), [loadFirst]);
  const loadMore = (shown: Days) =>
    run(async () => {
      const next = await loadDays(token, asked.place, asked.filter, AT_ONCE, shown.nodes.length);
      const known = new Set(shown.nodes.map((d) => d.day));
      show({ totalCount: next.totalCount, nodes: [...shown.nodes, ...next.nodes.filter((d) => !known.has(d.day))] });
    });

  return (
    <section aria-label="Days">
      {days === undefined && error === null && <p className="muted">Loading the days…</p>}
      {days?.nodes.map((d) => <OneDay key={d.day} day={d} token={token} navigate={navigate} onSessionExpired={onSessionExpired} />)}
      <ErrorNote message={error} onRetry={() => void (days === undefined ? loadFirst() : loadMore(days))} />
      {days !== undefined && error === null && days.nodes.length < days.totalCount && (
        <button className="btn more" disabled={busy} onClick={() => void loadMore(days)}>
          Show more days
        </button>
      )}
    </section>
  );
}

/** A day with its activities, each of which opens, and its photos. */
function OneDay({ day, token, navigate, onSessionExpired }: { day: Day; token: string; navigate: (to: string) => void; onSessionExpired: () => void }) {
  const hasPhotos = useAvailable().queries.has('photo');
  const more = day.photoCount - (hasPhotos ? day.photoIds.length : 0);
  return (
    <article className="card day" aria-label={dayText(day.day)}>
      <h3>{dayText(day.day)}</h3>
      {day.activities.length > 0 && (
        <div className="rows">
          {day.activities.map((a) => {
            const to = `/activities?activity=${encodeURIComponent(a.id)}`;
            return (
              <a
                key={a.id}
                className="r link"
                href={to}
                onClick={(e) => {
                  e.preventDefault();
                  navigate(to);
                }}
              >
                <div className="t">
                  <b>{a.name}</b>
                  <span>{sportName(a.sport)}</span>
                </div>
              </a>
            );
          })}
        </div>
      )}
      {hasPhotos && day.photoIds.length > 0 && <DayPhotos ids={day.photoIds} token={token} onSessionExpired={onSessionExpired} />}
      {more > 0 && <p className="muted more-photos">{day.photoCount === more ? many(more, 'photo', 'photos') : `and ${many(more, 'more photo', 'more photos')}`}</p>}
    </article>
  );
}

/** The photos shown so far, by id. */
const seen = new Map<string, Photo>();
const known = (ids: string[]) => ids.flatMap((id) => seen.get(id) ?? []);

/** A day's photos, asked for when the day comes near the screen: they are most of the data. */
function DayPhotos({ ids, token, onSessionExpired }: { ids: string[]; token: string; onSessionExpired: () => void }) {
  const { error, run } = useApi(onSessionExpired);
  const [photos, setPhotos] = useState(() => (ids.every((id) => seen.has(id)) ? known(ids) : null));
  const box = useRef<HTMLDivElement>(null);
  const [asked] = useState(ids);
  const load = useCallback(
    () =>
      run(async () => {
        for (const photo of await loadPhotos(token, asked)) seen.set(photo.id, photo);
        setPhotos(known(asked));
      }),
    [run, token, asked],
  );
  useEffect(() => {
    if (photos !== null || box.current === null) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting)) return;
        observer.disconnect();
        void load();
      },
      { rootMargin: '400px' },
    );
    observer.observe(box.current);
    return () => observer.disconnect();
  }, [photos, load]);

  if (photos !== null) return <PhotoGrid photos={photos} />;
  if (error !== null) return <ErrorNote message={`Photos: ${error}`} onRetry={() => void load()} />;
  return (
    <div ref={box} className="photos" aria-hidden="true">
      {ids.map((id) => (
        <span key={id} className="awaited" />
      ))}
    </div>
  );
}
