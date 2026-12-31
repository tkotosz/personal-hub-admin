import { Picture } from '../trips/pictures.tsx';
import { mosaicOf, shownText } from '../trips/words.ts';
import { shortDay } from '../ui/days.ts';
import { km } from '../ui/format.ts';
import { Link } from '../ui/Link.tsx';
import { WithLinks } from '../ui/WithLinks.tsx';
import type { TrailOuting, TrailPhoto, TrailStamp } from './api.ts';
import type { Chapter } from './way.ts';
import { aboutChapter, listed, newTowns, stagesText, summitsText, titleOf } from './words.ts';

/** What only the owner has on a chapter. */
export type ChapterTools = {
  busy: boolean;
  /** The activity whose photos are being saved. */
  saving: string | null;
  navigate: (to: string) => void;
  onEdit: (outing: TrailOuting) => void;
  onPick: (outing: TrailOuting) => void;
};

/** The number a chapter has on the page: its first stage's. Without one no stage is read: `NO_STAGE`. */
export const NO_STAGE = -1;
export const numberOf = ({ stages }: Chapter): number => stages[0]?.number ?? NO_STAGE;

type Props = { chapter: Chapter; stamps: TrailStamp[]; coverId: string | null; tools: ChapterTools; onPhoto: (id: string) => void };

/** A stage walked in several outings, or several stages done in one: its photos, each outing, and the stamps got there. */
export function ChapterView({ chapter, stamps, coverId, tools, onPhoto }: Props) {
  const { stages, outings } = chapter;
  const photos = outings.flatMap((o) => o.photos);
  const got = stamps.filter((s) => s.stampedOn !== null && stages.some((stage) => stage.number === s.stage));
  return (
    <section className="trail-chapter" data-stage={numberOf(chapter)} aria-label={stagesText(stages.map((s) => s.number))}>
      <p className="trail-which">{stagesText(stages.map((s) => s.number))}</p>
      <h2>{titleOf(chapter)}</h2>
      <p className="trail-about">{aboutChapter(chapter)}</p>
      {photos.length > 0 && <Shots photos={photos} coverId={coverId} onPhoto={onPhoto} />}
      {outings.map((o) => (
        <Outing key={o.activity.id} outing={o} tools={tools} />
      ))}
      {got.length > 0 && (
        <ul className="trail-stamps" aria-label="Stamps">
          {got.map((s, i) => (
            <li key={i} style={{ rotate: `${((Math.round(s.alongMeters) * 7 + i * 37) % 5) - 2}deg` }}>
              {s.name}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** One large, the others in rows of four below it. */
function Shots({ photos, coverId, onPhoto }: { photos: TrailPhoto[]; coverId: string | null; onPhoto: (id: string) => void }) {
  const all = photos.map((p) => p.photo);
  const { large } = mosaicOf(all, coverId)!;
  return (
    <div className="trail-shots">
      {[large, ...all.filter((p) => p !== large)].map((p) => (
        <button key={p.id} type="button" className="trip-shot" aria-label={p.isVideo ? 'Video' : 'Photo'} onClick={() => onPhoto(p.id)}>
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
      {onTrailMeters < activity.distanceMeters * 0.9 && <p className="muted">{km(onTrailMeters)} of it on the trail</p>}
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
