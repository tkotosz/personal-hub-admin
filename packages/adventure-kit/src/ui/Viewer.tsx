import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ICONS } from './icons.tsx';
import { Picture, useGiven, type PhotoShown } from './pictures.tsx';
import { Video } from './Video.tsx';

/** What only the owner does with a photo; each gives whether it worked. The app styles its buttons and fields (`.btn`, `.error`). */
export type PhotoTools = {
  busy: boolean;
  problem: string | null;
  /** Null where photos have no captions. */
  onCaption: ((photoId: string, caption: string) => Promise<boolean>) | null;
  onCover: (photoId: string) => Promise<boolean>;
  /** Makes it the large one of its day or outing; false takes that back. */
  onMain: (photoId: string, isMain: boolean) => Promise<boolean>;
};

/** How many photos before and after the one that is looked at have their small picture ready. */
const AROUND = 4;

/** A photo, and what there is to say of it: when and where it was taken, and whether it is the main one of its day or outing (`among`). */
export type Slide = { photo: PhotoShown; about: string; among: string; isMain: boolean };

/** Photos of a trip, a trail or a lake (`of`) over the whole window, one after the other: with a finger, the arrows or the keys. */
export function Viewer({ of, slides: all, first, coverId, tools, onClose }: { of: 'trip' | 'trail' | 'lake'; slides: Slide[]; first: string; coverId: string | null; tools: PhotoTools | null; onClose: () => void }) {
  const box = useRef<HTMLDialogElement>(null);
  const slides = useRef<HTMLDivElement>(null);
  const [position, setAt] = useState(() => Math.max(0, all.findIndex(({ photo }) => photo.id === first)));
  /** What was tapped to open it. */
  const [opener] = useState(() => document.activeElement);
  const [isWriting, setIsWriting] = useState(false);
  /** The video that was tapped, until another photo comes. */
  const [playing, setPlaying] = useState<string | null>(null);
  const pictures = useGiven();
  // others may have been chosen while it is open
  const at = Math.min(position, all.length - 1);
  const isEmpty = all.length === 0;
  useEffect(() => {
    if (isEmpty) onClose();
  }, [isEmpty, onClose]);

  useEffect(() => {
    box.current?.showModal();
    slides.current?.scrollTo({ left: at * slides.current.clientWidth, behavior: 'instant' });
    slides.current?.focus();
    // the keys go on from the photo that was opened
    return () => {
      if (opener instanceof HTMLElement) opener.focus({ preventScroll: true });
    };
    // only when it opens and closes
  }, []);
  const step = (by: number) => {
    const { current } = slides;
    if (current === null) return;
    const isStill = matchMedia('(prefers-reduced-motion: reduce)').matches;
    current.scrollTo({ left: Math.max(0, Math.min(all.length - 1, at + by)) * current.clientWidth, behavior: isStill ? 'instant' : 'smooth' });
  };
  const shown = all[at];
  if (shown === undefined) return null;
  const { photo, about, among, isMain } = shown;

  return (
    <dialog
      ref={box}
      className="trip-viewer"
      aria-label={`Photos of the ${of}`}
      onCancel={(e) => {
        // Escape first leaves the caption that is being written
        e.preventDefault();
        if (isWriting) setIsWriting(false);
        else onClose();
      }}
      onKeyDown={(e) => {
        // in a video the arrows are its own
        if (isWriting || e.target instanceof HTMLVideoElement) return;
        if (e.key === 'ArrowLeft') step(-1);
        if (e.key === 'ArrowRight') step(1);
      }}
    >
      <div
        className="trip-slides"
        ref={slides}
        tabIndex={-1}
        onScroll={(e) => {
          const now = Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth);
          if (now === at || all[now] === undefined) return;
          setAt(now);
          setIsWriting(false);
          setPlaying(null);
        }}
      >
        {all.map((one, i) => (
          <div key={one.photo.id} className="trip-slide" aria-hidden={i !== at}>
            <Picture photo={one.photo} alt={one.photo.caption ?? ''} isLarge={Math.abs(i - at) <= 1} isWhole={i === at} isNext={Math.abs(i - at) <= AROUND} />
            {one.photo.isVideo && pictures.clip !== undefined && (
              one.photo.hasClip === false ? (
                <p className="trip-film"><span>The video is not ready to play yet.</span></p>
              ) : playing === one.photo.id ? (
                <Video load={(...how) => pictures.clip!(one.photo, ...how)} />
              ) : (
                <button
                  type="button"
                  className="trip-play"
                  aria-label="Play the video"
                  tabIndex={i === at ? 0 : -1}
                  onClick={() => {
                    setPlaying(one.photo.id);
                    // the button goes; the keys still lead to the next photo
                    slides.current?.focus();
                  }}
                >
                  {ICONS.play}
                </button>
              )
            )}
          </div>
        ))}
      </div>
      <div className="trip-about-photo">
        {isWriting && tools?.onCaption != null ? (
          <Caption
            photo={photo}
            busy={tools.busy}
            onCancel={() => setIsWriting(false)}
            onSave={async (text) => {
              if (await tools.onCaption!(photo.id, text)) setIsWriting(false);
            }}
          />
        ) : (
          <>
            {photo.caption !== null && <b>{photo.caption}</b>}
            <span>
              {about}
              {photo.isVideo && ' · video'}
            </span>
            {tools !== null && (
              <span className="trip-tools">
                {tools.onCaption !== null && <button type="button" onClick={() => setIsWriting(true)}>{photo.caption === null ? 'Write a caption' : 'Change the caption'}</button>}
                {coverId === photo.id ? (
                  <span>The cover of the {of}</span>
                ) : (
                  <button type="button" disabled={tools.busy} onClick={() => void tools.onCover(photo.id)}>Make it the cover</button>
                )}
                <span className="trip-main">
                  {isMain && <span>The main photo of {among}</span>}
                  <button type="button" disabled={tools.busy} onClick={() => void tools.onMain(photo.id, !isMain)}>{isMain ? 'Undo' : `Main photo of ${among}`}</button>
                </span>
              </span>
            )}
          </>
        )}
        {tools?.problem != null && <p className="error" role="alert">{tools.problem}</p>}
      </div>
      <button type="button" className="trip-close" aria-label="Close" onClick={onClose}>✕</button>
      <span className="trip-nth">{at + 1} of {all.length}</span>
      {at > 0 && <button type="button" className="trip-step previous" aria-label="Previous" onClick={() => step(-1)}>‹</button>}
      {at < all.length - 1 && <button type="button" className="trip-step next" aria-label="Next" onClick={() => step(1)}>›</button>}
    </dialog>
  );
}

function Caption({ photo, busy, onSave, onCancel }: { photo: PhotoShown; busy: boolean; onSave: (text: string) => Promise<void>; onCancel: () => void }) {
  const [text, setText] = useState(photo.caption ?? '');
  const save = (e: FormEvent) => {
    e.preventDefault();
    void onSave(text);
  };
  return (
    <form className="trip-caption" onSubmit={save}>
      <input aria-label="Caption" value={text} maxLength={200} autoFocus onChange={(e) => setText(e.target.value)} />
      <button className="btn primary" disabled={busy}>Save</button>
      <button type="button" className="btn" onClick={onCancel}>Cancel</button>
    </form>
  );
}
