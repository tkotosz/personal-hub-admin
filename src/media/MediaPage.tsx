import { useCallback, useEffect, useState, type FormEvent } from 'react';
import type { PageProps } from '../shell/Shell.tsx';
import { Chips, ErrorNote, Facts, PageHead, Sheet } from '../ui/parts.tsx';
import { useApi } from '../useApi.ts';
import {
  changesOf,
  createEntry,
  dateText,
  deleteEntry,
  formOf,
  getEntry,
  importExport,
  IMPORT_LABEL,
  inputOf,
  KIND_LABEL,
  KINDS,
  listEntries,
  NO_FILTER,
  ORDER_LABEL,
  ratingText,
  restoreEntry,
  STATUS_LABEL,
  thisMonth,
  updateEntry,
  type EntryForm,
  type ImportSource,
  type MediaEntry,
  type MediaFilter,
  type MediaKind,
  type MediaOrder,
  type MediaPage as Page,
  type MediaStatus,
} from './api.ts';

const STATUSES: MediaStatus[] = ['IN_PROGRESS', 'FINISHED', 'WANT_TO', 'PAUSED', 'DROPPED'];

/** The filter a link asks for: `?status=IN_PROGRESS`, `?kind=BOOK`, `?order=RATING`. */
function filterFrom(search: URLSearchParams): MediaFilter {
  const status = search.get('status') as MediaStatus | null;
  const kind = search.get('kind') as MediaKind | null;
  const order = search.get('order') as MediaOrder | null;
  return {
    ...NO_FILTER,
    status: status !== null && status in STATUS_LABEL ? status : null,
    kind: kind !== null && kind in KIND_LABEL ? kind : null,
    order: order !== null && order in ORDER_LABEL ? order : NO_FILTER.order,
    minOutOfTen: order === 'RATING' ? 8 : null,
  };
}

/**
 * Media: what the owner watched, read and played, and wants to. Filters by kind and status, a
 * text search, the order; `?entry=<id>` opens one, `?new` the form for a new one.
 */
