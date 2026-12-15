import { useCallback, useEffect, useMemo, useState } from 'react';
import { Icon, type IconName } from './MattersIcons.tsx';
import { MatterPage, tagSearch } from './MatterPage.tsx';
import { NewMatterSheet } from './MatterSheets.tsx';
import { closedMatters, findMatters, getNow, matterTags, type AgendaEntry, type MatterPage as Page, type MatterSummary, type MatterTag } from './api.ts';
import { addDays, countdown, dayColumn, daysBetween, duration, heading, longDay, monthOf, moment, shortDay, today, when, years } from './format.ts';
import { useApi } from '../useApi.ts';
import './matters.css';

type Props = { token: string; path: string; startNew?: boolean; onSessionExpired: () => void; navigate: (path: string) => void };

/**
 * The matters screens, by address: `/matters` Now (agenda, radar, shelf), `/matters/search`,
 * `/matters/closed`, `/matters/<id>` a matter's page. Phone first, after the approved mockup.
 */
export function MattersScreen({ token, path, startNew = false, onSessionExpired, navigate }: Props) {
  const tab = path === '/matters/search' ? 'search' : path === '/matters/closed' ? 'closed' : path === '/matters' || path === '/matters/' ? 'now' : null;
  const id = tab === null ? path.slice('/matters/'.length) : null;
  return (
    <>
      {tab !== null && <Tabs tab={tab} go={navigate} />}
      {tab === 'now' && <Now token={token} onSessionExpired={onSessionExpired} go={navigate} startNew={startNew} />}
      {tab === 'search' && <Search token={token} onSessionExpired={onSessionExpired} go={navigate} />}
      {tab === 'closed' && <Closed token={token} onSessionExpired={onSessionExpired} go={navigate} />}
      {id !== null && <MatterPage key={id} token={token} id={id} onSessionExpired={onSessionExpired} go={navigate} />}
    </>
  );
}

type ScreenProps = { token: string; onSessionExpired: () => void; go: (path: string) => void };

function Tabs({ tab, go }: { tab: 'now' | 'search' | 'closed'; go: (path: string) => void }) {
  const tabs: { name: typeof tab; path: string; label: string; icon: IconName }[] = [
    { name: 'now', path: '/matters', label: 'Now', icon: 'calendar' },
    { name: 'search', path: '/matters/search', label: 'Search', icon: 'search' },
    { name: 'closed', path: '/matters/closed', label: 'Closed', icon: 'archive' },
  ];
  return (
    <nav className="m-tabs matters" aria-label="Matters">
      {tabs.map((t) => (
        <a key={t.name} href={t.path} aria-current={tab === t.name ? 'page' : undefined} onClick={(e) => { e.preventDefault(); go(t.path); }}>
          <Icon name={t.icon} />
          {t.label}
        </a>
      ))}
    </nav>
  );
}

