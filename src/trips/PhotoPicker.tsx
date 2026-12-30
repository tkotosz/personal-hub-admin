import { memo, useCallback, useEffect, useState } from 'react';
import { listPhotos, type Photo } from '../photos/api.ts';
import { count } from '../ui/format.ts';
import { ErrorNote, Sheet } from '../ui/parts.tsx';
import { useApi } from '../useApi.ts';
import { clock } from '../weather/words.ts';
import type { TripDay } from './api.ts';

/** As many as the service takes for a day. */
const MOST = 50;
const A_PAGE = 100;

/**
 * Every photo of a day, the ones on the page marked: a tap adds one or takes it away. Closing it in any way gives the choice, so
 * a wrong tap beside it loses nothing.
 */
export function PhotoPicker({ day, timeZone, token, onSessionExpired, onDone }: { day: TripDay; timeZone: string; token: string; onSessionExpired: () => void; onDone: (chosen: string[] | null) => void }) {
  const { error, run } = useApi(onSessionExpired);
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [isAll, setIsAll] = useState(false);
  const [picked, setPicked] = useState<ReadonlySet<string>>(() => new Set(day.photos.map((p) => p.id)));
  const load = useCallback(
    (isGone: () => boolean) =>
      run(async () => {
        let after: string | null = null;
        const found: Photo[] = [];
        do {
          const page = await listPhotos(token, { from: day.startsAt, to: day.endsAt }, A_PAGE, after);
          if (isGone()) return;
          found.push(...page.nodes);
          // the first ones of the day first
          setPhotos(found.toReversed());
          after = page.pageInfo.hasNextPage ? page.pageInfo.endCursor : null;
        } while (after !== null);
        setIsAll(true);
      }),
    [run, token, day.startsAt, day.endsAt],
  );
  useEffect(() => {
    let isGone = false;
    void load(() => isGone);
    return () => {
      isGone = true;
    };
  }, [load]);

  const turn = useCallback((id: string) => {
    setPicked((now) => {
      if (now.has(id)) return new Set([...now].filter((other) => other !== id));
      return now.size >= MOST ? now : new Set([...now, id]);
    });
  }, []);
  const done = useCallback(() => {
    const before = day.photos.map((p) => p.id);
    const isSame = before.length === picked.size && before.every((id) => picked.has(id));
    onDone(isSame ? null : [...picked]);
  }, [day.photos, picked, onDone]);

  return (
    <Sheet title={`Photos of day ${day.number}`} onClose={done}>
      <p className="muted trip-how" role="status">
        {count(picked.size)} of {count(day.photoCount)} shown. {picked.size >= MOST ? 'A day has room for 50.' : 'Tap to add or take away.'}
      </p>
      <ErrorNote message={error} onRetry={() => void load(() => false)} />
      <div className="trip-picks">
        {photos.map((p) => (
          <Pick key={p.id} photo={p} isPicked={picked.has(p.id)} timeZone={timeZone} onTurn={turn} />
        ))}
      </div>
      {!isAll && error === null && <p className="muted">Loading the photos…</p>}
      <div className="trip-done">
        <button className="btn primary" onClick={done}>
          Done
        </button>
      </div>
    </Sheet>
  );
}

/** On its own, so that a tap draws one of the 250 again and not all. */
const Pick = memo(function Pick({ photo, isPicked, timeZone, onTurn }: { photo: Photo; isPicked: boolean; timeZone: string; onTurn: (id: string) => void }) {
  return (
    <button type="button" aria-pressed={isPicked} aria-label={`${photo.kind === 'VIDEO' ? 'Video' : 'Photo'} at ${clock(photo.takenAt, timeZone)}`} onClick={() => onTurn(photo.id)}>
      {photo.thumbnail !== null && <img loading="lazy" decoding="async" alt="" src={`data:image/webp;base64,${photo.thumbnail}`} />}
      {photo.kind === 'VIDEO' && <span className="trip-video" aria-hidden="true">▶</span>}
      <i aria-hidden="true">✓</i>
    </button>
  );
});