export function MediaPage({ token, search, navigate, onSessionExpired }: PageProps) {
  const { busy, error, run, succeeded } = useApi(onSessionExpired);
  const [filter, setFilter] = useState<MediaFilter>(() => filterFrom(search));
  const [text, setText] = useState('');
  const [page, setPage] = useState<Page | null>(null);
  const [importing, setImporting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const opened = search.get('entry');
  const adding = search.has('new');

  const reload = useCallback(() => run(async () => setPage(await listEntries(token, filter, null))), [run, token, filter]);
  useEffect(() => void reload(), [reload]);

  const loadMore = () =>
    run(async () => {
      if (page === null) return;
      const next = await listEntries(token, filter, page.pageInfo.endCursor);
      setPage({ ...next, nodes: [...page.nodes, ...next.nodes] });
    });

  const close = () => navigate('/media');
  const done = (message: string) => {
    setNotice(message);
    close();
    void reload();
  };

  return (
    <>
      <PageHead title="Media" sub={page === null ? 'Loading…' : `${page.totalCount} ${filter.deleted ? 'in the bin' : 'entries'}`}>
        <button className="btn primary" onClick={() => navigate('/media?new')}>
          Add
        </button>
        <button className="btn" onClick={() => setImporting(true)}>
          Import
        </button>
      </PageHead>
      <ErrorNote message={error} onRetry={() => void reload()} />
      {notice !== null && (
        <p className="ok" role="status">
          {notice}
        </p>
      )}

      <Chips
        label="Kind"
        value={filter.kind}
        choices={[{ value: null, label: 'All' }, ...KINDS.map((k) => ({ value: k.kind as MediaKind | null, label: k.label }))]}
        onChange={(kind) => setFilter({ ...filter, kind })}
      />
      <Chips
        label="Status"
        value={filter.status}
        choices={[{ value: null, label: 'Any status' }, ...STATUSES.map((s) => ({ value: s as MediaStatus | null, label: STATUS_LABEL[s] }))]}
        onChange={(status) => setFilter({ ...filter, status })}
      />
      <form
        className="searchbar"
        onSubmit={(e) => {
          e.preventDefault();
          setFilter({ ...filter, text: text.trim() });
        }}
      >
        <input type="search" placeholder="Title or creator" aria-label="Find in media" value={text} onChange={(e) => setText(e.target.value)} />
        <select aria-label="Order" value={filter.order} onChange={(e) => setFilter({ ...filter, order: e.target.value as MediaOrder })} style={{ width: 'auto' }}>
          {(Object.keys(ORDER_LABEL) as MediaOrder[]).map((o) => (
            <option key={o} value={o}>
              {ORDER_LABEL[o]}
            </option>
          ))}
        </select>
      </form>
      <div className="toolbar">
        {filter.minOutOfTen !== null && (
          <button className="btn small primary" onClick={() => setFilter({ ...filter, minOutOfTen: null })}>
            {filter.minOutOfTen}+ out of 10 ✕
          </button>
        )}
        <button className={`btn small${filter.deleted ? ' primary' : ''}`} onClick={() => setFilter({ ...filter, deleted: !filter.deleted })}>
          {filter.deleted ? 'Showing the bin ✕' : 'Bin'}
        </button>
      </div>

      {page !== null && (
        <div className="card list">
          {page.nodes.length === 0 && <p className="muted empty">Nothing here.</p>}
          {page.nodes.map((entry) => (
            <a
              key={entry.id}
              className="r link"
              href={`/media?entry=${entry.id}`}
              onClick={(e) => {
                e.preventDefault();
                navigate(`/media?entry=${encodeURIComponent(entry.id)}`);
              }}
            >
              <Cover entry={entry} />
              <div className="t">
                <b>{entry.title}</b>
                <span>{[KIND_LABEL[entry.kind], entry.year, entry.creators.slice(0, 2).join(', ')].filter((part) => part !== null && part !== '').join(' · ')}</span>
                <span>{[STATUS_LABEL[entry.status], entry.progress, dateText(entry)].filter((part) => part !== null && part !== '').join(' · ')}</span>
              </div>
              <div className="end">{ratingText(entry.rating)}</div>
            </a>
          ))}
          {page.pageInfo.hasNextPage && (
            <button className="btn more" disabled={busy} onClick={() => void loadMore()}>
              Load more
            </button>
          )}
        </div>
      )}

      {opened !== null && <EntrySheet id={opened} token={token} onClose={close} onDone={done} onSessionExpired={onSessionExpired} />}
      {adding && (
        <Sheet title="New entry" onClose={close}>
          <EntryFields
            initial={formOf(null)}
            busy={busy}
            submit="Add"
            onSubmit={async (form) => {
              const result = await run(() => createEntry(token, inputOf(form)));
              if (succeeded(result)) done(`Added ${result?.entry?.title ?? 'the entry'}.`);
            }}
          />
          <ErrorNote message={error} />
        </Sheet>
      )}
      {importing && (
        <ImportSheet
          busy={busy}
          error={error}
          onClose={() => setImporting(false)}
          onImport={async (source, path) => {
            const result = await run(() => importExport(token, source, path));
            if (succeeded(result) && result?.import != null) {
              const i = result.import;
              setImporting(false);
              setNotice(`Imported: ${i.read} read, ${i.added} added, ${i.alreadyThere} already there, ${i.skipped} skipped.${i.problems.length > 0 ? ` Problems: ${i.problems.join('; ')}` : ''}`);
              void reload();
            }
          }}
        />
      )}
    </>
  );
}

/** A colored stand-in for a cover: the entry's kind, until media keeps images. */
export function Cover({ entry }: { entry: Pick<MediaEntry, 'kind'> }) {
  return (
    <span className={`cover kind-${entry.kind}`} aria-hidden="true">
      {KIND_LABEL[entry.kind]}
    </span>
  );
}

function EntrySheet({ id, token, onClose, onDone, onSessionExpired }: { id: string; token: string; onClose: () => void; onDone: (message: string) => void; onSessionExpired: () => void }) {
  const { busy, error, run, succeeded } = useApi(onSessionExpired);
  const [entry, setEntry] = useState<MediaEntry | null | undefined>(undefined);
  const [editing, setEditing] = useState(false);
  const [confirming, setConfirming] = useState(false);

  useEffect(() => {
    void run(async () => setEntry(await getEntry(token, id)));
  }, [run, token, id]);

  if (entry === undefined) return <Sheet title="Entry" onClose={onClose}>{error === null ? <p className="muted">Loading…</p> : <ErrorNote message={error} />}</Sheet>;
  if (entry === null)
    return (
      <Sheet title="Entry" onClose={onClose}>
        <p className="muted">This entry is not in the hub.</p>
      </Sheet>
    );

  const change = async (changes: Record<string, unknown>, message: string) => {
    const result = await run(() => updateEntry(token, { id: entry.id, ...changes }));
    if (succeeded(result)) onDone(message);
  };

  if (editing)
    return (
      <Sheet title={`Change ${entry.title}`} onClose={() => setEditing(false)}>
        <EntryFields
          initial={formOf(entry)}
          busy={busy}
          submit="Save"
          onSubmit={(form) => change(changesOf(formOf(entry), form), `Saved ${entry.title}.`)}
        />
        <ErrorNote message={error} />
      </Sheet>
    );

  return (
    <Sheet title={entry.title} onClose={onClose}>
      <Facts
        facts={[
          ['Kind', KIND_LABEL[entry.kind]],
          ['Status', STATUS_LABEL[entry.status]],
          ['Rating', ratingText(entry.rating)],
          ['Progress', entry.progress],
          ['Started', entry.startedOn],
          ['Finished', entry.finishedOn === null ? null : `${entry.finishedOn}${entry.times > 1 ? ` (${entry.times} times)` : ''}`],
          ['Rated', entry.ratedOn],
          ['Year', entry.year],
          ['Format', entry.format],
          ['By', entry.creators.join(', ')],
          ['Hungarian title', entry.titles.hungarian],
          ['English title', entry.titles.english],
          ['Original title', entry.titles.original],
          ['Note', entry.note],
          ['In the bin since', entry.deletedAt === null ? null : new Date(entry.deletedAt).toLocaleDateString('en-GB')],
        ]}
      />
      {entry.links.length > 0 && (
        <div className="opts">
          {entry.links.map((link) => (
            <a key={link.url} className="btn small" href={link.url} target="_blank" rel="noreferrer">
              {link.site} ↗
            </a>
          ))}
        </div>
      )}
      <div className="opts">
        {entry.deletedAt !== null ? (
          <button
            className="btn primary"
            disabled={busy}
            onClick={() =>
              void run(() => restoreEntry(token, entry.id)).then((result) => {
                if (succeeded(result)) onDone(`Restored ${entry.title}.`);
              })
            }
          >
            Restore
          </button>
        ) : (
          <>
            <button className="btn" onClick={() => setEditing(true)}>
              Change
            </button>
            {entry.status !== 'FINISHED' && (
              <button className="btn" disabled={busy} onClick={() => void change({ status: 'FINISHED', finishedOn: thisMonth() }, `${entry.title}: finished.`)}>
                Finished this month
              </button>
            )}
            {entry.status === 'WANT_TO' && (
              <button className="btn" disabled={busy} onClick={() => void change({ status: 'IN_PROGRESS' }, `${entry.title}: in progress.`)}>
                Start
              </button>
            )}
            <button className="btn danger" onClick={() => setConfirming(true)}>
              Delete
            </button>
          </>
        )}
      </div>
      {confirming && (
        <div className="confirm">
          Move {entry.title} to the bin?
          <button
            className="btn danger"
            disabled={busy}
            onClick={() =>
              void run(() => deleteEntry(token, entry.id)).then((result) => {
                if (succeeded(result)) onDone(`${entry.title} is in the bin.`);
              })
            }
          >
            Move to the bin
          </button>
          <button className="btn quiet" onClick={() => setConfirming(false)}>
            Keep
          </button>
        </div>
      )}
      <ErrorNote message={error} />
    </Sheet>
  );
}

/** The add and change form. */
function EntryFields({ initial, busy, submit, onSubmit }: { initial: EntryForm; busy: boolean; submit: string; onSubmit: (form: EntryForm) => Promise<void> }) {
  const [form, setForm] = useState(initial);
  const field = (name: keyof EntryForm) => ({
    value: form[name],
    onChange: (e: { target: { value: string } }) => setForm({ ...form, [name]: e.target.value }),
  });
  const send = (e: FormEvent) => {
    e.preventDefault();
    void onSubmit(form);
  };
  return (
    <form className="form" onSubmit={send}>
      <div className="two">
        <label>
          Kind
          <select {...field('kind')}>
            {KINDS.map((k) => (
              <option key={k.kind} value={k.kind}>
                {KIND_LABEL[k.kind]}
              </option>
            ))}
          </select>
        </label>
        <label>
          Status
          <select {...field('status')}>
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {STATUS_LABEL[s]}
              </option>
            ))}
          </select>
        </label>
      </div>
      <label>
        Original title
        <input {...field('originalTitle')} />
      </label>
      <div className="two">
        <label>
          English title
          <input {...field('englishTitle')} />
        </label>
        <label>
          Hungarian title
          <input {...field('hungarianTitle')} />
        </label>
      </div>
      <div className="two">
        <label>
          Rating (out of 10)
          <input inputMode="numeric" {...field('rating')} />
        </label>
        <label>
          Year
          <input inputMode="numeric" {...field('year')} />
        </label>
      </div>
      <div className="two">
        <label>
          Started (YYYY-MM-DD, or less)
          <input {...field('startedOn')} />
        </label>
        <label>
          Finished
          <input {...field('finishedOn')} />
        </label>
      </div>
      <div className="two">
        <label>
          Progress
          <input placeholder="episode 5, page 120" {...field('progress')} />
        </label>
        <label>
          Times finished
          <input inputMode="numeric" {...field('times')} />
        </label>
      </div>
      <label>
        Format
        <input {...field('format')} />
      </label>
      <label>
        Creators (one per line)
        <textarea rows={2} {...field('creators')} />
      </label>
      <label>
        Links (one per line: site url)
        <textarea rows={2} {...field('links')} />
      </label>
      <label>
        Note
        <textarea rows={3} {...field('note')} />
      </label>
      <button className="btn primary" disabled={busy}>
        {submit}
      </button>
    </form>
  );
}

function ImportSheet({ busy, error, onClose, onImport }: { busy: boolean; error: string | null; onClose: () => void; onImport: (source: ImportSource, path: string) => Promise<void> }) {
  const [source, setSource] = useState<ImportSource>('myanimelist');
  const [path, setPath] = useState('media/imports/');
  return (
    <Sheet title="Import a list" onClose={onClose}>
      <p className="muted">Upload the export to the hub's files first (Files), then give its path here. Entries already in the hub are left as they are.</p>
      <form
        className="form"
        onSubmit={(e) => {
          e.preventDefault();
          void onImport(source, path.trim());
        }}
      >
        <label>
          From
          <select value={source} onChange={(e) => setSource(e.target.value as ImportSource)}>
            {(Object.keys(IMPORT_LABEL) as ImportSource[]).map((s) => (
              <option key={s} value={s}>
                {IMPORT_LABEL[s]}
              </option>
            ))}
          </select>
        </label>
        <label>
          Path in the hub's files
          <input value={path} onChange={(e) => setPath(e.target.value)} />
        </label>
        <button className="btn primary" disabled={busy}>
          Import
        </button>
      </form>
      <ErrorNote message={error} />
    </Sheet>
  );
}
