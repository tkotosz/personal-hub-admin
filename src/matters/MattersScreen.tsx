import { useCallback, useEffect, useMemo, useState, type MouseEvent } from 'react';
import { MatterPage, tagSearch } from './MatterPage.tsx';
import { NewMatterSheet } from './MatterSheets.tsx';
import { closedMatters, findMatters, getNow, matterTags, type AgendaEntry, type MatterPage as Page, type MatterSummary, type MatterTag } from './api.ts';
import { addDays, countdown, dayColumn, daysBetween, duration, heading, longDay, monthOf, moment, shortDay, today, when, years } from './format.ts';
import { Chips, ErrorNote, PageHead, Pill } from '../ui/parts.tsx';
import { useApi } from '../useApi.ts';

type Props = { token: string; path: string; startNew?: boolean; onSessionExpired: () => void; navigate: (path: string) => void };
type Tab = 'now' | 'search' | 'closed';

const TABS: { value: Tab; label: string }[] = [
  { value: 'now', label: 'Now' },
  { value: 'search', label: 'Search' },
  { value: 'closed', label: 'Closed' },
];
const TAB_PATH: Record<Tab, string> = { now: '/matters', search: '/matters/search', closed: '/matters/closed' };

/**
 * The matters pages, by address: `/matters` Now (agenda, radar, shelf), `/matters/search`,
 * `/matters/closed`, `/matters/<id>` a matter's page.
 */
export function MattersScreen({ token, path, startNew = false, onSessionExpired, navigate }: Props) {
  const tab: Tab | null = path === '/matters/search' ? 'search' : path === '/matters/closed' ? 'closed' : path === '/matters' || path === '/matters/' ? 'now' : null;
  // Quick add's "Matter" opens Now with the new-matter sheet (`/matters?new`).
  const [creating, setCreating] = useState(startNew);
  const { busy, run, succeeded, error } = useApi(onSessionExpired);
  if (tab === null) {
    const id = path.slice('/matters/'.length);
    return <MatterPage key={id} token={token} id={id} onSessionExpired={onSessionExpired} go={navigate} />;
  }
  return (
    <>
      <PageHead title="Matters" sub={tab === 'now' ? longDay(today()) : undefined}>
        <button className="btn primary" onClick={() => setCreating(true)}>
          New matter
        </button>
      </PageHead>
      <Chips<Tab> label="Matters" value={tab} choices={TABS} onChange={(next) => navigate(TAB_PATH[next])} />
      {tab === 'now' && <Now token={token} onSessionExpired={onSessionExpired} go={navigate} />}
      {tab === 'search' && <Search token={token} onSessionExpired={onSessionExpired} go={navigate} />}
      {tab === 'closed' && <Closed token={token} onSessionExpired={onSessionExpired} go={navigate} />}
      {creating && (
        <NewMatterSheet
          token={token}
          run={run}
          succeeded={succeeded}
          busy={busy}
          error={error}
          onClose={() => setCreating(false)}
          onCreated={(m) => {
            setCreating(false);
            navigate(`/matters/${m.id}`);
          }}
        />
      )}
    </>
  );
}

type ScreenProps = { token: string; onSessionExpired: () => void; go: (path: string) => void };

/** A link to a matter's page that the app follows itself. */
export function matterLink(go: (path: string) => void, id: string) {
  return (e: MouseEvent) => {
    e.preventDefault();
    go(`/matters/${id}`);
  };
}

