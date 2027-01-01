import { Picture, PicturesFrom } from '@tkotosz/adventure-kit/ui';
import { useEffect, useState } from 'react';
import { ErrorNote } from '../ui/parts.tsx';
import { useApi } from '../useApi.ts';
import { videoLength } from '../videos/api.ts';
import { listPhotos, type Photo, type PhotoPage } from './api.ts';
import { useOwnPictures } from './useOwnPictures.ts';

/** Thumbnails side by side; a tap opens the photo in Google Photos. */
export function PhotoGrid({ photos, token }: { photos: Photo[]; token: string }) {
  const pictures = useOwnPictures(token);
  return (
    <PicturesFrom pictures={pictures}>
      <div className="photos">
        {photos.map((p) => {
          const label = `${p.description ?? p.fileName}, ${new Date(p.takenAt).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })}`;
          return (
            <a key={p.id} href={p.link} target="_blank" rel="noreferrer" title={label} aria-label={label}>
              <SmallPicture photo={p} />
              {p.kind === 'VIDEO' && <span className="length">▶{p.durationSeconds === null ? '' : ` ${videoLength(p.durationSeconds)}`}</span>}
            </a>
          );
        })}
      </div>
    </PicturesFrom>
  );
}

/** The name of the file where there is no picture, or it can't be loaded. */
function SmallPicture({ photo }: { photo: Photo }) {
  const [hasFailed, setHasFailed] = useState(false);
  return photo.thumbnailPath === null || hasFailed ? <span className="muted">{photo.fileName}</span> : <Picture photo={photo} alt="" onFail={() => setHasFailed(true)} />;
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
      <PhotoGrid photos={page.nodes} token={token} />
      {page.pageInfo.hasNextPage && (
        <button className="btn more" disabled={busy} onClick={() => void loadMore()}>
          Load more
        </button>
      )}
    </section>
  );
}
