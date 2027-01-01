import { mosaicOf } from './mosaic.ts';
import { Picture, type PhotoShown } from './pictures.tsx';

type Photos = { photos: PhotoShown[]; mainId: string | null | undefined; onPhoto: (photo: PhotoShown) => void };

/** The photos of a day or a stage, however many: a few with the number of the others, or on a phone all in one row. Nothing without photos. */
export function Gallery({ isWide, ...of }: Photos & { isWide: boolean }) {
  if (of.photos.length === 0) return null;
  return isWide ? <Mosaic {...of} /> : <Strip {...of} />;
}

function Shot({ photo, isLarge = false, more = 0, onPhoto }: { photo: PhotoShown; isLarge?: boolean; more?: number; onPhoto: (photo: PhotoShown) => void }) {
  return (
    <button type="button" className="trip-shot" aria-label={photo.caption ?? (photo.isVideo ? 'Video' : 'Photo')} onClick={() => onPhoto(photo)}>
      <Picture photo={photo} isLarge={isLarge} alt="" />
      {photo.isVideo && more === 0 && <span className="trip-video" aria-hidden="true">▶</span>}
      {more > 0 && <em>+{more}</em>}
    </button>
  );
}

/** One large photo and up to four beside it; the last one says how many more there are. */
function Mosaic({ photos, mainId, onPhoto }: Photos) {
  const { large, beside, more } = mosaicOf(photos, mainId)!;
  return (
    <div className={`trip-mosaic beside-${beside.length}`}>
      <Shot photo={large} isLarge onPhoto={onPhoto} />
      {beside.map((p, i) => (
        // it stands for itself, too
        <Shot key={p.id} photo={p} isLarge={beside.length < 4} more={more > 0 && i === beside.length - 1 ? more + 1 : 0} onPhoto={onPhoto} />
      ))}
    </div>
  );
}

/** All in one row, in the order they were taken; only a main photo comes before the others. */
function Strip({ photos, mainId, onPhoto }: Photos) {
  return (
    // another main photo: the row starts at its beginning again, or it would stand out of sight
    <div key={mainId} className="trip-strip">
      {[...photos.filter((p) => p.id === mainId), ...photos.filter((p) => p.id !== mainId)].map((p) => (
        <Shot key={p.id} photo={p} onPhoto={onPhoto} />
      ))}
    </div>
  );
}
