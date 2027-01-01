import { count, hoursMinutes, km, sportName, when } from '@tkotosz/adventure-kit/words';
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { graphql } from '../api.ts';
import { useAvailable } from '../available.ts';
import { isOnMap, MAP_PATHS } from '../mapPage/addresses.ts';
import { PhotosDuring } from '../photos/PhotoGrid.tsx';
import type { PageProps } from '../shell/Shell.tsx';
import { OffSite } from '../site/OffSite.tsx';
import { REACHED, type ReachedSummit } from '../summits/api.ts';
import { SummitsReached } from '../summits/SummitsReached.tsx';
import { ErrorNote, PageHead, Rows, Sheet } from '../ui/parts.tsx';
import { WeatherCredit, WeatherStats } from '../weather/ActivityWeather.tsx';
import { ActivityCards } from './ActivityCards.tsx';
import { FilterBar } from './FilterBar.tsx';
import { addressWith, isFiltered, matching } from './filters.ts';
import { useOverview, type Overview } from './overview.ts';
import { ENTERED, TownsEntered, type EnteredTown } from './TownsEntered.tsx';
import { sendAgain } from './resend.ts';
import { TrackMap } from './TrackMap.tsx';
import { useFilters } from './useFilters.ts';
import { useApi } from '../useApi.ts';
import {
  getActivity,
  getConnections,
  importGarminExport,
  importStravaExport,
  renameActivity,
  syncActivities,
  TARGET_LABEL,
  type GarminStatus,
  type OpenedActivity as Opened,
  type TitleTarget,
} from './api.ts';

/** Where an activity went: its track and the summits it reached, on the map, and the towns it went through (both in order). */
type OnMap = { track: Track | null; summits: ReachedSummit[]; towns: EnteredTown[] };
type Track = { points: { latitude: number | null; longitude: number | null }[] };

const NO_POINTS: Track['points'] = [];

async function onMap(token: string, id: string): Promise<OnMap | null> {
  const data = await graphql<{ activity: OnMap | null }>(
    token,
    `query ActivityOnMap($id: ID!) { activity(id: $id) { track(maxPoints: 600) { points { latitude longitude } } summits { ${REACHED} } towns { ${ENTERED} } } }`,
    { id },
  );
  return data.activity;
}

/** How many are listed at first, and more each time. */
const AT_ONCE = 50;
const NO_ACTIVITIES: Overview[] = [];

/** How they are shown: as cards, to look back, or as a compact list, to find one. This device keeps the choice. */
type View = 'cards' | 'list';
const VIEW = 'activities.view';
const VIEWS: { value: View; label: string }[] = [
  { value: 'cards', label: 'Cards' },
  { value: 'list', label: 'List' },
];

/** Activities: the list, or one opened (`?activity=<id>`) with its track, summits, towns, links and its name to change. */
export function ActivitiesPage(page: PageProps) {
  // Here, so the list is as long as it was when an opened activity is closed.
  const [shown, setShown] = useState(AT_ONCE);
  const openedId = page.search.get('activity');
  if (openedId !== null) return <OpenedActivity key={openedId} id={openedId} token={page.token} navigate={page.navigate} onSessionExpired={page.onSessionExpired} />;
  return <ActivityList {...page} shown={shown} onShow={setShown} />;
}

/**
 * The Garmin sync and where names are kept the same, every activity with filters (in the address:
 * `?from=YYYY-MM-DD` from a widget), and imports of Strava and Garmin exports.
 */