/** Now: a summary band, this week's agenda, the radar of deadlines, the shelf of matters without a time. */
function Now({ token, onSessionExpired, go, startNew }: ScreenProps & { startNew: boolean }) {
  const { busy, error, run, succeeded } = useApi(onSessionExpired);
  const [now, setNow] = useState<Awaited<ReturnType<typeof getNow>> | null>(null);
  // Quick add's "Matter" opens Now with the new-matter sheet (`/matters?new`).
  const [creating, setCreating] = useState(startNew);
  const day = today();
  const reload = useCallback(() => run(async () => setNow(await getNow(token, day, addDays(day, 6)))), [run, token, day]);
  useEffect(() => void reload(), [reload]);

  const days = useMemo(() => Array.from({ length: 7 }, (_, i) => addDays(day, i)), [day]);
  const todays = now?.agenda.filter((e) => e.date === day) ?? [];
  const close = now?.radar.filter((m) => m.time.date !== null && daysBetween(day, m.time.date) <= 3) ?? [];

  return (
    <div className="matters">
      <div className="m-page">
        <header className="m-top">
          <div className="m-day">{longDay(day)}</div>
          <h1>{now === null ? 'Matters' : heading(todays.length, close.length)}</h1>
          {now !== null && <p>{summary(todays, close, day)}</p>}
        </header>
        {error !== null && <p className="m-error" role="alert">{error}</p>}

        <section className="m-sec" aria-label="Agenda">
          <h2>Agenda <small>this week</small></h2>
          {now !== null && now.agenda.length === 0 && <p className="m-empty">Nothing at a time this week.</p>}
          {now !== null && days.map((d) => {
            const entries = now.agenda.filter((e) => e.date === d);
            if (entries.length === 0) return null;
            const column = dayColumn(d);
            return (
              <div key={d} className={`m-dayrow${d === day ? ' m-today' : ''}`}>
                <div className="m-d"><b>{column.date}</b><span>{d === day ? 'Today' : column.name}</span></div>
                <div className="m-slots">{entries.map((entry) => <Slot key={`${entry.matter.id}-${entry.date}`} entry={entry} go={go} />)}</div>
              </div>
            );
          })}
        </section>

        <section className="m-sec" aria-label="Radar">
          <h2>Radar <small>by deadline</small></h2>
          {now !== null && now.radar.length === 0 && <p className="m-empty">No deadlines.</p>}
          <div className="m-radar">{now?.radar.map((matter) => <Due key={matter.id} matter={matter} day={day} go={go} />)}</div>
        </section>

        <section className="m-sec" aria-label="Shelf">
          <h2>Shelf <small>no time</small></h2>
          {now !== null && now.shelf.nodes.length === 0 && <p className="m-empty">Nothing collecting.</p>}
          <div className="m-shelf">
            {now?.shelf.nodes.map((matter) => (
              <button key={matter.id} className="m-folder" onClick={() => go(`/matters/${matter.id}`)}>
                <b>{matter.title}</b>
                <span>{matter.itemCount} {matter.itemCount === 1 ? 'item' : 'items'} · {moment(matter.touchedAt)}</span>
              </button>
            ))}
          </div>
        </section>
      </div>
      <button className="m-fab" aria-label="New matter" onClick={() => setCreating(true)}><Icon name="plus" /></button>
      {creating && (
        <NewMatterSheet token={token} run={run} succeeded={succeeded} busy={busy} onClose={() => setCreating(false)} onCreated={(m) => { setCreating(false); go(`/matters/${m.id}`); }} />
      )}
    </div>
  );
}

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

function Slot({ entry, go }: { entry: AgendaEntry; go: (path: string) => void }) {
  const t = entry.matter.time;
  const allDay = t.time === null;
  return (
    <button className={`m-slot${allDay ? ' m-allday' : ''}`} onClick={() => go(`/matters/${entry.matter.id}`)}>
      <span className="m-t">{allDay ? <Icon name={entry.years !== null ? 'cake' : 'calendar'} /> : t.time}{!allDay && t.durationMinutes !== null && <small>{duration(t.durationMinutes)}</small>}</span>
      <span className="m-w">
        <b>{entry.matter.title}</b>
        <span>
          {t.recurrence !== null ? <><Icon name="repeat" />{entry.years !== null ? `${years(entry.years, t.countStyle)} · ` : ''}{t.recurrence.text}</> : <><Icon name="folder" />{entry.matter.itemCount} {entry.matter.itemCount === 1 ? 'item' : 'items'}</>}
        </span>
      </span>
    </button>
  );
}

