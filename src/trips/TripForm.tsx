import { useState, type FormEvent, type ReactNode } from 'react';

export type TripWords = { name: string; from: string; to: string; timeZone: string; text: string };

export const ownTimeZone = (): string => Intl.DateTimeFormat().resolvedOptions().timeZone;

type Props = {
  first: TripWords;
  hasText: boolean;
  /** What its text is. */
  textLabel?: string;
  /** How many characters it can have. */
  textLength?: number;
  busy: boolean;
  action: string;
  onSave: (words: TripWords) => void;
  /** More to fill in, above the buttons. */
  more?: ReactNode;
  /** Beside the button that saves. */
  children?: ReactNode;
};

/** The name, the days and their time zone, and for a trip that is there its text. */
export function TripForm({ first, hasText, textLabel = 'About the trip', textLength = 5000, busy, action, onSave, more, children }: Props) {
  const [words, setWords] = useState(first);
  const set = (more: Partial<TripWords>) => setWords((now) => ({ ...now, ...more }));
  const save = (e: FormEvent) => {
    e.preventDefault();
    onSave(words);
  };
  return (
    <form className="form" onSubmit={save} inert={busy}>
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
      <TimeZoneField label="Time zone of the trip" value={words.timeZone} onChange={(timeZone) => set({ timeZone })} />
      {hasText && (
        <label>
          {textLabel}
          <textarea rows={more === undefined ? 5 : 2} maxLength={textLength} value={words.text} onChange={(e) => set({ text: e.target.value })} />
        </label>
      )}
      {more}
      <div className="opts">
        <button className="btn primary" disabled={busy}>
          {action}
        </button>
        {children}
      </div>
    </form>
  );
}

export function TimeZoneField({ label, value, onChange }: { label: string; value: string; onChange: (zone: string) => void }) {
  // the browser may not know the one it had, which was chosen elsewhere
  const [first] = useState(value);
  const zones = [...new Set([first, ...Intl.supportedValuesOf('timeZone')])].sort();
  return (
    <label>
      {label}
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        {zones.map((zone) => (
          <option key={zone} value={zone}>
            {zone.replaceAll('_', ' ')}
          </option>
        ))}
      </select>
    </label>
  );
}