/** Now: a summary, this week's agenda, the radar of deadlines, the shelf of matters without a time. */
function Now({ token, onSessionExpired, go }: ScreenProps) {
  const { error, run } = useApi(onSessionExpired);
  const [now, setNow] = useState<Awaited<ReturnType<typeof getNow>> | null>(null);
  const day = today();
  const reload = useCallback(() => run(async () => setNow(await getNow(token, day, addDays(day, 6)))), [run, token, day]);
  useEffect(() => {
    void reload();
  }, [reload]);

  const days = useMemo(() => Array.from({ length: 7 }, (_, i) => addDays(day, i)), [day]);
  if (now === null) return error === null ? <p className="muted">Loading…</p> : <ErrorNote message={error} onRetry={() => void reload()} />;

  const todays = now.agenda.filter((e) => e.date === day);
  const close = now.radar.filter((m) => m.time.date !== null && daysBetween(day, m.time.date) <= 3);
  const agenda = days.flatMap((d) => now.agenda.filter((e) => e.date === d));

  return (
    <>
      <ErrorNote message={error} onRetry={() => void reload()} />
      <div className="card">
        <b>{heading(todays.length, close.length)}</b>
        <div className="muted">{summary(todays, close, day)}</div>
      </div>

      <h3>Agenda · this week</h3>
      <div className="card list">
        {agenda.length === 0 && <p className="muted empty">Nothing at a time this week.</p>}
        {agenda.map((entry) => (
          <Slot key={`${entry.matter.id}-${entry.date}`} entry={entry} day={day} go={go} />
        ))}
      </div>

      <h3>Radar · by deadline</h3>
      <div className="card list">
        {now.radar.length === 0 && <p className="muted empty">No deadlines.</p>}
        {now.radar.map((matter) => (
          <Due key={matter.id} matter={matter} day={day} go={go} />
        ))}
      </div>

      <h3>Shelf · no time</h3>
      <div className="card list">
        {now.shelf.nodes.length === 0 && <p className="muted empty">Nothing collecting.</p>}
        {now.shelf.nodes.map((matter) => (
          <a key={matter.id} className="r link" href={`/matters/${matter.id}`} onClick={matterLink(go, matter.id)}>
            <div className="t">
              <b>{matter.title}</b>
              <span>{items(matter.itemCount)}</span>
            </div>
            <div className="end">{moment(matter.touchedAt)}</div>
          </a>
        ))}
      </div>
    </>
  );
}

const items = (count: number): string => `${count} ${count === 1 ? 'item' : 'items'}`;

function summary(todays: AgendaEntry[], close: MatterSummary[], day: string): string {
  const sentences: string[] = [];
  for (const entry of todays.slice(0, 2)) sentences.push(`${entry.matter.title}${entry.matter.time.time === null ? ' today' : ` at ${entry.matter.time.time}`}.`);
  for (const matter of close.slice(0, 2)) {
    if (matter.time.date === null) continue;
    const left = countdown(matter.time.date, day).text;
    sentences.push(`${matter.title}: ${left === 'today' ? 'due today' : left.endsWith('over') ? left : `due ${left}`}${matter.waitsFor.length > 0 ? `, waiting for ${matter.waitsFor[0].title}` : ''}.`);
  }
  return sentences.length === 0 ? 'Nothing pressing.' : sentences.join(' ');
}

/** An agenda entry: the day's date as its sign, the time, how it repeats or what it holds. */
function Slot({ entry, day, go }: { entry: AgendaEntry; day: string; go: (path: string) => void }) {
  const t = entry.matter.time;
  const column = dayColumn(entry.date);
  const at = t.time === null ? 'all day' : `${t.time}${t.durationMinutes !== null ? ` · ${duration(t.durationMinutes)}` : ''}`;
  const more = t.recurrence !== null ? `${entry.years !== null ? `${years(entry.years, t.countStyle)} · ` : ''}${t.recurrence.text}` : items(entry.matter.itemCount);
  return (
    <a className="r link" href={`/matters/${entry.matter.id}`} onClick={matterLink(go, entry.matter.id)}>
      <span className="ic svc-matters" aria-hidden="true">
        {column.date}
      </span>
      <div className="t">
        <b>{entry.matter.title}</b>
        <span>
          {at} · {more}
        </span>
      </div>
      <div className="end">{entry.date === day ? 'Today' : column.name}</div>
    </a>
  );
}

/** A deadline: how long is left (red within a day, amber within a week), reminders, what it waits for. */
function Due({ matter, day, go }: { matter: MatterSummary; day: string; go: (path: string) => void }) {
  if (matter.time.date === null) return null;
  const c = countdown(matter.time.date, day);
  const reminder =
    matter.snoozedUntil !== null ? `quiet until ${shortDay(matter.snoozedUntil)}` : matter.nextReminderAt !== null ? `next reminder ${moment(matter.nextReminderAt).toLowerCase()}` : null;
  const waits = matter.waitsFor.length > 0 ? `waits for ${matter.waitsFor.map((w) => w.title).join(', ')}` : null;
  return (
    <a className="r link" href={`/matters/${matter.id}`} onClick={matterLink(go, matter.id)}>
      <div className="t">
        <b>{matter.title}</b>
        <span>{[`by ${shortDay(matter.time.date)}`, reminder, waits].filter((p) => p !== null).join(' · ')}</span>
      </div>
      <Pill tone={c.heat === 'hot' ? 'bad' : c.heat === 'warm' ? 'warn' : 'plain'}>{c.text}</Pill>
    </a>
  );
}

