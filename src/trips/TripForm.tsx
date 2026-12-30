import { useState, type FormEvent, type ReactNode } from 'react';

export type TripWords = { name: string; from: string; to: string; timeZone: string; text: string };

export const ownTimeZone = (): string => Intl.DateTimeFormat().resolvedOptions().timeZone;

/** The name, the days and their time zone, and for a trip that is there its text. */
export function TripForm({ first, hasText, busy, action, onSave, children }: { first: TripWords; hasText: boolean; busy: boolean; action: string; onSave: (words: TripWords) => void; children?: ReactNode }) {
  const [words, setWords] = useState(first);
  const set = (more: Partial<TripWords>) => setWords((now) => ({ ...now, ...more }));
  const zones = [...new Set([first.timeZone, ...Intl.supportedValuesOf('timeZone')])].sort();
  const save = (e: FormEvent) => {
    e.preventDefault();
    onSave(words);
  };
  return (
    <form className="form" onSubmit={save}>
      <label>
        Name
        <input value={words.name} required maxLength={120} onChange={(e) => set({ name: e.target.value })} />
      </label>
      <div className="trip-dates">
        <label>
          First day
          {/* a trip that would end before it begins ends on its first day until told otherwise */}
          <input type="date" value={words.from} required onChange={(e) => set({ from: e.target.value, ...(words.to < e.target.value && { to: e.target.value }) })} />
        </label>
        <label>
          Last day
          <input type="date" value={words.to} required min={words.from} onChange={(e) => set({ to: e.target.value })} />
        </label>
      </div>
      <label>
        Time zone of the trip
        <select value={words.timeZone} onChange={(e) => set({ timeZone: e.target.value })}>
          {zones.map((zone) => (
            <option key={zone} value={zone}>
              {zone.replaceAll('_', ' ')}
            </option>
          ))}
        </select>
      </label>
      {hasText && (
        <label>
          About the trip
          <textarea rows={5} maxLength={5000} value={words.text} onChange={(e) => set({ text: e.target.value })} />
        </label>
      )}
      <div className="opts">
        <button className="btn primary" disabled={busy}>
          {action}
        </button>
        {children}
      </div>
    </form>
  );
}
