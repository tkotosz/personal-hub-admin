import { when } from '@tkotosz/adventure-kit/words';
import { UploadsPage } from './UploadsPage.tsx';
import { ReleasesPage, ReleaseStats } from './ReleasesPage.tsx';
import { MoviesPage } from './MoviesPage.tsx';
import { Discovery, DiscoveryAlert, credit } from './Discovery.tsx';
import { movieRule, orderedWords } from './alerts.ts';
import { AnimePage } from './AnimePage.tsx';
import { MangaList } from './MangaList.tsx';
import { WaitedMovies } from './WaitedMovies.tsx';
import { TrailerPage } from './Trailer.tsx';
import { CinemaAlert, cinemaChange } from './CinemaAlert.tsx';
import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react';
import type { PageProps } from '../shell/Shell.tsx';
import { createRule } from '../automations/api.ts';
import { useAvailable } from '../available.ts';
import { Back, ErrorNote, Facts, PageHead, Pill, Sheet } from '../ui/parts.tsx';
import { useApi } from '../useApi.ts';
import {
  addFeed,
  deleteFeed,
  every,
  fetchSource,
  field,
  host,
  loadExports,
  loadItem,
  loadItems,
  loadSource,
  loadSources,
  sourceState,
  updateSource,
  type ItemLink,
  type NewFeed,
  type SourceChanges,
  type SyncExport,
  type SyncItem,
  type SyncSource,
  type Topic,
} from './api.ts';

const at = (iso: string | null) => (iso === null ? null : new Date(iso).toLocaleString('en-GB'));

/**
 * Sources: the outside sources the sync service follows (feeds), how each one's fetching goes,
 * and adding one. `?source=<id>` opens one: its settings (on or off, how often, how many items it
 * keeps, its URL), fetching it now, deleting it, and its latest items.
 */
export function SourcesPage(props: PageProps) {
  if (props.search.has('youtube')) return <UploadsPage {...props} />;
  if (props.search.has('releases')) return <ReleasesPage {...props} />;
  if (props.search.has('anime')) return <AnimePage {...props} />;
  const discovery = props.search.get('discovery');
  if (discovery !== null) return <Discovery key={discovery} {...props} id={discovery} />;
  if (props.search.has('movies')) return <MoviesPage {...props} />;
  const trailer = props.search.get('trailer');
  if (trailer !== null) return <TrailerPage {...props} video={trailer} />;
  const item = props.search.get('item');
  if (item !== null) return <ItemView key={item} {...props} id={item} />;
  const opened = props.search.get('source');
  if (opened !== null) return <SourceView key={opened} {...props} id={opened} />;
  return <Sources {...props} />;
}

// A notification may be opened after the release has left the first page of the feed.
function ItemView({ token, id, navigate, onSessionExpired }: PageProps & { id: string }) {
  const { run, error } = useApi(onSessionExpired);
  const [item, setItem] = useState<SyncItem | null>();
  const reload = useCallback(() => run(async () => setItem(await loadItem(token, id))), [run, token, id]);
  useEffect(() => void reload(), [reload]);
  const back = <Back to="/sources" label="Sources" navigate={navigate} />;
  if (error !== null) return <>{back}<ErrorNote message={error} onRetry={() => void reload()} /></>;
  if (item === undefined) return <>{back}<p className="muted">Loading…</p></>;
  if (item === null) return <>{back}<p className="muted">This item is no longer in Sources.</p></>;
  return (
    <>
      {back}
      <PageHead title={item.title || '(no title)'} sub={item.source} />
      <Facts facts={[
        ['Category', field(item, 'category')],
        ['Change', cinemaChange(item)],
        ['Opens', field(item, 'day')],
        ['Original title', field(item, 'originalTitle')],
        ['Upload', field(item, 'release')],
        ['Genres', field(item, 'genreText') || null],
        ['Distributor', field(item, 'distributor')],
        ['Age rating', field(item, 'ageRating')],
        ['Published', at(item.publishedAt)],
        ['First seen', at(item.firstSeenAt)],
        ['Details', item.url && <a href={item.url} target="_blank" rel="noreferrer">Open on {host(item.url)}</a>],
      ]} />
    </>
  );
}