function ActivityList({ token, path, search, navigate, onSessionExpired, shown, onShow }: PageProps & { shown: number; onShow: (shown: number) => void }) {
  const { busy, error, run, succeeded } = useApi(onSessionExpired);
  const { activities, error: listError, reload } = useOverview(token, false, onSessionExpired);
  const [filters, changeFilters] = useFilters(path, search, navigate);
  const [garmin, setGarmin] = useState<GarminStatus | null>(null);
  const [targets, setTargets] = useState<TitleTarget[]>([]);
  const [importing, setImporting] = useState(false);
  const [view, setView] = useState<View>(() => (localStorage.getItem(VIEW) === 'list' ? 'list' : 'cards'));
  const [notice, setNotice] = useState<string | null>(null);
  const found = useMemo(() => matching(activities ?? NO_ACTIVITIES, filters, new Date()), [activities, filters]);

  const reloadStatus = useCallback(
    () =>
      run(async () => {
        const answer = await getConnections(token);
        setGarmin(answer.garminStatus);
        setTargets(answer.titleTargets);
      }),
    [run, token],
  );
  useEffect(() => void reloadStatus(), [reloadStatus]);

  const sync = async () => {
    if (succeeded(await run(() => syncActivities(token)))) setNotice('Sync started: new activities show up in a minute.');
  };

  const show = (next: View) => {
    localStorage.setItem(VIEW, next);
    setView(next);
  };
  const open = useCallback((id: string) => navigate(`/activities?activity=${encodeURIComponent(id)}`), [navigate]);
  const listed = useMemo(() => found.slice(0, shown), [found, shown]);
  const more = found.length > shown && (
    <button className="btn more" onClick={() => onShow(shown + AT_ONCE)}>
      Show more
    </button>
  );

  const map = addressWith(MAP_PATHS.routes, filters);
  const total = km(found.reduce((sum, a) => sum + a.distanceMeters, 0));
  return (
    <>
      <PageHead title="Activities" sub={activities === undefined ? undefined : `${count(found.length)} ${isFiltered(filters) ? 'found' : 'in the hub'} · ${total}`}>
        <button className="btn" disabled={busy} onClick={() => void sync()}>
          Sync now
        </button>
        <button className="btn" onClick={() => setImporting(true)}>
          Import
        </button>
      </PageHead>
      {notice !== null && <p className="ok" role="status">{notice}</p>}
      <ErrorNote message={error} />
      <ErrorNote message={listError} onRetry={() => void reload()} />

      {garmin !== null && (
        <div className="card status-line">
          <span>
            <b>Garmin</b>{' '}
            {!garmin.keySet ? (
              <span className="bad">no key: enter it on Connections</span>
            ) : garmin.lastSyncError !== null ? (
              <span className="bad">sync failing: {garmin.lastSyncError}</span>
            ) : (
              <span className="muted">synced {garmin.lastSyncAt === null ? 'never' : when(garmin.lastSyncAt)}</span>
            )}
          </span>
          {targets.map((t) => (
            <span key={t.name}>
              <b>{TARGET_LABEL[t.name] ?? t.name}</b> <span className={t.connected ? 'muted' : 'bad'}>{t.connected ? 'names kept the same' : 'not connected'}</span>
            </span>
          ))}
        </div>
      )}

      <FilterBar
        activities={activities ?? NO_ACTIVITIES}
        filters={filters}
        onChange={(next) => {
          onShow(AT_ONCE);
          changeFilters(next);
        }}
      >
        <div className="view-switch" role="group" aria-label="Show as">
          {VIEWS.map(({ value, label }) => (
            <button key={value} aria-pressed={view === value} onClick={() => show(value)}>
              {label}
            </button>
          ))}
        </div>
        <a
          className="btn"
          href={map}
          onClick={(e) => {
            e.preventDefault();
            navigate(map);
          }}
        >
          Map
        </a>
      </FilterBar>

      {activities !== undefined && view === 'cards' && (
        <>
          {found.length === 0 && <p className="muted empty">No activities.</p>}
          <ActivityCards activities={listed} token={token} onOpen={open} onSessionExpired={onSessionExpired} />
          {more}
        </>
      )}
      {activities !== undefined && view === 'list' && (
        <div className="card list">
          {found.length === 0 && <p className="muted empty">No activities.</p>}
          {listed.map((a) => (
            <a
              key={a.id}
              className="r link"
              href={`/activities?activity=${a.id}`}
              onClick={(e) => {
                e.preventDefault();
                open(a.id);
              }}
            >
              <div className="t">
                <b>{a.name}</b>
                <span>
                  {sportName(a.sport)} · {km(a.distanceMeters)} · {hoursMinutes(a.durationSeconds)}
                </span>
              </div>
              <div className="end">{new Date(a.startedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}</div>
            </a>
          ))}
          {more}
        </div>
      )}

      {importing && (
        <ImportSheet
          onClose={() => setImporting(false)}
          onImport={async (kind, path) => {
            const result = await run(() => (kind === 'strava' ? importStravaExport(token, path) : importGarminExport(token, path)));
            if (succeeded(result)) {
              setImporting(false);
              setNotice('Import started: the activities the hub lacks come in over the next minutes.');
            }
          }}
          busy={busy}
        />
      )}
    </>
  );
}

function ImportSheet({ busy, onClose, onImport }: { busy: boolean; onClose: () => void; onImport: (kind: 'strava' | 'garmin', path: string) => Promise<void> }) {
  const [kind, setKind] = useState<'strava' | 'garmin'>('strava');
  const [path, setPath] = useState('activities/imports/');
  return (
    <Sheet title="Import an export" onClose={onClose}>
      <p className="muted">Upload the export ZIP to the hub's files first (Files, activities/imports/), then give its path here.</p>
      <form
        className="form"
        onSubmit={(e) => {
          e.preventDefault();
          void onImport(kind, path.trim());
        }}
      >
        <div className="opts">
          <button type="button" className={`btn${kind === 'strava' ? ' primary' : ''}`} onClick={() => setKind('strava')}>
            Strava export
          </button>
          <button type="button" className={`btn${kind === 'garmin' ? ' primary' : ''}`} onClick={() => setKind('garmin')}>
            Garmin export
          </button>
        </div>
        <label>
          Path of the ZIP in the hub's files
          <input value={path} onChange={(e) => setPath(e.target.value)} />
        </label>
        <button className="btn primary" disabled={busy}>
          Import
        </button>
      </form>
    </Sheet>
  );
}

/** One activity: its track and numbers, the photos taken during it, where it is elsewhere, its name to change. */
function OpenedActivity({ id, token, navigate, onSessionExpired }: { id: string; token: string; navigate: (to: string) => void; onSessionExpired: () => void }) {
  const { busy, error, run, succeeded } = useApi(onSessionExpired);
  const [activity, setActivity] = useState<Opened | null | undefined>(undefined);
  const [map, setMap] = useState<OnMap | null>(null);
  const [editing, setEditing] = useState<{ name: string; description: string } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  /** The list or the map it was opened from: back goes there as it was, with its filters. */
  const [from] = useState<unknown>(() => history.state?.from);
  const [sending, setSending] = useState(false);
  const isOpen = useRef(true);
  const hasPhotos = useAvailable().queries.has('photos');

  useEffect(() => {
    void run(async () => {
      setActivity(await getActivity(token, id));
      setMap(await onMap(token, id));
    });
  }, [run, token, id]);

  useEffect(() => {
    isOpen.current = true;
    return () => {
      isOpen.current = false;
    };
  }, []);

  // Kept between renders: a new list would draw the map again.
  const places = useMemo(() => map?.summits.map((s) => s.summit), [map]);

  const isFromMap = isOnMap(String(from));
  const back = (
    <a
      className="back"
      href="/activities"
      onClick={(e) => {
        e.preventDefault();
        if (from === '/activities' || isFromMap) history.back();
        else navigate('/activities');
      }}
    >
      ‹ {isFromMap ? 'Map' : 'Activities'}
    </a>
  );
  if (activity === undefined) return <>{back}<ErrorNote message={error} /></>;
  if (activity === null) return <>{back}<p className="error" role="alert">No activity with this id.</p></>;

  const rename = async (e: FormEvent) => {
    e.preventDefault();
    if (editing === null) return;
    const result = await run(() => renameActivity(token, activity.id, editing.name, editing.description));
    if (succeeded(result) && result?.activity) {
      setActivity(result.activity);
      setEditing(null);
      setNotice('Renamed: the name goes to Strava and Ride with GPS too.');
    }
  };

  const resend = async () => {
    setNotice(null);
    setSending(true);
    const result = await run(() => sendAgain(token, activity.id, () => isOpen.current));
    setSending(false);
    if (!succeeded(result) || !result?.state) return;
    const { state, words } = result;
    setActivity((shown) => (shown ? { ...shown, ...state } : shown));
    setNotice(words);
  };

  const links = [
    ['Garmin Connect', activity.links.garmin],
    ['Strava', activity.links.strava],
    ['Ride with GPS', activity.links.ridewithgps],
  ].filter((l): l is [string, string] => l[1] !== null);

  return (
    <>
      {back}
      <PageHead title={activity.name} sub={`${sportName(activity.sport)} · ${new Date(activity.startedAt).toLocaleString('en-GB', { dateStyle: 'full', timeStyle: 'short' })}`}>
        {activity.ends !== null && activity.filePath !== null && (
          <button className="btn" onClick={() => navigate(`/wornways?activity=${encodeURIComponent(activity.id)}`)}>
            Make a video
          </button>
        )}
        <button className="btn" onClick={() => setEditing({ name: activity.name, description: activity.description })}>
          Rename
        </button>
        <button className="btn" disabled={busy} title="To Strava and Ride with GPS, when the name there is not the hub's" onClick={() => void resend()}>
          {sending ? 'Sending…' : 'Send name again'}
        </button>
      </PageHead>
      {notice !== null && <p className="ok" role="status">{notice}</p>}
      <ErrorNote message={error} />
      <div className="card">
        <TrackMap points={map?.track?.points ?? NO_POINTS} summits={places} height={300} />
        <div className="stats">
          <div>
            <b>{km(activity.distanceMeters)}</b>
            <span>distance</span>
          </div>
          <div>
            <b>{hoursMinutes(activity.durationSeconds)}</b>
            <span>time</span>
          </div>
          {activity.elevationGainMeters !== null && (
            <div>
              <b>{count(activity.elevationGainMeters)} m</b>
              <span>climb</span>
            </div>
          )}
          {activity.weather !== null && <WeatherStats weather={activity.weather} />}
        </div>
        {activity.weather !== null && <WeatherCredit />}
      </div>
      {activity.description !== '' && <p className="card prose">{activity.description}</p>}
      <SummitsReached reached={map?.summits ?? []} navigate={navigate} />
      <TownsEntered entered={map?.towns ?? []} navigate={navigate} />
      {hasPhotos && (
        <PhotosDuring
          from={activity.startedAt}
          to={new Date(Date.parse(activity.startedAt) + activity.durationSeconds * 1000).toISOString()}
          token={token}
          onSessionExpired={onSessionExpired}
        />
      )}
      <div className="card">
        <Rows
          empty="Not known elsewhere."
          rows={[
            ...links.map(([name, url]) => ({
              key: name,
              title: (
                <a href={url} target="_blank" rel="noreferrer">
                  {name} ↗
                </a>
              ),
            })),
            ...activity.pendingTitlePushes.map((p) => ({
              key: `push-${p.target}`,
              title: `Name still to send to ${TARGET_LABEL[p.target] ?? p.target}`,
              sub: p.lastError ?? `${p.attempts} attempts`,
            })),
            ...(activity.filePath === null ? [] : [{ key: 'file', title: 'Original file', sub: activity.filePath }]),
          ]}
        />
      </div>
      <OffSite
        activityId={activity.id}
        isOff={activity.isOffSite}
        token={token}
        onSessionExpired={onSessionExpired}
        onChanged={(isOffSite) => setActivity((shown) => shown && { ...shown, isOffSite })}
      />
      {editing !== null && (
        <Sheet title="Rename" onClose={() => setEditing(null)}>
          <form className="form" onSubmit={(e) => void rename(e)}>
            <label>
              Name
              <input value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} required />
            </label>
            <label>
              Description
              <textarea rows={4} value={editing.description} onChange={(e) => setEditing({ ...editing, description: e.target.value })} />
            </label>
            <button className="btn primary" disabled={busy}>
              Save
            </button>
          </form>
        </Sheet>
      )}
    </>
  );
}
