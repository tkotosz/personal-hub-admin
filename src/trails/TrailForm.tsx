import type { TrailKind } from '@tkotosz/adventure-kit/words';
import { useState, type FormEvent, type ReactNode } from 'react';
import { uploadFile } from '../files/api.ts';
import { ownTimeZone, TimeZoneField } from '../trips/TripForm.tsx';
import { Chips } from '../ui/parts.tsx';
import type { Trail, TrailChanges } from './api.ts';

export type TrailWords = { name: string; kind: TrailKind; timeZone: string; file: File };

/** Puts the file into the hub, in the folder the trips service may read; one of the same name is replaced. Gives its id. */
export async function putLine(token: string, file: File): Promise<string> {
  return (await uploadFile(token, `trips/trails/${file.name}`, new File([file], file.name, { type: 'application/gpx+xml' }), () => undefined)).id;
}

const KINDS: { value: TrailKind; label: string }[] = [
  { value: 'ON_FOOT', label: 'On foot' },
  { value: 'BY_BIKE', label: 'By bike' },
];

function LineField({ label, isRequired, onChange }: { label: string; isRequired: boolean; onChange: (file: File | null) => void }) {
  return (
    <label>
      {label}
      <input type="file" accept=".gpx,application/gpx+xml" required={isRequired} onChange={(e) => onChange(e.target.files?.[0] ?? null)} />
      <span>Each track is a stage, with a name and heights. Waypoints are its stamping points.</span>
    </label>
  );
}

export function NewTrailForm({ busy, onSave }: { busy: boolean; onSave: (words: TrailWords) => void }) {
  const [name, setName] = useState('');
  const [kind, setKind] = useState<TrailKind>('ON_FOOT');
  const [timeZone, setTimeZone] = useState(ownTimeZone);
  const [file, setFile] = useState<File | null>(null);
  const save = (e: FormEvent) => {
    e.preventDefault();
    if (file !== null) onSave({ name, kind, timeZone, file });
  };
  return (
    <form className="form" onSubmit={save} inert={busy}>
      <label>
        Name
        <input value={name} required maxLength={120} onChange={(e) => setName(e.target.value)} />
      </label>
      <Chips label="How it is done" value={kind} choices={KINDS} onChange={setKind} />
      <LineField label="Its way, a GPX file" isRequired onChange={setFile} />
      <TimeZoneField label="Time zone of the trail" value={timeZone} onChange={setTimeZone} />
      <div className="opts">
        <button className="btn primary" disabled={busy}>
          {busy ? 'Making the trail…' : 'Make the trail'}
        </button>
      </div>
    </form>
  );
}

/** What can be changed: its words, how long it is officially, and another line when its way was changed. */
export function TrailForm({ trail, busy, onSave, children }: { trail: Trail; busy: boolean; onSave: (changes: TrailChanges, file: File | null) => void; children: ReactNode }) {
  const official = trail.officialMeters === null ? '' : String(trail.officialMeters / 1000);
  const [words, setWords] = useState({ name: trail.name, text: trail.text ?? '', official });
  const [file, setFile] = useState<File | null>(null);
  const set = (more: Partial<typeof words>) => setWords((now) => ({ ...now, ...more }));
  const save = (e: FormEvent) => {
    e.preventDefault();
    onSave(
      {
        ...(words.name.trim() !== trail.name && { name: words.name.trim() }),
        ...(words.text.trim() !== (trail.text ?? '') && { text: words.text.trim() }),
        ...(words.official !== official && { officialMeters: Math.round(Number(words.official) * 1000) }),
      },
      file,
    );
  };
  return (
    <form className="form" onSubmit={save} inert={busy}>
      <label>
        Name
        <input value={words.name} required maxLength={120} onChange={(e) => set({ name: e.target.value })} />
      </label>
      <label>
        About the trail
        <textarea rows={4} maxLength={5000} value={words.text} onChange={(e) => set({ text: e.target.value })} />
      </label>
      <label>
        Official length in km, when it is another one
        <input type="number" min={0} max={10000} step="any" value={words.official} onChange={(e) => set({ official: e.target.value })} />
      </label>
      <LineField label="Another GPX file, when its way was changed" isRequired={false} onChange={setFile} />
      <div className="opts">
        <button className="btn primary" disabled={busy}>
          {busy ? 'Saving…' : 'Save'}
        </button>
        {children}
      </div>
    </form>
  );
}
