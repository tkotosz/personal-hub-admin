import { useEffect, useState } from 'react';
import { ErrorNote } from '../ui/parts.tsx';
import { useApi } from '../useApi.ts';
import { videoLength } from '../videos/api.ts';
import { listPhotos, type Photo, type PhotoPage } from './api.ts';

/** Thumbnails side by side; a tap opens the photo in Google Photos. */
export function PhotoGrid({ photos }: { photos: Photo[] }) {
  return (
    <div className="photos">
      {photos.map((p) => {
        const label = `${p.description ?? p.fileName}, ${new Date(p.takenAt).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })}`;
        return (
          <a key={p.id} href={p.link} target="_blank" rel="noreferrer" title={label} aria-label={label}>
            {p.thumbnail === null ? <span className="muted">{p.fileName}</span> : <img src={`data:image/webp;base64,${p.thumbnail}`} alt="" />}
            {p.kind === 'VIDEO' && <span className="length">▶{p.durationSeconds === null ? '' : ` ${videoLength(p.durationSeconds)}`}</span>}
          </a>
        );
      })}
    </div>
  );
}

const FIRST = 24;

/**
 * The photos taken between two moments, on the page of what happened then (an activity). Nothing is
 * shown when there are none.
 */
export function PhotosDuring({ from, to, token, onSessionExpired }: { from: string; to: string; token: string; onSessionExpired: () => void }) {
  const { busy, error, run } = useApi(onSessionExpired);
  const [page, setPage] = useState<PhotoPage | null>(null);
  useEffect(() => {
    void run(async () => setPage(await listPhotos(token, { from, to }, FIRST, null)));
  }, [run, token, from, to]);

  const loadMore = () =>
    run(async () => {
      if (page === null) return;
      const next = await listPhotos(token, { from, to }, FIRST, page.pageInfo.endCursor);
      setPage({ ...next, nodes: [...page.nodes, ...next.nodes] });
    });

  if (error !== null) return <ErrorNote message={`Photos: ${error}`} />;
  if (page === null || page.nodes.length === 0) return null;
  return (
    <section className="card" aria-label="Photos">
      <h3 style={{ marginTop: 0 }}>{page.totalCount === 1 ? '1 photo' : `${page.totalCount} photos`}</h3>
      <PhotoGrid photos={page.nodes} />
      {page.pageInfo.hasNextPage && (
        <button className="btn more" disabled={busy} onClick={() => void loadMore()}>
          Load more
        </button>
      )}
    </section>
  );
}