/**
 * Search: open and closed matters whose title, tags, notes, links, files or outcome hold the
 * words, and that have the chosen tag (`?tag=`); with neither, the tags in use to pick from.
 */
function Search({ token, onSessionExpired, go }: ScreenProps) {
  const { error, run } = useApi(onSessionExpired);
  const [query, setQuery] = useState(() => new URLSearchParams(location.search).get('q') ?? '');
  const [tag, setTag] = useState<string | null>(() => new URLSearchParams(location.search).get('tag'));
  const [found, setFound] = useState<Page | null>(null);
  const [tags, setTags] = useState<MatterTag[] | null>(null);
  useEffect(() => {
    void run(async () => setTags(await matterTags(token)));
  }, [run, token]);
  useEffect(() => {
    if (query.trim() === '' && tag === null) {
      setFound(null);
      return;
    }
    const timer = setTimeout(() => void run(async () => setFound(await findMatters(token, query.trim() === '' ? null : query, tag))), 250);
    return () => clearTimeout(timer);
  }, [query, tag, run, token]);
  const pick = (next: string | null) => {
    setTag(next);
    history.replaceState(null, '', next === null ? '/matters/search' : tagSearch(next));
  };
  return (
    <>
      <div className="searchbar">
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="bank contract, bike trip, dentist…" aria-label="Search matters" autoFocus={tag === null} />
      </div>
      {tag !== null && (
        <div className="chips wrap">
          <button className="on" onClick={() => pick(null)} aria-label={`Show matters with any tag, not only ${tag}`}>
            #{tag} ×
          </button>
        </div>
      )}
      <ErrorNote message={error} />
      {found === null && tags !== null && tags.length > 0 && (
        <>
          <h3>Tags</h3>
          <div className="chips wrap">
            {tags.map((t) => (
              <button key={t.name} onClick={() => pick(t.name)}>
                #{t.name} <span className="muted">{t.count}</span>
              </button>
            ))}
          </div>
        </>
      )}
      {found !== null && (
        <div className="card list">
          {found.nodes.length === 0 && <p className="muted empty">Nothing found.</p>}
          {found.nodes.map((matter) => (
            <Hit key={matter.id} matter={matter} go={go} />
          ))}
        </div>
      )}
    </>
  );
}

/** A found or closed matter: its time, or its outcome once closed; its tags. */
function Hit({ matter, go }: { matter: MatterSummary; go: (path: string) => void }) {
  const closed = matter.status === 'CLOSED';
  return (
    <a className="r link" href={`/matters/${matter.id}`} onClick={matterLink(go, matter.id)}>
      <div className="t">
        <b>{matter.title}</b>
        <span>
          {closed ? matter.outcome ?? 'No outcome line' : when(matter.time)}
          {matter.tags.length > 0 && ` · ${matter.tags.map((t) => `#${t}`).join(' ')}`}
        </span>
      </div>
      {closed && <Pill tone="ok">Closed</Pill>}
    </a>
  );
}

/** Closed: closed matters and one-off events that are over, newest first, by month, with their outcome lines. */
function Closed({ token, onSessionExpired, go }: ScreenProps) {
  const { error, run } = useApi(onSessionExpired);
  const [page, setPage] = useState<Page | null>(null);
  const load = useCallback(() => run(async () => setPage(await closedMatters(token, null))), [run, token]);
  useEffect(() => {
    void load();
  }, [load]);
  const more = () =>
    void run(async () => {
      if (page === null) return;
      const next = await closedMatters(token, page.pageInfo.endCursor);
      setPage({ ...next, nodes: [...page.nodes, ...next.nodes] });
    });
  if (page === null) return error === null ? <p className="muted">Loading…</p> : <ErrorNote message={error} onRetry={() => void load()} />;

  const months: { month: string; matters: MatterSummary[] }[] = [];
  for (const matter of page.nodes) {
    const month = monthOf(matter.closedAt ?? matter.touchedAt);
    if (months.at(-1)?.month !== month) months.push({ month, matters: [] });
    months.at(-1)?.matters.push(matter);
  }
  return (
    <>
      <ErrorNote message={error} />
      {months.length === 0 && <p className="muted empty">Nothing closed yet.</p>}
      {months.map(({ month, matters }) => (
        <section key={month}>
          <h3>{month}</h3>
          <div className="card list">
            {matters.map((matter) => (
              <Hit key={matter.id} matter={matter} go={go} />
            ))}
          </div>
        </section>
      ))}
      {page.pageInfo.hasNextPage && (
        <button className="btn more" onClick={more}>
          More
        </button>
      )}
    </>
  );
}
