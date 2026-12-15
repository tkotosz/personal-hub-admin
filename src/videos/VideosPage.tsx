import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { downloadFile } from '../files/api.ts';
import { PublicLink } from '../shares/PublicLink.tsx';
import type { PageProps } from '../shell/Shell.tsx';
import { size, when } from '../ui/format.ts';
import { Back, Chips, ErrorNote, Facts, PageHead, Pill, Sheet } from '../ui/parts.tsx';
import { useApi } from '../useApi.ts';
import {
  canShareFile,
  cancelRender,
  deleteVideo,
  getLibrary,
  getVideo,
  listDeletedVideos,
  listRenders,
  listVideos,
  parseSettingLines,
  PRESETS,
  renderVideo,
  restoreVideo,
  shareVideo,
  SIZES,
  syncLibrary,
  videoFile,
  videoLength,
  type Library,
  type Page,
  type Render,
  type Video,
} from './api.ts';

const PHASE: Record<string, string> = {
  LIBRARY: 'syncing the activities',
  MAP: 'drawing the map',
  RENDERING: 'rendering',
  ENCODING: 'saving',
};

const activities = (n: number) => `${n} ${n === 1 ? 'activity' : 'activities'}`;

/**
 * Videos: replays of the owner's activities, rendered on the server one at a time. `?video=<id>`
 * opens one (the player, share, download, public link, delete); `?new` the form for a new one;
 * `?tab=deleted` the videos deleted in the last 30 days.
 */
export function VideosPage(props: PageProps) {
  const video = props.search.get('video');
  if (video !== null) return <VideoView key={video} {...props} id={video} />;
  return <Videos {...props} />;
}

