import { useEffect, useRef, useState, type FormEvent } from 'react';
import { shortDay } from '../ui/days.ts';
import { clock } from '../weather/words.ts';
import type { Trip, TripPhoto } from './api.ts';
import { Picture } from './pictures.tsx';

/** What only the owner does with a photo; each gives whether it worked. */
export type PhotoTools = {
  busy: boolean;
  problem: string | null;
  onCaption: (photoId: string, caption: string) => Promise<boolean>;
  onCover: (photoId: string) => Promise<boolean>;
};

/** Photos over the whole window, one after the other: with a finger, the arrows or the keys. */
export function Viewer({ trip, ids, first, tools, onClose }: { trip: Trip; ids: string[]; first: string; tools: PhotoTools | null; onClose: () => void }) {
  const box = useRef<HTMLDialogElement>(null);
  const slides = useRef<HTMLDivElement>(null);
  const all = trip.days.flatMap((day) => day.photos.map((photo) => ({ day, photo }))).filter(({ photo }) => ids.includes(photo.id));
  const [at, setAt] = useState(() => Math.max(0, all.findIndex(({ photo }) => photo.id === first)));
  const [isWriting, setIsWriting] = useState(false);

  useEffect(() => {
    box.current?.showModal();
    slides.current?.scrollTo({ left: at * slides.current.clientWidth, behavior: 'instant' });
    slides.current?.focus();
    // only when it opens
  }, []);
  const step = (by: number) => {
    const { current } = slides;
    if (current === null) return;
    const isStill = matchMedia('(prefers-reduced-motion: reduce)').matches;
    current.scrollTo({ left: Math.max(0, Math.min(all.length - 1, at + by)) * current.clientWidth, behavior: isStill ? 'instant' : 'smooth' });
  };
  const shown = all[at];
  if (shown === undefined) return null;
  const { day, photo } = shown;

  return (
    <dialog
      ref={box}
      className="trip-viewer"
      aria-label="Photos of the trip"
      onCancel={(e) => {
        // Escape first leaves the caption that is being written
        e.preventDefault();
        if (isWriting) setIsWriting(false);
        else onClose();
      }}
      onKeyDown={(e) => {
        if (isWriting) return;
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
        }}
      >
        {all.map((one, i) => (
          <div key={one.photo.id} className="trip-slide" aria-hidden={i !== at}>
            <Picture photo={one.photo} alt={one.photo.caption ?? ''} isLarge={Math.abs(i - at) <= 1} />
          </div>
        ))}
      </div>
      <div className="trip-about-photo">
        {isWriting && tools !== null ? (
          <Caption
            photo={photo}
            busy={tools.busy}
            onCancel={() => setIsWriting(false)}
            onSave={async (text) => {
              if (await tools.onCaption(photo.id, text)) setIsWriting(false);
            }}
          />
        ) : (
          <>
            {photo.caption !== null && <b>{photo.caption}</b>}
            <span>
              Day {day.number}, {shortDay(day.day)} at {clock(photo.takenAt, trip.timeZone)}
              {photo.isVideo && ' · video'}
            </span>
            {tools !== null && (
              <span className="trip-tools">
                <button type="button" onClick={() => setIsWriting(true)}>{photo.caption === null ? 'Write a caption' : 'Change the caption'}</button>
                {trip.cover?.id === photo.id ? (
                  <span>The cover of the trip</span>
                ) : (
                  <button type="button" disabled={tools.busy} onClick={() => void tools.onCover(photo.id)}>Make it the cover</button>
                )}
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

function Caption({ photo, busy, onSave, onCancel }: { photo: TripPhoto; busy: boolean; onSave: (text: string) => Promise<void>; onCancel: () => void }) {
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
