import { Picture } from '../trips/pictures.tsx';
import { mosaicOf, shownText } from '../trips/words.ts';
import { shortDay } from '../ui/days.ts';
import { km } from '../ui/format.ts';
import { Link } from '../ui/Link.tsx';
import { WithLinks } from '../ui/WithLinks.tsx';
import type { TrailOuting, TrailPhoto, TrailStamp } from './api.ts';
import type { Chapter } from './way.ts';
import { aboutChapter, listed, newTowns, rowsOf, stagesText, summitsText, titleOf } from './words.ts';

/** What only the owner has on a chapter. */
export type ChapterTools = {
  busy: boolean;
  /** The activity whose photos are being saved. */
  saving: string | null;
  navigate: (to: string) => void;
  onEdit: (outing: TrailOuting) => void;
  onPick: (outing: TrailOuting) => void;
};

/** `data-chapter` of the parts of the page that are none: no chapter is read there. The others have their place in the list. */
export const NO_CHAPTER = -1;

type Props = { chapter: Chapter; at: number; stamps: TrailStamp[]; coverId: string | null; tools: ChapterTools; onPhoto: (id: string) => void };

/** A stage of several outings, or several stages of one: its photos, each outing, and the stamps got on them. */
export function ChapterView({ chapter, at, stamps, coverId, tools, onPhoto }: Props) {
  const { stages, outings } = chapter;
  const photos = outings.flatMap((o) => o.photos);
  return (
    <section className="trail-chapter" data-chapter={at} tabIndex={-1} aria-label={stagesText(stages.map((s) => s.number))}>
      <p className="trail-which">{stagesText(stages.map((s) => s.number))}</p>
      <h2>{titleOf(chapter)}</h2>
      <p className="trail-about">{aboutChapter(chapter)}</p>
      {photos.length > 0 && <Shots photos={photos} coverId={coverId} onPhoto={onPhoto} />}
      {outings.map((o) => (
        <Outing key={o.activity.id} outing={o} tools={tools} />
      ))}
      {stamps.length > 0 && (
        <ul className="trail-stamps" aria-label="Stamps">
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
function Shots({ photos, coverId, onPhoto }: { photos: TrailPhoto[]; coverId: string | null; onPhoto: (id: string) => void }) {
  const all = photos.map((p) => p.photo);
  const { large } = mosaicOf(all, coverId)!;
  const inRow = rowsOf(all.length - 1).flatMap((length) => Array.from({ length }, () => length));
  return (
    <div className="trail-shots">
      {[large, ...all.filter((p) => p !== large)].map((p, i) => (
        <button key={p.id} type="button" className={`trip-shot in-${i === 0 ? 1 : inRow[i - 1]}`} aria-label={p.isVideo ? 'Video' : 'Photo'} onClick={() => onPhoto(p.id)}>
          <Picture photo={p} isLarge={p === large} alt="" />
          {p.isVideo && <span className="trip-video" aria-hidden="true">▶</span>}
        </button>
      ))}
    </div>
  );
}

function Outing({ outing, tools }: { outing: TrailOuting; tools: ChapterTools }) {
  const { activity, day, note, onTrailMeters, photos, photoCount } = outing;
  const towns = newTowns(outing);
  const isSaving = tools.saving === activity.id;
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
      <div className="trip-tools">
        {photoCount > 0 && (
          <button type="button" disabled={tools.busy} onClick={() => tools.onPick(outing)}>
            {isSaving ? 'Saving the photos…' : shownText(photos.length, photoCount)}
          </button>
        )}
        <button type="button" onClick={() => tools.onEdit(outing)}>{note === null ? 'Write something' : 'Edit'}</button>
        <Link className="" to={`/activities?activity=${encodeURIComponent(activity.id)}`} navigate={tools.navigate}>
          Open the activity
        </Link>
      </div>
    </article>
  );
}