function Videos({ token, search, navigate, onSessionExpired }: PageProps) {
  const { busy, error, run, succeeded } = useApi(onSessionExpired);
  const deletedTab = search.get('tab') === 'deleted';
  const [library, setLibrary] = useState<Library | null>(null);
  const [renders, setRenders] = useState<Render[]>([]);
  const [page, setPage] = useState<Page<Video> | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const reload = useCallback(
    () =>
      run(async () => {
        const [lib, recent, videos] = await Promise.all([getLibrary(token), listRenders(token), deletedTab ? listDeletedVideos(token) : listVideos(token, null)]);
        setLibrary(lib);
        setRenders(recent);
        setPage(videos);
      }),
    [run, token, deletedTab],
  );
  useEffect(() => void reload(), [reload]);

  // While a render is queued or running, follow it every two seconds (quietly, without "busy").
  const active = renders.some((r) => r.state === 'QUEUED' || r.state === 'RUNNING');
  useEffect(() => {
    if (!active) return;
    const timer = setInterval(() => {
      void (async () => {
        try {
          const recent = await listRenders(token);
          const finished = recent.some((r) => r.state === 'DONE' && renders.find((old) => old.id === r.id)?.state !== 'DONE');
          setRenders(recent);
          if (finished && !deletedTab) setPage(await listVideos(token, null));
        } catch {
          /* the next tick tries again */
        }
      })();
    }, 2000);
    return () => clearInterval(timer);
  }, [active, renders, token, deletedTab]);

  const loadMore = () =>
    run(async () => {
      if (page === null) return;
      const next = await listVideos(token, page.pageInfo.endCursor);
      setPage({ ...next, nodes: [...page.nodes, ...next.nodes] });
    });

  const sync = async () => {
    if (succeeded(await run(() => syncLibrary(token)))) setNotice('Sync started: new activities are in the library in a minute.');
  };
  const cancel = async (id: string) => {
    if (succeeded(await run(() => cancelRender(token, id)))) await reload();
  };
  const restore = async (video: Video) => {
    if (succeeded(await run(() => restoreVideo(token, video.id)))) {
      setNotice(`${video.title} is back.`);
      await reload();
    }
  };

  const unfinished = renders.filter((r) => r.state === 'QUEUED' || r.state === 'RUNNING' || r.state === 'FAILED');
  const listAddress = deletedTab ? '/videos?tab=deleted' : '/videos';

  return (
    <>
      <PageHead title="Videos" sub="Replays of your activities, rendered on the server.">
        <button className="btn primary" onClick={() => navigate('/videos?new')}>
          New video
        </button>
      </PageHead>
      <ErrorNote message={error} onRetry={page === null ? () => void reload() : undefined} />
      {notice !== null && (
        <p className="ok" role="status">
          {notice}
        </p>
      )}
      {library !== null && (
        <div className="card status-line">
          <span>
            <b>Library</b>{' '}
            <span className="muted">
              {activities(library.activityCount)} · synced {library.lastSyncAt === null ? 'never' : when(library.lastSyncAt)}
            </span>
            {library.lastSyncError !== null && <span className="bad"> Last sync failed: {library.lastSyncError}</span>}
          </span>
          <button className="btn small" disabled={busy} onClick={() => void sync()}>
            Sync now
          </button>
        </div>
      )}
      {unfinished.length > 0 && (
        <div className="card list" aria-label="Renders">
          {unfinished.map((r) => (
            <div key={r.id} className="r">
              <div className="t">
                <b>{r.title}</b>
                {r.state === 'RUNNING' && (
                  <span>
                    <progress value={r.progress} max={1} aria-label={`${r.title} progress`} /> {PHASE[r.phase ?? ''] ?? 'working'}
                    {r.phase === 'RENDERING' && ` ${Math.round(r.progress * 100)}%`}
                  </span>
                )}
                {r.state === 'QUEUED' && <span>Queued{r.queuePosition ? `, ${r.queuePosition} before it` : ''}</span>}
                {r.state === 'FAILED' && <span className="bad">Failed: {r.error}</span>}
              </div>
              <div className="end">
                {r.state === 'QUEUED' ? (
                  <button className="btn small" disabled={busy} onClick={() => void cancel(r.id)}>
                    Cancel
                  </button>
                ) : r.state === 'FAILED' ? (
                  <Pill tone="bad">failed</Pill>
                ) : (
                  <Pill tone="warn">rendering</Pill>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
      <Chips
        label="Videos"
        value={deletedTab ? 'deleted' : 'videos'}
        choices={[
          { value: 'videos', label: 'Videos' },
          { value: 'deleted', label: 'Recently deleted' },
        ]}
        onChange={(v) => navigate(v === 'deleted' ? '/videos?tab=deleted' : '/videos')}
      />
      {page !== null && (
        <div className="card list">
          {page.nodes.length === 0 && <p className="muted empty">{deletedTab ? 'Nothing deleted in the last 30 days.' : 'No videos yet: make one with New video.'}</p>}
          {page.nodes.map((v) =>
            deletedTab ? (
              <div key={v.id} className="r">
                <div className="t">
                  <b>{v.title}</b>
                  <span>deleted {v.deletedAt === null ? '' : when(v.deletedAt)}; kept 30 days</span>
                </div>
                <div className="end">
                  <button className="btn small" disabled={busy} onClick={() => void restore(v)}>
                    Restore
                  </button>
                </div>
              </div>
            ) : (
              <a
                key={v.id}
                className="r link"
                href={`/videos?video=${encodeURIComponent(v.id)}`}
                onClick={(e) => {
                  e.preventDefault();
                  navigate(`/videos?video=${encodeURIComponent(v.id)}`);
                }}
              >
                <div className="t">
                  <b>{v.title}</b>
                  <span>
                    {videoLength(v.durationSeconds)} · {activities(v.activityCount)} · {size(v.sizeBytes)}
                  </span>
                </div>
                <div className="end">
                  {v.automatic && <Pill tone="plain">automatic</Pill>} {when(v.createdAt)}
                </div>
              </a>
            ),
          )}
          {page.pageInfo.hasNextPage && !deletedTab && (
            <button className="btn more" disabled={busy} onClick={() => void loadMore()}>
              Load more
            </button>
          )}
        </div>
      )}
      {search.has('new') && (
        <NewVideo
          token={token}
          onSessionExpired={onSessionExpired}
          onClose={() => navigate(listAddress)}
          onQueued={(render) => {
            setRenders([render, ...renders]);
            setNotice('Queued: it renders in the background, follow it above.');
            navigate(listAddress);
          }}
        />
      )}
    </>
  );
}

const EMPTY_FORM = { title: '', preset: 'recap', from: '', to: '', sports: '', durationSeconds: '', size: 'story', more: '', share: false };

/** The form for a new video: a preset, the activities (dates, sports), its length and size. */
function NewVideo({ token, onSessionExpired, onClose, onQueued }: { token: string; onSessionExpired: () => void; onClose: () => void; onQueued: (render: Render) => void }) {
  const { busy, error, run, succeeded } = useApi(onSessionExpired);
  const [form, setForm] = useState(EMPTY_FORM);
  const set = (field: keyof typeof EMPTY_FORM) => (e: { target: { value: string } }) => setForm({ ...form, [field]: e.target.value });

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const sports = form.sports
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const result = await run(() =>
      renderVideo(token, {
        ...(form.title.trim() ? { title: form.title.trim() } : {}),
        ...(form.preset ? { preset: form.preset } : {}),
        ...(form.from.trim() ? { from: form.from.trim() } : {}),
        ...(form.to.trim() ? { to: form.to.trim() } : {}),
        ...(sports.length ? { sports } : {}),
        ...(form.durationSeconds ? { durationSeconds: Number(form.durationSeconds) } : {}),
        size: form.size,
        settings: parseSettingLines(form.more),
        share: form.share,
      }),
    );
    if (succeeded(result) && result?.render) onQueued(result.render);
  };

  const preset = PRESETS.find((p) => p.name === form.preset);
  return (
    <Sheet title="New video" onClose={onClose}>
      <ErrorNote message={error} />
      <form className="form" onSubmit={(e) => void submit(e)}>
        <label>
          Kind
          <select value={form.preset} onChange={set('preset')}>
            {PRESETS.map((p) => (
              <option key={p.name} value={p.name}>
                {p.label}
              </option>
            ))}
            <option value="">No preset</option>
          </select>
          {preset !== undefined && <span>{preset.help}</span>}
        </label>
        <div className="two">
          <label>
            From
            <input value={form.from} onChange={set('from')} placeholder="2026-11 or 2026-11-05" />
          </label>
          <label>
            Until
            <input value={form.to} onChange={set('to')} placeholder="2026-11-30" />
          </label>
        </div>
        <label>
          Sports
          <input value={form.sports} onChange={set('sports')} placeholder="cycling, running… (every sport when empty)" />
        </label>
        <div className="two">
          <label>
            Length in seconds
            <input type="number" min={5} max={60} value={form.durationSeconds} onChange={set('durationSeconds')} placeholder="the preset's" />
          </label>
          <label>
            Size
            <select value={form.size} onChange={set('size')}>
              {SIZES.map((s) => (
                <option key={s.name} value={s.name}>
                  {s.label}
                </option>
              ))}
            </select>
          </label>
        </div>
        <label>
          Title
          <input value={form.title} onChange={set('title')} placeholder="made from the dates when empty" />
        </label>
        <label>
          More settings
          <textarea value={form.more} onChange={set('more')} rows={2} placeholder="one per line: camera=follow, totals-card=false…" />
        </label>
        <label className="check">
          <input type="checkbox" checked={form.share} onChange={(e) => setForm({ ...form, share: e.target.checked })} /> A public link when it is done (30 days)
        </label>
        <button className="btn primary" disabled={busy}>
          Render
        </button>
      </form>
    </Sheet>
  );
}

/** One video: the player, the device's share sheet, download, a public link, delete or restore. */
function VideoView({ token, id, navigate, onSessionExpired }: PageProps & { id: string }) {
  const { busy, error, setError, run, succeeded } = useApi(onSessionExpired);
  const [video, setVideo] = useState<Video | null | undefined>(undefined);
  const [file, setFile] = useState<File | null>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const reload = useCallback(() => run(async () => setVideo(await getVideo(token, id))), [run, token, id]);
  useEffect(() => void reload(), [reload]);
  useEffect(() => () => void (url !== null && URL.revokeObjectURL(url)), [url]);

  const play = (v: Video) =>
    run(async () => {
      const f = videoFile(await downloadFile(token, v.file.id), v.title);
      setFile(f);
      setUrl(URL.createObjectURL(f));
    });

  const back = <Back to="/videos" label="Videos" navigate={navigate} />;
  if (video === undefined) return <>{back}{error === null ? <p className="muted">Loading…</p> : <ErrorNote message={error} onRetry={() => void reload()} />}</>;
  if (video === null) return <>{back}<p className="muted">No video with this id: it may have been deleted for good.</p></>;

  const download = () => {
    if (url === null) return;
    const a = document.createElement('a');
    a.href = url;
    a.download = `${video.title}.mp4`;
    a.click();
  };

  // The share sheet must open within the tap, so it shares the file fetched for the player.
  const shareFile = async () => {
    if (file === null) return;
    setNotice(null);
    const outcome = await run(() => shareVideo(video, file, (data) => navigator.share(data), (videoId) => deleteVideo(token, videoId)));
    if (outcome?.kind === 'shared') setNotice('Shared.');
    if (outcome?.kind === 'shared-not-deleted') setError(`Shared, but not deleted: ${outcome.message}`);
    if (outcome?.kind === 'shared-and-deleted') {
      setNotice('Shared and deleted (restorable for 30 days).');
      await reload();
    }
  };

  const remove = async () => {
    setConfirmDelete(false);
    if (succeeded(await run(() => deleteVideo(token, video.id)))) {
      setNotice('Deleted: restorable for 30 days.');
      await reload();
    }
  };
  const restore = async () => {
    if (succeeded(await run(() => restoreVideo(token, video.id)))) {
      setNotice('Restored.');
      await reload();
    }
  };

  const deleted = video.deletedAt !== null;
  return (
    <>
      {back}
      <PageHead title={video.title} sub={`${videoLength(video.durationSeconds)} · ${activities(video.activityCount)} · ${when(video.createdAt)}`} />
      <ErrorNote message={error} />
      {notice !== null && (
        <p className="ok" role="status">
          {notice}
        </p>
      )}
      {deleted ? (
        <div className="card">
          <p className="muted">Deleted {when(video.deletedAt!)}: kept for 30 days.</p>
          <button className="btn primary" disabled={busy} onClick={() => void restore()}>
            Restore
          </button>
        </div>
      ) : (
        <div className="card">
          {url !== null && <video className="preview" src={url} controls autoPlay />}
          <div className="opts">
            {url === null && (
              <button className="btn primary" disabled={busy} onClick={() => void play(video)}>
                {busy ? 'Loading…' : 'Play'}
              </button>
            )}
            {file !== null && canShareFile(file) && (
              <button className="btn primary" disabled={busy} onClick={() => void shareFile()}>
                Share
              </button>
            )}
            {url !== null && (
              <button className="btn" onClick={download}>
                Download
              </button>
            )}
            <button className="btn danger" onClick={() => setConfirmDelete(true)}>
              Delete
            </button>
          </div>
          {video.automatic && <p className="muted">Made by an automation: deleted once shared (restorable for 30 days).</p>}
          {confirmDelete && (
            <div className="confirm" role="alert">
              Delete {video.title}? It can be restored for 30 days.
              <button className="btn danger" disabled={busy} onClick={() => void remove()}>
                Really delete
              </button>
              <button className="btn quiet" onClick={() => setConfirmDelete(false)}>
                Keep
              </button>
            </div>
          )}
        </div>
      )}
      <div className="card">
        <Facts
          facts={[
            ['Kind', PRESETS.find((p) => p.name === video.preset)?.label ?? video.preset],
            ['Size', `${video.width}×${video.height} · ${size(video.sizeBytes)}`],
            ['Settings', video.settings.length === 0 ? null : video.settings.map((s) => `${s.name}=${s.value}`).join(', ')],
            [
              'Public link',
              video.shareUrl === null ? null : (
                <a href={video.shareUrl} target="_blank" rel="noreferrer">
                  Open ↗
                </a>
              ),
            ],
          ]}
        />
        {!deleted && <PublicLink token={token} fileId={video.file.id} onSessionExpired={onSessionExpired} />}
      </div>
    </>
  );
}