function Due({ matter, day, go }: { matter: MatterSummary; day: string; go: (path: string) => void }) {
  if (matter.time.date === null) return null;
  const c = countdown(matter.time.date, day);
  return (
    <button className={`m-due m-${c.heat}`} onClick={() => go(`/matters/${matter.id}`)}>
      <b>{matter.title}</b>
      <span className="m-left">{c.text}</span>
      <span className="m-meta">
        <Icon name="flag" />{shortDay(matter.time.date)}
        {matter.snoozedUntil !== null ? <> · <Icon name="bell" />quiet until {shortDay(matter.snoozedUntil)}</> : matter.nextReminderAt !== null ? <> · <Icon name="bell" />next reminder {moment(matter.nextReminderAt).toLowerCase()}</> : null}
        {matter.waitsFor.length > 0 && <span className="m-tag"><Icon name="wait" />waits for: {matter.waitsFor.map((w) => w.title).join(', ')}</span>}
      </span>
      <span className="m-ramp"><i style={{ width: `${Math.round(c.fill * 100)}%` }} /></span>
    </button>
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
  useEffect(() => void run(async () => setTags(await matterTags(token))), [run, token]);
  useEffect(() => {
    if (query.trim() === '' && tag === null) return setFound(null);
    const timer = setTimeout(() => void run(async () => setFound(await findMatters(token, query.trim() === '' ? null : query, tag))), 250);
    return () => clearTimeout(timer);
  }, [query, tag, run, token]);
  const pick = (next: string | null) => {
    setTag(next);
    history.replaceState(null, '', next === null ? '/matters/search' : tagSearch(next));
  };
  return (
    <div className="matters">
      <div className="m-page">
        <div className="m-stop">
          <h1>Search</h1>
          <div className="m-field">
            <Icon name="search" />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="bank contract, bike trip, dentist…" aria-label="Search matters" autoFocus={tag === null} />
          </div>
          {tag !== null && (
            <div className="m-tags">
              <button className="m-chip m-on" onClick={() => pick(null)} aria-label={`Show matters with any tag, not only ${tag}`}>
                <Icon name="tag" />{tag} <span aria-hidden="true">×</span>
              </button>
            </div>
          )}
        </div>
        {error !== null && <p className="m-error" role="alert">{error}</p>}
        {found === null && tags !== null && tags.length > 0 && (
          <section className="m-sec" aria-label="Tags">
            <h2>Tags</h2>
            <div className="m-tags">
              {tags.map((t) => (
                <button key={t.name} className="m-chip" onClick={() => pick(t.name)}>
                  <Icon name="tag" />{t.name} <small>{t.count}</small>
                </button>
              ))}
            </div>
          </section>
        )}
        <div className="m-res">
          {found !== null && found.nodes.length === 0 && <p className="m-empty">Nothing found.</p>}
          {found?.nodes.map((matter) => <Hit key={matter.id} matter={matter} go={go} />)}
        </div>
      </div>
    </div>
  );
}

function Hit({ matter, go }: { matter: MatterSummary; go: (path: string) => void }) {
  return (
    <button className="m-hit" onClick={() => go(`/matters/${matter.id}`)}>
      <span className="m-ic"><Icon name={matter.status === 'CLOSED' ? 'check' : 'folder'} /></span>
      <span>
        <b>{matter.title}</b>
        <span>
          {matter.status === 'CLOSED' ? `Closed${matter.outcome !== null ? `: ${matter.outcome}` : ''}` : when(matter.time)}
          {matter.tags.length > 0 && ` · ${matter.tags.join(', ')}`}
        </span>
      </span>
    </button>
  );
}

/** Closed: closed matters and one-off events that are over, newest first, by month, with their outcome lines. */
function Closed({ token, onSessionExpired, go }: ScreenProps) {
  const { error, run } = useApi(onSessionExpired);
  const [page, setPage] = useState<Page | null>(null);
  useEffect(() => void run(async () => setPage(await closedMatters(token, null))), [run, token]);
  const more = () => void run(async () => {
    if (page === null) return;
    const next = await closedMatters(token, page.pageInfo.endCursor);
    setPage({ ...next, nodes: [...page.nodes, ...next.nodes] });
  });
  let lastMonth = '';
  return (
    <div className="matters">
      <div className="m-page">
        <div className="m-stop"><h1>Closed</h1></div>
        {error !== null && <p className="m-error" role="alert">{error}</p>}
        <div className="m-res">
          {page !== null && page.nodes.length === 0 && <p className="m-empty">Nothing closed yet.</p>}
          {page?.nodes.map((matter) => {
            const month = monthOf(matter.closedAt ?? matter.touchedAt);
            const header = month !== lastMonth ? <h3 className="m-month">{month}</h3> : null;
            lastMonth = month;
            return (
              <div key={matter.id}>
                {header}
                <Hit matter={matter} go={go} />
              </div>
            );
          })}
          {page?.pageInfo.hasNextPage && <button className="m-act m-more" onClick={more}>More</button>}
        </div>
      </div>
    </div>
  );
}
