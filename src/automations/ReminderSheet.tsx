import { useState, type FormEvent } from 'react';
import { ErrorNote, Sheet } from '../ui/parts.tsx';
import { repeatText } from './agenda.ts';
import { alertsOf, alertsText, type Alerts, type ReminderForm, type Repeat } from './reminderForm.ts';

type Props = {
  title: string;
  submit: string;
  initial: ReminderForm;
  /** The definition of the reminder being edited: names what the form leaves as it is. */
  definition?: unknown;
  busy: boolean;
  error: string | null;
  onSubmit: (form: ReminderForm) => void;
  onClose: () => void;
};

/** The form of a reminder, new or edited. */
export function ReminderSheet({ title, submit, initial, definition, busy, error, onSubmit, onClose }: Props) {
  const [form, setForm] = useState(initial);
  const set = <K extends keyof ReminderForm>(field: K, value: ReminderForm[K]) => setForm((f) => ({ ...f, [field]: value }));
  const send = (e: FormEvent) => {
    e.preventDefault();
    onSubmit(form);
  };
  const alerts = form.alerts === 'kept' ? alertsOf(definition) : alertsText(form.alerts, form.time === '');
  return (
    <Sheet title={title} onClose={onClose}>
      <form className="form" onSubmit={send}>
        <label>
          Title
          <input required maxLength={100} value={form.title} onChange={(e) => set('title', e.target.value)} />
        </label>
        <div className="two">
          <label>
            Day
            <input type="date" required value={form.date} onChange={(e) => set('date', e.target.value)} />
          </label>
          <label>
            Time (empty: all day)
            <input type="time" value={form.time} onChange={(e) => set('time', e.target.value)} />
          </label>
        </div>
        <div className="two">
          <label>
            Repeats
            <select value={form.repeat} onChange={(e) => set('repeat', e.target.value as Repeat)}>
              <option value="never">Never</option>
              <option value="weekly">Every week</option>
              <option value="monthly">Every month</option>
              <option value="yearly">Every year</option>
              {initial.repeat === 'kept' && <option value="kept">As now: {repeatText(definition)}</option>}
            </select>
          </label>
          {form.repeat !== 'never' && (
            <label>
              Until (empty: no end)
              <input type="date" min={form.date} value={form.until} onChange={(e) => set('until', e.target.value)} />
            </label>
          )}
        </div>
        {(form.repeat === 'yearly' || form.ageFrom !== '') && (
          <label>
            Birth year (shows the age; empty: none)
            <input type="number" min={1} max={9999} value={form.ageFrom} onChange={(e) => set('ageFrom', e.target.value)} />
          </label>
        )}
        <label>
          Alerts
          <select value={form.alerts} onChange={(e) => set('alerts', e.target.value as Alerts)}>
            <option value="at">At the time</option>
            <option value="event">Event: before it too</option>
            <option value="deadline">Deadline: more and more often</option>
            {initial.alerts === 'kept' && <option value="kept">As now</option>}
          </select>
        </label>
        <p className="muted">{alerts.join(' · ')}</p>
        <label className="check">
          <input type="checkbox" checked={form.sticky} onChange={(e) => set('sticky', e.target.checked)} />
          Ask again every hour until answered
        </label>
        <label className="check">
          <input type="checkbox" checked={form.closesItself} onChange={(e) => set('closesItself', e.target.checked)} />
          Close by itself when the day is over
        </label>
        <button className="btn primary" disabled={busy || form.title.trim() === ''}>
          {submit}
        </button>
      </form>
      <ErrorNote message={error} />
    </Sheet>
  );
}
