import { km } from '@tkotosz/adventure-kit/words';
import { useState, type FormEvent } from 'react';
import type { TripDay } from './api.ts';

export type DayChange = { title?: string; note?: string; activities: { id: string; leftOut: boolean }[] };

/** Words not saved yet, by the trip and the day: a tap beside the form closes it, and they are there when it opens again. */
const drafts = new Map<string, { title: string; note: string }>();

/** They are saved. */
export const forgetDraft = (tripId: string, day: TripDay): void => void drafts.delete(`${tripId} ${day.day}`);

/** A day's title and note, and which of its activities belong to the trip. */
export function DayForm({ tripId, day, busy, onSave }: { tripId: string; day: TripDay; busy: boolean; onSave: (change: DayChange) => void }) {
  const key = `${tripId} ${day.day}`;
  const [{ title, note }, setWords] = useState(() => drafts.get(key) ?? { title: day.ownTitle ?? '', note: day.note ?? '' });
  const write = (words: { title: string; note: string }) => {
    drafts.set(key, words);
    setWords(words);
  };
  const all = [...day.activities.map((a) => ({ ...a, isIn: true })), ...day.leftOut.map((a) => ({ ...a, isIn: false }))];
  const [turned, setTurned] = useState<ReadonlySet<string>>(new Set());
  const turn = (id: string) => setTurned((now) => (now.has(id) ? new Set([...now].filter((other) => other !== id)) : new Set([...now, id])));
  const save = (e: FormEvent) => {
    e.preventDefault();
    onSave({
      ...(title.trim() !== (day.ownTitle ?? '') && { title: title.trim() }),
      ...(note.trim() !== (day.note ?? '') && { note: note.trim() }),
      activities: all.filter((a) => turned.has(a.id)).map((a) => ({ id: a.id, leftOut: a.isIn })),
    });
  };
  return (
    <form className="form" onSubmit={save} inert={busy}>
      <label>
        Title
        <input value={title} maxLength={200} placeholder={day.ownTitle === null ? (day.title ?? undefined) : undefined} onChange={(e) => write({ title: e.target.value, note })} />
      </label>
      <label>
        How was it?
        <textarea rows={6} maxLength={5000} value={note} onChange={(e) => write({ title, note: e.target.value })} />
      </label>
      {all.length > 0 && (
        <fieldset className="trip-parts">
          <legend>Part of the trip</legend>
          {all.map((a) => (
            <label key={a.id}>
              <input type="checkbox" checked={a.isIn !== turned.has(a.id)} onChange={() => turn(a.id)} />
              <span>
                {a.name}
                {a.distanceMeters > 0 && <span className="muted"> · {km(a.distanceMeters)}</span>}
              </span>
            </label>
          ))}
        </fieldset>
      )}
      <div className="opts">
        <button className="btn primary" disabled={busy}>
          Save
        </button>
      </div>
    </form>
  );
}
