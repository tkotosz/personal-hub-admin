import { memo, useCallback, useEffect, useState } from 'react';
import { listPhotos, type Photo } from '../photos/api.ts';
import { count } from '../ui/format.ts';
import { ErrorNote, Sheet } from '../ui/parts.tsx';
import { useApi } from '../useApi.ts';
import { clock } from '../weather/words.ts';

/** As many as the service takes for a day or an outing. */
const MOST = 50;
const A_PAGE = 100;

/** What the photos are of: a `day` or an `outing`, from when to when, the ones on the page, and how many there are. */
export type PhotosOf = { title: string; what: 'day' | 'outing'; startsAt: string; endsAt: string; timeZone: string; chosen: string[]; count: number };

/**
 * Every photo of a day or an outing, the ones on the page marked: a tap adds one or takes it away. `onPick` is told each choice, null
 * for the one there was: the page saves the last one however the picker is closed, so a tap beside it and Back lose nothing.
 */
export function PhotoPicker({ of, token, onSessionExpired, onPick, onClose }: { of: PhotosOf; token: string; onSessionExpired: () => void; onPick: (chosen: string[] | null) => void; onClose: () => void }) {
  const { error, run } = useApi(onSessionExpired);
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [isAll, setIsAll] = useState(false);
  const [picked, setPicked] = useState<ReadonlySet<string>>(() => new Set(of.chosen));
  const load = useCallback(
    (isGone: () => boolean) =>
      run(async () => {
        let after: string | null = null;
        const found: Photo[] = [];
        do {
          const page = await listPhotos(token, { from: of.startsAt, to: of.endsAt }, A_PAGE, after);
          if (isGone()) return;
          found.push(...page.nodes);
          // the first ones first
          setPhotos(found.toReversed());
          after = page.pageInfo.hasNextPage ? page.pageInfo.endCursor : null;
        } while (after !== null);
        setIsAll(true);
      }),
    [run, token, of.startsAt, of.endsAt],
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
  useEffect(() => {
    const isSame = of.chosen.length === picked.size && of.chosen.every((id) => picked.has(id));
    onPick(isSame ? null : [...picked]);
    // the page's own function, another one at each draw
  }, [picked]);

  return (
    <Sheet title={of.title} onClose={onClose}>
      <p className="muted trip-how" role="status">
        {count(picked.size)} of {count(of.count)} shown. {picked.size >= MOST ? `${of.what === 'day' ? 'A day' : 'An outing'} has room for ${MOST}.` : 'Tap to add or take away.'}
      </p>
      <ErrorNote message={error} onRetry={() => void load(() => false)} />
      <div className="trip-picks">
        {photos.map((p) => (
          <Pick key={p.id} photo={p} isPicked={picked.has(p.id)} timeZone={of.timeZone} onTurn={turn} />
        ))}
      </div>
      {!isAll && error === null && <p className="muted">Loading the photos…</p>}
      <div className="trip-done">
        <button className="btn primary" onClick={onClose}>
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
