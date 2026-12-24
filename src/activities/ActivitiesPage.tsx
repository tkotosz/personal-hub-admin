import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { graphql } from '../api.ts';
import { useAvailable } from '../available.ts';
import { PhotosDuring } from '../photos/PhotoGrid.tsx';
import type { PageProps } from '../shell/Shell.tsx';
import { count, hoursMinutes, km, sportName, when } from '../ui/format.ts';
import { REACHED, type ReachedSummit } from '../summits/api.ts';
import { SummitsReached } from '../summits/SummitsReached.tsx';
import { ENTERED, type EnteredTown } from '../towns/api.ts';
import { TownsEntered } from '../towns/TownsEntered.tsx';
import { ErrorNote, PageHead, Rows, Sheet } from '../ui/parts.tsx';
import { WeatherCredit, WeatherStats } from '../weather/ActivityWeather.tsx';
import { TrackMap } from './TrackMap.tsx';
import { useApi } from '../useApi.ts';
import {
  getActivity,
  getConnections,
  importGarminExport,
  importStravaExport,
  listActivities,
  renameActivity,
  syncActivities,
  TARGET_LABEL,
  type Activity,
  type ActivityFilter,
  type ActivityPage,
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

/**
 * Activities: the Garmin sync and where names are kept the same, the list with filters
 * (`?from=YYYY-MM-DD` from a widget), an opened activity (`?activity=<id>`) with its track, summits, towns,
 * links and its name to change, and imports of Strava and Garmin exports.
 */
export function ActivitiesPage({ token, search, navigate, onSessionExpired }: PageProps) {
  const { busy, error, run, succeeded } = useApi(onSessionExpired);
  const openedId = search.get('activity');
  const [garmin, setGarmin] = useState<GarminStatus | null>(null);
  const [targets, setTargets] = useState<TitleTarget[]>([]);
  const [filter, setFilter] = useState<ActivityFilter>({ from: search.get('from'), to: null, sport: null });
  const [page, setPage] = useState<ActivityPage | null>(null);
  const [filtering, setFiltering] = useState(false);
  const [importing, setImporting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const reloadStatus = useCallback(
    () =>
      run(async () => {
        const answer = await getConnections(token);
        setGarmin(answer.garminStatus);
        setTargets(answer.titleTargets);
      }),
    [run, token],
  );
  const reloadList = useCallback(() => run(async () => setPage(await listActivities(token, filter, null))), [run, token, filter]);
  useEffect(() => void reloadStatus(), [reloadStatus]);
  useEffect(() => void reloadList(), [reloadList]);

  const loadMore = () =>
    run(async () => {
      if (page === null) return;
      const next = await listActivities(token, filter, page.pageInfo.endCursor);
      setPage({ ...next, nodes: [...page.nodes, ...next.nodes] });
    });

  const sync = async () => {
    if (succeeded(await run(() => syncActivities(token)))) setNotice('Sync started: new activities show up in a minute.');
  };

  if (openedId !== null) {
    return <OpenedActivity id={openedId} token={token} navigate={navigate} onSessionExpired={onSessionExpired} onRenamed={() => void reloadList()} />;
  }

  const filtered = filter.from !== null || filter.to !== null || filter.sport !== null;
  return (
    <>
      <PageHead title="Activities" sub={page === null ? undefined : `${count(page.totalCount)} ${filtered ? 'found' : 'in the hub'}`}>
        <button className="btn" disabled={busy} onClick={() => void sync()}>
          Sync now
        </button>
        <button className="btn" onClick={() => setImporting(true)}>
          Import
        </button>
      </PageHead>
      {notice !== null && <p className="ok" role="status">{notice}</p>}
      <ErrorNote message={error} />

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

      <div className="toolbar">
        <button className={`btn${filtered ? ' primary' : ''}`} onClick={() => setFiltering(true)}>
          {filtered ? 'Filtered' : 'Filter'}
        </button>
        {filtered && (
          <button className="btn quiet" onClick={() => setFilter({ from: null, to: null, sport: null })}>
            Clear filter
          </button>
        )}
      </div>

      {page !== null && (
        <div className="card list">
          {page.nodes.length === 0 && <p className="muted empty">No activities.</p>}
          {page.nodes.map((a) => (
            <a
              key={a.id}
              className="r link"
              href={`/activities?activity=${a.id}`}
              onClick={(e) => {
                e.preventDefault();
                navigate(`/activities?activity=${encodeURIComponent(a.id)}`);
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
          {page.pageInfo.hasNextPage && (
            <button className="btn more" disabled={busy} onClick={() => void loadMore()}>
              Load more
            </button>
          )}
        </div>
      )}

      {filtering && (
        <FilterSheet
          filter={filter}
          onClose={() => setFiltering(false)}
          onApply={(next) => {
            setFilter(next);
            setFiltering(false);
          }}
        />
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

function FilterSheet({ filter, onClose, onApply }: { filter: ActivityFilter; onClose: () => void; onApply: (filter: ActivityFilter) => void }) {
  const [draft, setDraft] = useState(filter);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    onApply({ from: draft.from || null, to: draft.to || null, sport: draft.sport?.trim() || null });
  };
  return (
    <Sheet title="Filter activities" onClose={onClose}>
      <form className="form" onSubmit={submit}>
        <label>
          From
          <input type="date" value={draft.from ?? ''} onChange={(e) => setDraft({ ...draft, from: e.target.value })} />
        </label>
        <label>
          Before
          <input type="date" value={draft.to ?? ''} onChange={(e) => setDraft({ ...draft, to: e.target.value })} />
        </label>
        <label>
          Sport
          <input placeholder="cycling, running, hiking…" value={draft.sport ?? ''} onChange={(e) => setDraft({ ...draft, sport: e.target.value })} />
        </label>
        <button className="btn primary">Show</button>
      </form>
    </Sheet>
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
function OpenedActivity({ id, token, navigate, onSessionExpired, onRenamed }: { id: string; token: string; navigate: (to: string) => void; onSessionExpired: () => void; onRenamed: () => void }) {
  const { busy, error, run, succeeded } = useApi(onSessionExpired);
  const [activity, setActivity] = useState<Opened | null | undefined>(undefined);
  const [map, setMap] = useState<OnMap | null>(null);
  const [editing, setEditing] = useState<{ name: string; description: string } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const hasPhotos = useAvailable().queries.has('photos');

  useEffect(() => {
    void run(async () => {
      setActivity(await getActivity(token, id));
      setMap(await onMap(token, id));
    });
  }, [run, token, id]);

  // Kept between renders: a new list would draw the map again.
  const places = useMemo(() => map?.summits.map((s) => s.summit), [map]);

  const back = (
    <a
      className="back"
      href="/activities"
      onClick={(e) => {
        e.preventDefault();
        navigate('/activities');
      }}
    >
      ‹ Activities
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
      onRenamed();
    }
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