const sourceLabels = {
  YOUTUBE: 'YouTube subscriptions',
  GOODREADS: 'Goodreads library',
  IMDB: 'IMDb ratings and watchlist',
  MYANIMELIST: 'MyAnimeList anime and manga',
  TMDB: 'TMDB cinema openings',
  STEAM: 'Steam games',
  NCORE: 'nCore movies and series',
  IMDBDISCOVERY: 'IMDb Discovery',
  TAKEOUT: 'Google Takeouts, for Photos',
  HUCINEMA: 'Hungarian cinema openings',
  ANIME: 'Your anime on nyaa',
  MOVIES: 'Your movies: cinemas, nCore, trailers',
  MANGA: 'New chapters of your manga',
};

function Sources({ token, search, navigate, onSessionExpired }: PageProps) {
  const { busy, error, run, succeeded } = useApi(onSessionExpired);
  const [sources, setSources] = useState<SyncSource[] | null>(null);
  const [adding, setAdding] = useState(search.has('new'));

  const reload = useCallback(() => run(async () => setSources(await loadSources(token))), [run, token]);
  useEffect(() => void reload(), [reload]);

  const add = async (input: NewFeed) => {
    const result = await run(() => addFeed(token, input));
    if (succeeded(result) && result?.source) navigate(`/sources?source=${encodeURIComponent(result.source.id)}`);
  };

  return (
    <>
      <PageHead title="Sources" sub="Outside sources the hub follows: their new items are kept and announced, so rules can use them.">
        <button className="btn primary" onClick={() => setAdding(true)}>
          Add a feed
        </button>
      </PageHead>
      <ErrorNote message={error} onRetry={sources === null ? () => void reload() : undefined} />
      {sources !== null && (
        <div className="card list" aria-label="Sources">
          {sources.length === 0 && <p className="muted empty">No source yet: add a feed (a news site's RSS, a blog, a YouTube channel's feed).</p>}
          {sources.map((source) => {
            const state = sourceState(source);
            return (
              <a
                key={source.id}
                className="r link"
                href={`/sources?source=${encodeURIComponent(source.id)}`}
                onClick={(e) => {
                  e.preventDefault();
                  navigate(`/sources?source=${encodeURIComponent(source.id)}`);
                }}
              >
                <div className="t">
                  <b>{source.name}</b>
                  <span>
                    {source.kind === 'FEED' ? host(source.feedUrl) : sourceLabels[source.kind]} · {source.kind === 'GOODREADS' ? 'monthly' : 'every ' + every(source.youtubeStatus?.interval ?? source.fetchEverySeconds)}
                    {source.kind !== 'YOUTUBE' && source.kind !== 'TMDB' && !source.givesExports && ` · ${source.itemCount} items`}
                  </span>
                </div>
                <div className="end">
                  <Pill tone={state.tone}>{state.text}</Pill>
                  {source.status.lastFetchAt !== null && <span className="muted"> {when(source.status.lastFetchAt)}</span>}
                </div>
              </a>
            );
          })}
        </div>
      )}
      {adding && (
        <Sheet title="Add a feed" onClose={() => setAdding(false)}>
          <FeedForm busy={busy} error={error} onSave={add} />
        </Sheet>
      )}
    </>
  );
}

