import { today } from '@tkotosz/adventure-kit/words';
import { useCallback, useEffect, useState } from 'react';
import { memoryPath, reminderContext } from '../brain/memories.ts';
import type { PageProps } from '../shell/Shell.tsx';
import { ErrorNote, PageHead, Pill } from '../ui/parts.tsx';
import { useApi } from '../useApi.ts';
import { distance, groups, loadReminders, whenText, type AgendaEntry } from './agenda.ts';
import { newForm, toDefinition } from './reminderForm.ts';
import { createReminder, reminderLink } from './reminders.ts';
import { ReminderSheet } from './ReminderSheet.tsx';

/** How many years "Look further ahead" reads. */
const FURTHER_YEARS = 5;

/** `/reminders`: every open reminder on its next day, by when it is; `?new` opens the form. */
export function RemindersPage(props: PageProps) {
  const { token, search, navigate, onSessionExpired } = props;
  const { busy, error, run } = useApi(onSessionExpired);
  const [reminders, setReminders] = useState<AgendaEntry[] | null>(null);
  const [years, setYears] = useState(1);
  const day = today();
  const load = useCallback(() => run(async () => setReminders(await loadReminders(token, day, years))), [run, token, day, years]);
  useEffect(() => void load(), [load]);

  return (
    <>
      <PageHead title="Reminders" sub={years === 1 ? 'The next 12 months' : `The next ${years} years`}>
        <button className="btn primary" onClick={() => navigate('/reminders?new')}>
          New
        </button>
      </PageHead>
      <ErrorNote message={error} onRetry={() => void load()} />
      {reminders === null && error === null && <p className="muted">Loading…</p>}
      {reminders?.length === 0 && <p className="muted">No open reminders.</p>}
      {reminders !== null &&
        groups(reminders, day).map((group) => (
          <section key={group.name}>
            <h2>{group.name}</h2>
            <div className="card list" aria-label={group.name}>
              {group.entries.map((r) => {
                const { text, tone } = distance(r.date, day);
                return (
                  <a
                    key={r.id}
                    className="r link"
                    href={reminderLink(r.id)}
                    onClick={(e) => {
                      e.preventDefault();
                      navigate(reminderLink(r.id));
                    }}
                  >
                    <div className="t">
                      <b>{r.title}</b>
                      <span>{whenText(r)}</span>
                    </div>
                    <div className="end">{tone === 'plain' ? text : <Pill tone={tone}>{text}</Pill>}</div>
                  </a>
                );
              })}
            </div>
          </section>
        ))}
      {reminders !== null && years === 1 && (
        <p>
          <button className="btn" disabled={busy} onClick={() => setYears(FURTHER_YEARS)}>
            {busy ? 'Loading…' : 'Look further ahead'}
          </button>
        </p>
      )}
      {search.has('new') && <NewReminder {...props} day={day} about={search.get('about')} />}
    </>
  );
}

/** `about`: the memory it is about (`?about=owner/<uuid>`), whose page then lists it. */
function NewReminder({ token, navigate, onSessionExpired, day, about }: PageProps & { day: string; about: string | null }) {
  const { busy, error, run, succeeded } = useApi(onSessionExpired);
  // One key per form: sending it again after a lost answer gives the reminder already made.
  const [key] = useState(() => crypto.randomUUID());
  return (
    <ReminderSheet
      title="New reminder"
      submit="Add"
      initial={newForm(day)}
      busy={busy}
      error={error}
      onClose={() => navigate(about === null ? '/reminders' : memoryPath(about))}
      onSubmit={async (form) => {
        const result = await run(() => createReminder(token, { ...toDefinition(form, null), ...(about === null ? {} : { context: reminderContext(about) }) }, key));
        if (succeeded(result) && result?.reminder != null) navigate(reminderLink(result.reminder.id));
      }}
    />
  );
}
