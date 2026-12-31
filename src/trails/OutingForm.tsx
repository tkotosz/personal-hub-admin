import { useState, type FormEvent } from 'react';
import type { TrailOuting } from './api.ts';

/** Notes not saved yet, by the trail and the activity: a tap beside the form closes it, and they are there when it opens again. */
const drafts = new Map<string, string>();
const keyOf = (trailId: string, { activity }: TrailOuting) => `${trailId} ${activity.id}`;
/** It is saved. */
export const forgetNote = (trailId: string, outing: TrailOuting): void => void drafts.delete(keyOf(trailId, outing));

/** The note of an outing, and the way to take it out of the trail. */
export function OutingForm({ trailId, outing, busy, onSave, onTakeOut }: { trailId: string; outing: TrailOuting; busy: boolean; onSave: (note: string) => void; onTakeOut: () => void }) {
  const [note, setNote] = useState(() => drafts.get(keyOf(trailId, outing)) ?? outing.note ?? '');
  const save = (e: FormEvent) => {
    e.preventDefault();
    onSave(note.trim());
  };
  return (
    <form className="form" onSubmit={save} inert={busy}>
      <label>
        How was it?
        <textarea
          rows={6}
          maxLength={5000}
          value={note}
          onChange={(e) => {
            drafts.set(keyOf(trailId, outing), e.target.value);
            setNote(e.target.value);
          }}
        />
      </label>
      <div className="opts">
        <button className="btn primary" disabled={busy}>
          Save
        </button>
        <button type="button" className="btn" disabled={busy} onClick={onTakeOut}>
          Not part of the trail
        </button>
      </div>
    </form>
  );
}