function SourceView({ token, id, navigate, onSessionExpired }: PageProps & { id: string }) {
  const { busy, error, run, succeeded } = useApi(onSessionExpired);
  const [source, setSource] = useState<SyncSource | null | undefined>(undefined);
  const [items, setItems] = useState<SyncItem[]>([]);
  const [exports, setExports] = useState<SyncExport[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const [changing, setChanging] = useState(false);
  const [alertOpen, setAlertOpen] = useState(false);
  const available = useAvailable();
  const [confirming, setConfirming] = useState(false);

  const reload = useCallback(
    () =>
      run(async () => {
        const loaded = await loadSource(token, id);
        setSource(loaded);
        setItems(loaded === null || loaded.kind === 'YOUTUBE' || loaded.kind === 'TMDB' || loaded.givesExports ? [] : await loadItems(token, loaded.name));
        setExports(loaded === null || !loaded.givesExports ? [] : await loadExports(token, loaded.name));
      }),
    [run, token, id],
  );
  useEffect(() => void reload(), [reload]);

  const back = <Back to="/sources" label="Sources" navigate={navigate} />;
  useEffect(() => {
    if ((source?.kind !== 'IMDBDISCOVERY' && source?.kind !== 'YOUTUBE' && source?.kind !== 'TMDB' && source?.kind !== 'GOODREADS' && source?.kind !== 'HUCINEMA' && source?.kind !== 'ANIME' && source?.kind !== 'MOVIES' && source?.kind !== 'MANGA') || busy || error) return;
    const scanning = source.kind === 'YOUTUBE' && source.enabled && source.status.failingSince === null
      && (source.youtubeStatus?.incomplete ?? 0) > 0;
    if (!source.fetchAsked && !scanning && (!source.enabled || source.status.lastFetchAt !== null)) return;
    const timer = window.setTimeout(() => void reload(), 10000);
    return () => window.clearTimeout(timer);
  }, [source, busy, error, reload]);

  if (source === undefined) return <>{back}{error === null ? <p className="muted">Loading…</p> : <ErrorNote message={error} onRetry={() => void reload()} />}</>;
  if (source === null) return <>{back}<p className="muted">No source with this id: it may have been deleted.</p></>;

  const change = async (changes: SourceChanges, done: string) => {
    setNotice(null);
    const result = await run(() => updateSource(token, source.id, changes));
    if (!succeeded(result)) return false;
    setNotice(done);
    await reload();
    return true;
  };
  const fetchNow = async () => {
    setNotice(null);
    const result = await run(() => fetchSource(token, source.id));
    if (!succeeded(result) || result === undefined) return;
    setNotice(
      result.queued
        ? source.kind === 'YOUTUBE' ? 'YouTube check queued.'
        : source.kind === 'TMDB' || source.kind === 'HUCINEMA' ? 'Calendar refresh queued.'
        : source.kind === 'ANIME' || source.kind === 'MOVIES' || source.kind === 'MANGA' ? 'Look-up queued.'
        : source.kind === 'IMDBDISCOVERY' ? 'Scan queued. The first successful scan quietly sets the baseline.'
        : source.kind === 'GOODREADS' ? 'Library export queued. Check Latest exports after it finishes.'
        : 'Asked: the fetch runs within a minute. IMDb prepares an export for a few minutes, so come back later.'
        : result.problem !== null
        ? `The fetch failed: ${result.problem.message}`
        : result.newItems.length === 0
          ? 'Fetched: nothing new.'
          : `Fetched: ${result.newItems.length} new ${result.newItems.length === 1 ? 'item' : 'items'}${result.announced ? ', announced' : ', kept without announcing (its first fetch)'}.`,
    );
    await reload();
  };
  const remove = async () => {
    setConfirming(false);
    const result = await run(() => deleteFeed(token, source.id));
    if (succeeded(result)) navigate('/sources');
  };

  const state = sourceState(source);
  const problem = source.status.lastProblem;
  const facts: [string, ReactNode][] = [
    ['Status', <Pill tone={state.tone}>{state.text}</Pill>],
    ['Feed', source.feedUrl === null ? null : <a href={source.feedUrl} target="_blank" rel="noreferrer">{source.feedUrl}</a>],
    [
      'Needs',
      source.connection === null ? null : (
        <a
          href="/connections"
          onClick={(e) => {
            e.preventDefault();
            navigate('/connections');
          }}
        >
          the {source.connection} connection, granted to sync
        </a>
      ),
    ],
    ['Item pages', source.feedUrl === null ? null : source.itemLink === 'GUID' ? "from each item's guid" : "from each item's link"],
    ['In Daybreak', source.kind === 'FEED' ? TOPICS[source.topic] : null],
    ['Fetched every', source.kind === 'GOODREADS' ? 'Calendar month (Europe/Budapest)' : every(source.youtubeStatus?.interval ?? source.fetchEverySeconds)],
    [
      'Keeps',
      source.kind === 'YOUTUBE' ? 'Up to 28 days' : source.kind === 'TMDB' ? '30 days from Monday · US cinema' : source.givesExports
        ? `the last ${source.keep} exports`
        : source.kind === 'HUCINEMA' ? `the whole calendar, and its newest ${source.keep} changes`
        : source.kind === 'ANIME' ? `the newest ${source.keep} episodes`
        : source.kind === 'MOVIES' ? `the movies on your watchlist, and the newest ${source.keep} things found`
        : source.kind === 'MANGA' ? `the manga you are reading, and the newest ${source.keep} chapters told`
        : source.kind === 'FEED' || source.kind === 'NCORE'
          ? `the newest ${source.keep} items, and those the feed still lists`
          : `the newest ${source.keep} versions of its entries`,
    ],
    ['Items kept', source.kind === 'TMDB' || source.givesExports ? null : `${source.itemCount}${source.newestItemAt === null ? '' : `, newest ${when(source.newestItemAt)}`}`],
    [
      'Announces',
      source.kind === 'YOUTUBE' ? 'New uploads after each channel’s first check' : source.kind === 'TMDB' ? 'No item announcements'
        : source.kind === 'HUCINEMA' ? 'New films, moved dates, and films that open within 7 days' : source.announcing
        ? !source.givesExports
          ? 'each new item (sync.item.received)'
          : source.kind === 'GOODREADS' ? 'Changed library exports only'
          : 'each new export (sync.export.received)'
        : 'not yet: the next fetch that works only fills the store',
    ],
    ['Fetch asked', source.fetchAsked ? 'yes: it runs within a minute' : null],
    ['Last fetch', at(source.status.lastFetchAt) ?? 'never'],
    ['Last success', at(source.status.lastSuccessAt)],
    ['Failing since', source.status.failingSince === null ? null : <span className="bad">{at(source.status.failingSince)}</span>],
    ['Last problem', problem === null ? null : `${problem.message} (${when(problem.at)})`],
    ['What to do', problem === null || source.status.failingSince === null ? null : problem.whatToDo],
    ['Added', at(source.createdAt)],
  ];

  return (
    <>
      {back}
      <PageHead title={source.name} sub={source.kind === 'FEED' ? host(source.feedUrl) : sourceLabels[source.kind]}>
        <button className="btn primary" disabled={busy || ((source.kind === 'GOODREADS' || source.kind === 'YOUTUBE') && source.fetchAsked)} onClick={() => void fetchNow()}>
          Fetch now
        </button>
        <button
          className="btn"
          disabled={busy || (source.kind === 'YOUTUBE' && !source.enabled && !source.youtubeStatus?.identity)}
          onClick={() => void change({ enabled: !source.enabled }, source.enabled ? `${source.name} is off: it is not fetched on schedule.` : `${source.name} is on.`)}
        >
          {source.enabled ? 'Switch off' : 'Switch on'}
        </button>
      </PageHead>
      <ErrorNote message={error} />
      {notice !== null && (
        <p className="ok" role="status">
          {notice}
        </p>
      )}
      <div className="card">
        <Facts facts={facts} />
        {source.kind === 'YOUTUBE' && <>
          {source.youtubeStatus?.identity ? <Facts facts={[
            ['YouTube identity', source.youtubeStatus.name + ' · ' + source.youtubeStatus.identity],
            ['Subscriptions', String(source.youtubeStatus.count)],
            ['Last subscription refresh', at(source.youtubeStatus.refreshedAt)],
            ['Incomplete checks', String(source.youtubeStatus.incomplete)],
          ]} /> : <p>Grant the read-only YouTube connection to Sync. Use Fetch now to verify the channel and subscription count before switching on.</p>}
          <p>Subscriptions refresh daily. Includes videos and Shorts. Switching off clears the saved uploads and subscriptions.</p>
          <button className="btn" onClick={() => navigate('/sources?youtube=1')}>Browse recent uploads</button>
        </>}
        {source.kind === 'GOODREADS' && <>
          <p>In Connections, save the full Cookie request header value from the signed-in Goodreads Import/Export page and grant Sync access. Replace it there if sign-in expires.</p>
          <p>Fetch now replaces the previous download on Goodreads. The first export is saved privately without notifying Media. Reconcile it once before enabling the automation.</p>
        </>}
        {source.kind === 'TMDB' && <ReleaseStats key={source.status.lastFetchAt} region="US" token={token} navigate={navigate} onSessionExpired={onSessionExpired} />}
        {source.kind === 'HUCINEMA' && <>
          <ReleaseStats key={source.status.lastFetchAt} region="HU" token={token} navigate={navigate} onSessionExpired={onSessionExpired} />
          <p>The film distributors' association publishes a new schedule every Thursday.</p>
          {available.mutations.has('createAutomationRule')
            ? <button className="btn primary" onClick={() => setAlertOpen(true)}>Add cinema alert</button>
            : <p>Alerts need <a href="/automations">Automations</a>.</p>}
        </>}
        {source.kind === 'ANIME' && <>
          <p>Looks through what nyaa brought in: every new episode of an anime you are watching, and the first one of an anime you planned.</p>
          <button className="btn" onClick={() => navigate('/sources?anime=all')}>Upcoming anime</button>
        </>}
        {source.kind === 'MOVIES' && <p>Looks for the movies on your IMDb watchlist: 7 days before one opens in Hungary, on the day, and at its first Hungarian HD upload to nCore. Until it opens, also for new trailers.</p>}
        {source.kind === 'MANGA' && <p>Looks on MangaUpdates once an hour for new chapters in English of the manga you are reading on MyAnimeList. A chapter is told once, whichever group releases it first.</p>}
        {source.kind === 'IMDBDISCOVERY' && <>
          <button className="btn" onClick={() => navigate('/sources?movies=1')}>Browse movie discoveries</button>
          <p>Movies first seen by the Hub in IMDb’s daily dataset. Older movies can appear too.</p>
          <p>{source.discoveryStats
            ? (source.discoveryStats.scans === 1 ? 'Baseline ready' : 'Comparison ' + (source.discoveryStats.scans - 1)) +
              ' · ' + source.discoveryStats.movies.toLocaleString() + ' movies · ' + source.discoveryStats.changes +
              ' changes · ' + source.discoveryStats.seconds + ' s'
            : source.enabled || source.fetchAsked ? 'Waiting for the baseline scan to finish. No alerts during setup.' : 'Switch on to build a silent baseline.'}</p>
          {credit}
          {available.mutations.has('createAutomationRule')
            ? <button className="btn primary" disabled={!source.enabled} onClick={() => setAlertOpen(true)}>Add discovery alert</button>
            : <p>Alerts need <a href="/automations">Automations</a>.</p>}
        </>}
        <div className="opts">
          {source.kind !== 'YOUTUBE' && source.kind !== 'TMDB' && <button className="btn" onClick={() => setChanging(true)}>
            Change settings
          </button>}
          {source.kind === 'NCORE' && available.mutations.has('createAutomationRule') && (
            <button className="btn" onClick={() => setAlertOpen(true)}>Add movie alert</button>
          )}
          {source.kind === 'FEED' && (
            <button className="btn danger" onClick={() => setConfirming(true)}>
              Delete
            </button>
          )}
        </div>
      </div>
      {confirming && (
        <div className="confirm" role="alert">
          Delete {source.name}? Its {source.itemCount} items go with it, and rules that pick its items get no more.
          <button className="btn danger" disabled={busy} onClick={() => void remove()}>
            Really delete
          </button>
          <button className="btn quiet" onClick={() => setConfirming(false)}>
            Keep
          </button>
        </div>
      )}
      {source.kind === 'MOVIES' && <WaitedMovies key={source.status.lastFetchAt} token={token} onSessionExpired={onSessionExpired} />}
      {source.kind === 'MANGA' && <MangaList key={source.status.lastFetchAt} token={token} onSessionExpired={onSessionExpired} />}
      {source.givesExports && (
        <>
          <h2>Latest exports</h2>
          <div className="card list" aria-label="Exports">
            {exports.length === 0 && <p className="muted empty">No export yet: the first fetch that works exports everything once.</p>}
            {exports.map((e) => (
              <div key={e.id} className="r">
                <div className="t">
                  <b>{e.export}</b>
                  <span>
                    {e.rows} rows · {e.path}
                  </span>
                </div>
                <div className="end muted">{when(e.receivedAt)}</div>
              </div>
            ))}
          </div>
        </>
      )}
      {source.kind !== 'YOUTUBE' && source.kind !== 'TMDB' && !source.givesExports && <h2>Latest items</h2>}
      {source.kind !== 'YOUTUBE' && source.kind !== 'TMDB' && !source.givesExports && <div className="card list" aria-label="Items">
        {items.length === 0 && <p className="muted empty">Nothing kept yet: the first fetch fills the store.</p>}
        {items.map((item) => {
          const by = field(item, 'author');
          const content = (
            <>
              <div className="t">
                <b>{item.title === '' ? '(no title)' : item.title}</b>
                <span>{[item.publishedAt === null ? null : when(item.publishedAt), by, field(item, 'category'), cinemaChange(item), field(item, 'genreText') || null].filter((s) => s !== null).join(' · ')}</span>
              </div>
              <div className="end muted">{when(item.firstSeenAt)}</div>
            </>
          );
          if (source.kind === 'IMDBDISCOVERY') {
            const to = '/sources?discovery=' + encodeURIComponent(field(item, 'imdbId') ?? '');
            return <a key={item.id} className="r link" href={to} onClick={e => { e.preventDefault(); navigate(to); }}>{content}</a>;
          }
          return item.url === null ? (
            <div key={item.id} className="r">
              {content}
            </div>
          ) : (
            <a key={item.id} className="r link" href={item.url} target="_blank" rel="noreferrer">
              {content}
            </a>
          );
        })}
      </div>}
      {alertOpen && source.kind === 'IMDBDISCOVERY' && (
        <Sheet title="Add discovery alert" onClose={() => setAlertOpen(false)}>
          <DiscoveryAlert {...{ token, navigate, onSessionExpired }} />
        </Sheet>
      )}
      {alertOpen && source.kind === 'HUCINEMA' && (
        <Sheet title="Add cinema alert" onClose={() => setAlertOpen(false)}>
          <CinemaAlert {...{ token, navigate, onSessionExpired }} enabled={source.enabled} />
        </Sheet>
      )}
      {alertOpen && source.kind === 'NCORE' && (
        <Sheet title="Add movie alert" onClose={() => setAlertOpen(false)}>
          <MovieAlert token={token} onSessionExpired={onSessionExpired} enabled={source.enabled}
            onSaved={(id) => navigate('/automations?rule=' + encodeURIComponent(id))} />
        </Sheet>
      )}
      {changing && (
        <Sheet title={`${source.name}: settings`} onClose={() => setChanging(false)}>
          <SettingsForm
            source={source}
            busy={busy}
            error={error}
            onSave={async (changes) => (await change(changes, `${source.name}: saved.`)) && setChanging(false)}
          />
        </Sheet>
      )}
    </>
  );
}

function MovieAlert({ token, onSessionExpired, enabled, onSaved }: Pick<PageProps, 'token' | 'onSessionExpired'> & { enabled: boolean; onSaved: (id: string) => void }) {
  const { busy, error, run, succeeded } = useApi(onSessionExpired);
  const [text, setText] = useState('');
  const words = text.trim().split(/[\s.*]+/).filter(Boolean);
  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (!words.length) return;
    const result = await run(() => createRule(token, movieRule(text.trim(), orderedWords(words))));
    if (succeeded(result) && result?.rule) onSaved(result.rule.id);
  };
  return (
    <form className="form" onSubmit={(e) => void save(e)}>
      <ErrorNote message={error} />
      <label>
        Movie title and optional release details
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Paper Kites 2026 1080p" required maxLength={92} pattern="[^\{\}]+" />
      </label>
      <p className="muted">Matches these words in order, ignoring case. The first new match sends a notification and turns the rule off.</p>
      {!enabled && <p>Switch on nCore in Sources to start checking for releases.</p>}
      <button className="btn primary" disabled={busy || !words.length}>Create alert</button>
    </form>
  );
}

