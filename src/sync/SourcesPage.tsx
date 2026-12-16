import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react';
import type { PageProps } from '../shell/Shell.tsx';
import { when } from '../ui/format.ts';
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
  loadItems,
  loadSource,
  loadSources,
  sourceState,
  updateSource,
  type ItemLink,
  type SourceChanges,
  type SyncExport,
  type SyncItem,
  type SyncSource,
} from './api.ts';

const at = (iso: string | null) => (iso === null ? null : new Date(iso).toLocaleString('en-GB'));

/**
 * Sources: the outside sources the sync service follows (feeds), how each one's fetching goes,
 * and adding one. `?source=<id>` opens one: its settings (on or off, how often, how many items it
 * keeps, its URL), fetching it now, deleting it, and its latest items.
 */
export function SourcesPage(props: PageProps) {
  const opened = props.search.get('source');
  if (opened !== null) return <SourceView key={opened} {...props} id={opened} />;
  return <Sources {...props} />;
}

function Sources({ token, search, navigate, onSessionExpired }: PageProps) {
  const { busy, error, run, succeeded } = useApi(onSessionExpired);
  const [sources, setSources] = useState<SyncSource[] | null>(null);
  const [adding, setAdding] = useState(search.has('new'));

  const reload = useCallback(() => run(async () => setSources(await loadSources(token))), [run, token]);
  useEffect(() => void reload(), [reload]);

  const add = async (input: { name: string; url: string; itemLink: ItemLink; fetchEverySeconds: number; keep: number }) => {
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
                    {source.kind === 'IMDB' ? 'IMDb ratings and watchlist' : source.kind === 'MYANIMELIST' ? 'MyAnimeList anime and manga' : source.kind === 'STEAM' ? 'Steam games' : host(source.feedUrl)} · every {every(source.fetchEverySeconds)}
                    {!source.givesExports && ` · ${source.itemCount} items`}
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
  const [confirming, setConfirming] = useState(false);

  const reload = useCallback(
    () =>
      run(async () => {
        const loaded = await loadSource(token, id);
        setSource(loaded);
        setItems(loaded === null || loaded.givesExports ? [] : await loadItems(token, loaded.name));
        setExports(loaded === null || !loaded.givesExports ? [] : await loadExports(token, loaded.name));
      }),
    [run, token, id],
  );
  useEffect(() => void reload(), [reload]);

  const back = <Back to="/sources" label="Sources" navigate={navigate} />;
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
        ? 'Asked: the fetch runs within a minute. IMDb prepares an export for a few minutes, so come back later.'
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
    ['Fetched every', every(source.fetchEverySeconds)],
    [
      'Keeps',
      source.givesExports
        ? `the last ${source.keep} exports`
        : source.kind === 'FEED'
          ? `the newest ${source.keep} items, and those the feed still lists`
          : `the newest ${source.keep} versions of its entries`,
    ],
    ['Items kept', source.givesExports ? null : `${source.itemCount}${source.newestItemAt === null ? '' : `, newest ${when(source.newestItemAt)}`}`],
    [
      'Announces',
      source.announcing
        ? !source.givesExports
          ? 'each new item (sync.item.received)'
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
      <PageHead title={source.name} sub={host(source.feedUrl)}>
        <button className="btn primary" disabled={busy} onClick={() => void fetchNow()}>
          Fetch now
        </button>
        <button
          className="btn"
          disabled={busy}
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
        <div className="opts">
          <button className="btn" onClick={() => setChanging(true)}>
            Change settings
          </button>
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
      {!source.givesExports && <h2>Latest items</h2>}
      {!source.givesExports && <div className="card list" aria-label="Items">
        {items.length === 0 && <p className="muted empty">Nothing kept yet: the first fetch fills the store.</p>}
        {items.map((item) => {
          const by = field(item, 'author');
          const content = (
            <>
              <div className="t">
                <b>{item.title === '' ? '(no title)' : item.title}</b>
                <span>{[item.publishedAt === null ? null : when(item.publishedAt), by, field(item, 'category')].filter((s) => s !== null).join(' · ')}</span>
              </div>
              <div className="end muted">{when(item.firstSeenAt)}</div>
            </>
          );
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

const itemLinkOf = (form: FormData): ItemLink => (form.get('itemLink') === 'GUID' ? 'GUID' : 'LINK');

function FeedForm({ busy, error, onSave }: { busy: boolean; error: string | null; onSave: (input: { name: string; url: string; itemLink: ItemLink; fetchEverySeconds: number; keep: number }) => Promise<unknown> }) {
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    void onSave({
      name: String(form.get('name') ?? '').trim(),
      url: String(form.get('url') ?? '').trim(),
      itemLink: itemLinkOf(form),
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
      <label>
        Feed URL (RSS or Atom)
        <input name="url" type="url" autoComplete="off" required placeholder="https://telex.hu/rss" />
      </label>
      <ItemLinkField value="LINK" />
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
      <label>
        Fetched every (minutes)
        <input name="minutes" type="number" min={5} max={10080} defaultValue={Math.round(source.fetchEverySeconds / 60)} required />
      </label>
      <label>
        Items kept
        <input name="keep" type="number" min={1} max={1000} defaultValue={source.keep} required />
      </label>
      <button className="btn primary" disabled={busy}>
        Save
      </button>
    </form>
  );
}
