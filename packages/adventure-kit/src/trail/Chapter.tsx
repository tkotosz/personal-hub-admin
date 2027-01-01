import type { ReactNode } from 'react';
import { mosaicOf } from '../ui/mosaic.ts';
import { Picture, type PhotoShown } from '../ui/pictures.tsx';
import { WithLinks } from '../ui/WithLinks.tsx';
import { listed, stagesText } from '../words/adventures.ts';
import { shortDay } from '../words/days.ts';
import { km } from '../words/format.ts';
import type { OutingShown, StampShown } from './types.ts';
import type { Chapter } from './way.ts';
import { aboutChapter, newTowns, rowsOf, summitsText, titleOf, type StampWords } from './words.ts';

/** `data-chapter` of the parts of the page that are none: no chapter is read there. The others have their place in the list. */
export const NO_CHAPTER = -1;

type Props = {
  chapter: Chapter;
  at: number;
  stamps: StampShown[];
  stampWords: StampWords;
  keyOf: (outing: OutingShown) => string;
  /** What the owner has below an outing; null for everyone else. */
  underOuting: ((outing: OutingShown) => ReactNode) | null;
  onPhoto: (id: string) => void;
};

/** A stage of several outings, or several stages of one: its photos, each outing, and the stamps got on them. */
export function ChapterView({ chapter, at, stamps, stampWords, keyOf, underOuting, onPhoto }: Props) {
  const { stages, outings } = chapter;
  const photos = outings.flatMap((o) => o.photos.map((p) => p.photo));
  const mainId = outings.find((o) => o.photos.some((p) => p.photo.id === o.mainPhotoId))?.mainPhotoId;
  return (
    <section className="trail-chapter" data-chapter={at} tabIndex={-1} aria-label={stagesText(stages.map((s) => s.number))}>
      <p className="trail-which">{stagesText(stages.map((s) => s.number))}</p>
      <h2>{titleOf(chapter)}</h2>
      <p className="trail-about">{aboutChapter(chapter)}</p>
      {photos.length > 0 && <Shots photos={photos} mainId={mainId} onPhoto={onPhoto} />}
      {outings.map((o) => (
        <Outing key={keyOf(o)} outing={o}>
          {underOuting?.(o)}
        </Outing>
      ))}
      {stamps.length > 0 && (
        <ul className="trail-stamps" aria-label={stampWords.got}>
          {stamps.map((s, i) => (
            <li key={i} style={{ rotate: `${((Math.round(s.alongMeters) * 7 + i * 37) % 5) - 2}deg` }}>
              {s.name}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** One large, the others in full rows below it. */
function Shots({ photos, mainId, onPhoto }: { photos: PhotoShown[]; mainId: string | null | undefined; onPhoto: (id: string) => void }) {
  const { large } = mosaicOf(photos, mainId)!;
  const inRow = rowsOf(photos.length - 1).flatMap((length) => Array.from({ length }, () => length));
  return (
    <div className="trail-shots">
      {[large, ...photos.filter((p) => p !== large)].map((p, i) => (
        <button key={p.id} type="button" className={`trip-shot in-${i === 0 ? 1 : inRow[i - 1]}`} aria-label={p.isVideo ? 'Video' : 'Photo'} onClick={() => onPhoto(p.id)}>
          <Picture photo={p} isLarge={p === large} alt="" />
          {p.isVideo && <span className="trip-video" aria-hidden="true">▶</span>}
        </button>
      ))}
    </div>
  );
}

function Outing({ outing, children }: { outing: OutingShown; children: ReactNode }) {
  const { activity, day, note, onTrailMeters } = outing;
  const towns = newTowns(outing);
  return (
    <article className="trail-outing" aria-label={activity.name}>
      <time dateTime={day}>{shortDay(day)}</time>
      <b>{activity.name}</b>
      <span className="trail-far">{km(activity.distanceMeters)}</span>
      {onTrailMeters < activity.distanceMeters * 0.9 && <p className="muted">{km(onTrailMeters)} of the trail</p>}
      {note !== null && (
        <p className="trip-note">
          <WithLinks text={note} />
        </p>
      )}
      {towns.length > 0 && (
        <p>
          <i className="town" aria-hidden="true">★</i> New {towns.length === 1 ? 'town' : 'towns'}: {listed(towns)}
        </p>
      )}
      {outing.summits.length > 0 && (
        <p>
          <i className="summit" aria-hidden="true">▲</i> {summitsText(outing)}
        </p>
      )}
      {children}
    </article>
  );
}