const LINK_CHOICES: { value: ItemLink; label: string }[] = [
  { value: 'LINK', label: "the item's link (most feeds)" },
  { value: 'GUID', label: "the item's guid (a torrent site, whose link is the .torrent file)" },
];

function ItemLinkField({ value }: { value: ItemLink }) {
  return (
    <label>
      Item pages come from
      <select name="itemLink" defaultValue={value}>
        {LINK_CHOICES.map((c) => (
          <option key={c.value} value={c.value}>
            {c.label}
          </option>
        ))}
      </select>
    </label>
  );
}

const TOPICS: Record<Topic, string> = { HUNGARY: 'Hungary', WORLD: 'World', TECH: 'Tech', INTERESTS: 'Interests', NONE: 'not in it' };

function TopicField({ value }: { value: Topic }) {
  return (
    <label>
      In the morning edition (Daybreak)
      <select name="topic" defaultValue={value}>
        {Object.entries(TOPICS).map(([topic, label]) => (
          <option key={topic} value={topic}>
            {label}
          </option>
        ))}
      </select>
    </label>
  );
}

const topicOf = (form: FormData): Topic => {
  const value = String(form.get('topic'));
  return value in TOPICS ? (value as Topic) : 'NONE';
};
const itemLinkOf = (form: FormData): ItemLink => (form.get('itemLink') === 'GUID' ? 'GUID' : 'LINK');

function FeedForm({ busy, error, onSave }: { busy: boolean; error: string | null; onSave: (input: NewFeed) => Promise<unknown> }) {
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    void onSave({
      name: String(form.get('name') ?? '').trim(),
      url: String(form.get('url') ?? '').trim(),
      itemLink: itemLinkOf(form),
      topic: topicOf(form),
      fetchEverySeconds: Number(form.get('minutes') ?? 30) * 60,
      keep: Number(form.get('keep') ?? 200),
    });
  };
  return (
    <form className="form" onSubmit={submit}>
      <ErrorNote message={error} />
      <label>
        Name (lowercase letters and digits, starting with a letter; rules pick its items by it)
        <input name="name" autoComplete="off" pattern="[a-z][a-z0-9]{0,29}" maxLength={30} required placeholder="telex" />
      </label>
      <p className="muted">For nCore, enter your passkey in Connections and enable the built-in source.</p>
      <label>
        Feed URL (RSS or Atom)
        <input name="url" type="url" autoComplete="off" required placeholder="https://telex.hu/rss" />
      </label>
      <ItemLinkField value="LINK" />
      <TopicField value="NONE" />
      <label>
        Fetched every (minutes)
        <input name="minutes" type="number" min={5} max={10080} defaultValue={30} required />
      </label>
      <label>
        Items kept
        <input name="keep" type="number" min={1} max={1000} defaultValue={200} required />
      </label>
      <p className="muted">Its first fetch only fills the store; from then on each new item is announced.</p>
      <button className="btn primary" disabled={busy}>
        Add
      </button>
    </form>
  );
}

function SettingsForm({ source, busy, error, onSave }: { source: SyncSource; busy: boolean; error: string | null; onSave: (changes: SourceChanges) => Promise<unknown> }) {
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const url = String(form.get('url') ?? '').trim();
    void onSave({
      fetchEverySeconds: Number(form.get('minutes')) * 60,
      keep: Number(form.get('keep')),
      ...(source.feedUrl !== null && url !== source.feedUrl ? { feedUrl: url } : {}),
      ...(source.feedUrl !== null && itemLinkOf(form) !== source.itemLink ? { itemLink: itemLinkOf(form) } : {}),
      ...(source.kind === 'FEED' && topicOf(form) !== source.topic ? { topic: topicOf(form) } : {}),
    });
  };
  return (
    <form className="form" onSubmit={submit}>
      <ErrorNote message={error} />
      {source.feedUrl !== null && (
        <label>
          Feed URL (a new one starts quiet: its next fetch that works only fills the store)
          <input name="url" type="url" autoComplete="off" defaultValue={source.feedUrl} required />
        </label>
      )}
      {source.feedUrl !== null && <ItemLinkField value={source.itemLink} />}
      {source.kind === 'FEED' && <TopicField value={source.topic} />}
      {source.kind === 'GOODREADS' ? <input type="hidden" name="minutes" value={1440} /> : <label>
        Fetched every (minutes)
        <input name="minutes" type="number" min={5} max={10080} defaultValue={Math.round(source.fetchEverySeconds / 60)} required />
      </label>}
      <label>
        {source.givesExports ? 'Exports kept' : 'Items kept'}
        <input name="keep" type="number" min={1} max={1000} defaultValue={source.keep} required />
      </label>
      <button className="btn primary" disabled={busy}>
        Save
      </button>
    </form>
  );
}
