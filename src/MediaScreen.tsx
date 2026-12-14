import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { useApi } from './useApi.ts';
import {
  changesOf,
  createEntry,
  dateText,
  deleteEntry,
  formOf,
  getEntry,
  IMPORT_LABEL,
  importExport,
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
  type MediaImport,
  type MediaKind,
  type MediaOrder,
  type MediaPage,
  type MediaStatus,
} from './media.ts';

type Props = { token: string; onSessionExpired: () => void };

const STATUSES = Object.keys(STATUS_LABEL) as MediaStatus[];
const ORDERS = Object.keys(ORDER_LABEL) as MediaOrder[];
const SOURCES = Object.keys(IMPORT_LABEL) as ImportSource[];
const when = (iso: string) => new Date(iso).toLocaleString();
const day = (iso: string) => new Date(iso).toLocaleDateString();
/** the day a deleted entry goes for good: 30 days in the bin */
const goneOn = (deletedAt: string) => day(new Date(new Date(deletedAt).getTime() + 30 * 86_400_000).toISOString());

/**
 * What the owner watched, read and played, from the media service: the list by kind with filters
 * and an order, one entry opened to change its status and rating or edit it, adding by hand, the
 * bin, and imports. `/media?entry=<id>` opens one directly (search results, Claude's links).
 */
export function MediaScreen({ token, onSessionExpired }: Props) {
  const { busy, error, setError, run, succeeded } = useApi(onSessionExpired);
  const [filter, setFilter] = useState<MediaFilter>(NO_FILTER);
  const [words, setWords] = useState('');
  const [page, setPage] = useState<MediaPage | null>(null);
  const [opened, setOpened] = useState<MediaEntry | null>(null);
  /** the form open for adding (entry null) or editing the opened entry */
  const [form, setForm] = useState<{ entry: MediaEntry | null; fields: EntryForm } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [undoId, setUndoId] = useState<string | null>(null);
  const [importSource, setImportSource] = useState<ImportSource>('imdb');
  const [importPath, setImportPath] = useState('media/imports/');
  const [imported, setImported] = useState<MediaImport | null>(null);

  // Only the latest list request shows: an older answer arriving later (the filter changed meanwhile) is dropped.
  const latestList = useRef(0);
  const reloadList = useCallback(
    () =>
      run(async () => {
        const request = ++latestList.current;
        const answer = await listEntries(token, filter, null);
        if (request === latestList.current) setPage(answer);
      }),
    [run, token, filter],
  );
  useEffect(() => void reloadList(), [reloadList]);

  // A link to one entry.
  useEffect(() => {
    const id = new URLSearchParams(location.search).get('entry');
    if (id === null) return;
    void run(async () => {
      const entry = await getEntry(token, id);
      if (entry === null) setError('No entry with this id.');
      else setOpened(entry);
    });
  }, [run, setError, token]);

  const loadMore = () =>
    run(async () => {
      if (page === null) return;
      const request = latestList.current;
      const next = await listEntries(token, filter, page.pageInfo.endCursor);
      if (request === latestList.current) setPage({ ...next, nodes: [...page.nodes, ...next.nodes] });
    });

  const say = (message: string, undo: string | null = null) => {
    setNotice(message);
    setUndoId(undo);
  };

  const open = (entry: MediaEntry) => {
    setOpened(entry);
    setForm(null);
    history.replaceState(null, '', `/media?entry=${encodeURIComponent(entry.id)}`);
    scrollTo(0, 0);
  };
  const close = () => {
    setOpened(null);
    setForm(null);
    history.replaceState(null, '', '/media');
  };

  /** Shows the changed entry, opened and in the list. */
  const changed = (entry: MediaEntry) => {
    setOpened(entry);
    setPage((current) => (current === null ? current : { ...current, nodes: current.nodes.map((n) => (n.id === entry.id ? entry : n)) }));
  };

  const update = async (entry: MediaEntry, changes: Record<string, unknown>, message: string) => {
    const result = await run(() => updateEntry(token, { id: entry.id, ...changes }));
    if (succeeded(result) && result?.entry) {
      changed(result.entry);
      say(message);
      return true;
    }
    return false;
  };

  /** Marking it finished also fills the month finished and counts it once, where they are empty. */
  const onStatus = (entry: MediaEntry, status: MediaStatus) =>
    void update(
      entry,
      status === 'FINISHED'
        ? {
            status,
            ...(entry.finishedOn === null ? { finishedOn: thisMonth() } : {}),
            ...(entry.times === 0 ? { times: 1 } : {}),
          }
        : { status },
      `${entry.title}: ${STATUS_LABEL[status].toLowerCase()}.`,
    );

  const onRating = (entry: MediaEntry, value: string) =>
    void update(
      entry,
      { rating: value === '' ? null : { score: Number(value), scale: 10 } },
      value === '' ? `${entry.title}: rating cleared.` : `${entry.title}: rated ${value}/10.`,
    );

  const onSave = async (event: FormEvent) => {
    event.preventDefault();
    if (form === null) return;
    if (form.entry === null) {
      const result = await run(() => createEntry(token, inputOf(form.fields)));
      if (succeeded(result) && result?.entry) {
        say(`Added ${result.entry.title}.`);
        setForm(null);
        open(result.entry);
        await reloadList();
      }
      return;
    }
    const changes = changesOf(formOf(form.entry), form.fields);
    if (Object.keys(changes).length === 0) {
      setForm(null);
      return;
    }
    if (await update(form.entry, changes, 'Saved.')) setForm(null);
  };

  const onDelete = async (entry: MediaEntry) => {
    const result = await run(() => deleteEntry(token, entry.id));
    if (succeeded(result)) {
      close();
      say(`${entry.title} is in the bin.`, entry.id);
      await reloadList();
    }
  };

  const onRestore = async (id: string) => {
    const result = await run(() => restoreEntry(token, id));
    if (succeeded(result) && result?.entry) {
      say(`${result.entry.title} is back.`);
      if (opened?.id === id) setOpened(result.entry);
      await reloadList();
    }
  };

  const onImport = async (event: FormEvent) => {
    event.preventDefault();
    setImported(null);
    const result = await run(() => importExport(token, importSource, importPath.trim()));
    if (succeeded(result) && result?.import) {
      setImported(result.import);
      await reloadList();
    }
  };

  const onSearch = (event: FormEvent) => {
    event.preventDefault();
    setFilter({ ...filter, text: words });
  };

  const field = (name: keyof EntryForm, label: string, props: { placeholder?: string; type?: string } = {}) =>
    form !== null && (
      <label className="field">
        <span className="muted small">{label}</span>
        <input
          value={form.fields[name]}
          onChange={(e) => setForm({ ...form, fields: { ...form.fields, [name]: e.target.value } })}
          aria-label={label}
          {...props}
        />
      </label>
    );

  return (
    <main className="content">
      <h1>Media</h1>
      {notice !== null && (
        <p className="ok" role="status">
          {notice}{' '}
          {undoId !== null && (
            <button className="link" disabled={busy} onClick={() => void onRestore(undoId)}>
              Undo
            </button>
          )}
        </p>
      )}
      {error !== null && <p className="error" role="alert">{error}</p>}

      <nav className="actions" aria-label="Kinds">
        <button aria-pressed={filter.kind === null} className={filter.kind === null ? 'primary' : ''} onClick={() => setFilter({ ...filter, kind: null })}>
          All
        </button>
        {KINDS.map(({ kind, label }) => (
          <button key={kind} aria-pressed={filter.kind === kind} className={filter.kind === kind ? 'primary' : ''} onClick={() => setFilter({ ...filter, kind })}>
            {label}
          </button>
        ))}
      </nav>

      <form className="create" onSubmit={onSearch} aria-label="Filter">
        <input type="search" value={words} onChange={(e) => setWords(e.target.value)} placeholder="Title or creator" aria-label="Title or creator" />
        <select value={filter.status ?? ''} onChange={(e) => setFilter({ ...filter, status: (e.target.value || null) as MediaStatus | null })} aria-label="Status">
          <option value="">Any status</option>
          {STATUSES.map((status) => (
            <option key={status} value={status}>{STATUS_LABEL[status]}</option>
          ))}
        </select>
        <select
          value={filter.minOutOfTen ?? ''}
          onChange={(e) => setFilter({ ...filter, minOutOfTen: e.target.value === '' ? null : Number(e.target.value) })}
          aria-label="Least rating"
        >
          <option value="">Any rating</option>
          {[10, 9, 8, 7, 6, 5].map((n) => (
            <option key={n} value={n}>{n === 10 ? '10' : `${n}+`}</option>
          ))}
        </select>
        <select value={filter.order} onChange={(e) => setFilter({ ...filter, order: e.target.value as MediaOrder })} aria-label="Order">
          {ORDERS.map((order) => (
            <option key={order} value={order}>{ORDER_LABEL[order]}</option>
          ))}
        </select>
        <label className="muted">
          <input type="checkbox" checked={filter.deleted} onChange={(e) => setFilter({ ...filter, deleted: e.target.checked })} /> Bin
        </label>
        <button disabled={busy}>Find</button>
        <button type="button" className="primary" disabled={busy} onClick={() => setForm({ entry: null, fields: formOf(null) })}>
          Add
        </button>
      </form>

      <details className="card">
        <summary>
          <strong>Import an export</strong>
        </summary>
        <span className="muted">
          Adds what the hub lacks; entries already here stay as they are. <a href="/browse?upload=1&folder=media">Upload the file</a> to the media
          folder first.
        </span>
        <form className="edit" onSubmit={(e) => void onImport(e)}>
          <select value={importSource} onChange={(e) => setImportSource(e.target.value as ImportSource)} aria-label="Export from">
            {SOURCES.map((source) => (
              <option key={source} value={source}>{IMPORT_LABEL[source]}</option>
            ))}
          </select>
          <input value={importPath} onChange={(e) => setImportPath(e.target.value)} aria-label="Export path in files" />
          <button disabled={busy || importPath.trim().endsWith('/')}>Import</button>
        </form>
        {imported !== null && (
          <p className="muted" role="status">
            Read {imported.read}: {imported.added} added, {imported.alreadyThere} already here, {imported.skipped} skipped.
            {imported.problems.length > 0 && <> First problems: {imported.problems.join('; ')}</>}
          </p>
        )}
      </details>

      {form !== null && (
        <section className="card" aria-label={form.entry === null ? 'Add an entry' : 'Edit the entry'}>
          <strong>{form.entry === null ? 'Add an entry' : `Edit ${form.entry.title}`}</strong>
          <form className="entry-form" onSubmit={(e) => void onSave(e)}>
            <label className="field">
              <span className="muted small">Kind</span>
              <select value={form.fields.kind} onChange={(e) => setForm({ ...form, fields: { ...form.fields, kind: e.target.value as MediaKind } })} aria-label="Kind">
                {KINDS.map(({ kind }) => (
                  <option key={kind} value={kind}>{KIND_LABEL[kind]}</option>
                ))}
              </select>
            </label>
            <label className="field">
              <span className="muted small">Status</span>
              <select
                value={form.fields.status}
                onChange={(e) => setForm({ ...form, fields: { ...form.fields, status: e.target.value as MediaStatus } })}
                aria-label="Status of the entry"
              >
                {STATUSES.map((status) => (
                  <option key={status} value={status}>{STATUS_LABEL[status]}</option>
                ))}
              </select>
            </label>
            {field('hungarianTitle', 'Hungarian title')}
            {field('englishTitle', 'English title')}
            {field('originalTitle', 'Original title')}
            {field('year', 'Year', { type: 'number' })}
            {field('rating', 'Rating out of 10', { type: 'number' })}
            {field('format', 'Format', { placeholder: 'TV Mini Series, OVA, Paperback' })}
            {field('progress', 'Progress', { placeholder: '12/24 episodes' })}
            {field('startedOn', 'Started', { placeholder: 'YYYY, YYYY-MM or YYYY-MM-DD' })}
            {field('finishedOn', 'Finished', { placeholder: 'YYYY, YYYY-MM or YYYY-MM-DD' })}
            {field('times', 'Times finished', { type: 'number' })}
            {field('note', 'Note')}
            <label className="field wide">
              <span className="muted small">Creators, one per line</span>
              <textarea value={form.fields.creators} onChange={(e) => setForm({ ...form, fields: { ...form.fields, creators: e.target.value } })} aria-label="Creators" rows={2} />
            </label>
            <label className="field wide">
              <span className="muted small">Links, one per line: site and address (imdb https://…)</span>
              <textarea value={form.fields.links} onChange={(e) => setForm({ ...form, fields: { ...form.fields, links: e.target.value } })} aria-label="Links" rows={2} />
            </label>
            <div className="actions wide">
              <button className="primary" disabled={busy}>{form.entry === null ? 'Add' : 'Save'}</button>
              <button type="button" onClick={() => setForm(null)}>Cancel</button>
            </div>
          </form>
        </section>
      )}

      {opened !== null && form === null && (
        <section className="card" aria-label="Opened entry">
          <div className="message">
            <strong>{opened.title}</strong>
            <span className="muted">
              {KIND_LABEL[opened.kind]}
              {opened.year !== null && <> · {opened.year}</>}
              {opened.format !== null && <> · {opened.format}</>}
              {opened.creators.length > 0 && <> · {opened.creators.join(', ')}</>}
            </span>
          </div>
          {[opened.titles.hungarian, opened.titles.english, opened.titles.original].filter((t) => t !== null && t !== opened.title).length > 0 && (
            <span className="muted">
              Also:{' '}
              {[opened.titles.hungarian, opened.titles.english, opened.titles.original]
                .filter((t) => t !== null && t !== opened.title)
                .join(' / ')}
            </span>
          )}
          {opened.note !== null && <p>{opened.note}</p>}
          <dl className="facts">
            {opened.progress !== null && (
              <>
                <dt>Progress</dt>
                <dd>{opened.progress}</dd>
              </>
            )}
            {opened.rating !== null && (
              <>
                <dt>Rating</dt>
                <dd>{ratingText(opened.rating)}</dd>
              </>
            )}
            {opened.startedOn !== null && (
              <>
                <dt>Started</dt>
                <dd>{opened.startedOn}</dd>
              </>
            )}
            {opened.finishedOn !== null && (
              <>
                <dt>Finished</dt>
                <dd>{opened.finishedOn}</dd>
              </>
            )}
            {opened.ratedOn !== null && (
              <>
                <dt>Rated</dt>
                <dd>{opened.ratedOn}</dd>
              </>
            )}
            <dt>Times finished</dt>
            <dd>{opened.times}</dd>
            {opened.sourceIds.length > 0 && (
              <>
                <dt>Imported from</dt>
                <dd>{opened.sourceIds.join(', ')}</dd>
              </>
            )}
            <dt>In the hub since</dt>
            <dd>
              {when(opened.createdAt)}
              {opened.updatedAt !== opened.createdAt && <>, changed {when(opened.updatedAt)}</>}
            </dd>
            {opened.deletedAt !== null && (
              <>
                <dt>In the bin</dt>
                <dd>since {day(opened.deletedAt)}, gone for good on {goneOn(opened.deletedAt)}</dd>
              </>
            )}
          </dl>
          {opened.deletedAt === null && (
            <div className="actions" aria-label="Status">
              {STATUSES.map((status) => (
                <button
                  key={status}
                  aria-pressed={opened.status === status}
                  className={opened.status === status ? 'primary' : ''}
                  disabled={busy || opened.status === status}
                  onClick={() => onStatus(opened, status)}
                >
                  {STATUS_LABEL[status]}
                </button>
              ))}
              <select
                value={opened.rating === null ? '' : String(Math.round(opened.rating.outOfTen))}
                onChange={(e) => onRating(opened, e.target.value)}
                aria-label="Rating"
                disabled={busy}
              >
                <option value="">No rating</option>
                {[10, 9, 8, 7, 6, 5, 4, 3, 2, 1].map((n) => (
                  <option key={n} value={n}>{n}/10</option>
                ))}
              </select>
            </div>
          )}
          <div className="actions">
            {opened.links.map((link) => (
              <a key={link.url} href={link.url} target="_blank" rel="noopener noreferrer">
                {link.site}
              </a>
            ))}
            {opened.deletedAt === null ? (
              <>
                <button disabled={busy} onClick={() => setForm({ entry: opened, fields: formOf(opened) })}>Edit</button>
                <button className="danger" disabled={busy} onClick={() => void onDelete(opened)}>Delete</button>
              </>
            ) : (
              <button disabled={busy} onClick={() => void onRestore(opened.id)}>Restore</button>
            )}
            <button onClick={close}>Close</button>
          </div>
        </section>
      )}

      {page === null ? (
        <p className="muted">Loading…</p>
      ) : page.nodes.length === 0 ? (
        <p className="muted">{filter.deleted ? 'The bin is empty.' : filter === NO_FILTER ? 'Nothing here yet: import an export or add an entry.' : 'Nothing matches.'}</p>
      ) : (
        <ul className="list">
          {page.nodes.map((entry) => (
            <li key={entry.id}>
              <div className="message">
                <a
                  href={`/media?entry=${encodeURIComponent(entry.id)}`}
                  onClick={(event) => {
                    event.preventDefault();
                    open(entry);
                  }}
                >
                  {entry.title}
                </a>
                <span className="badge draft">{KIND_LABEL[entry.kind]}</span>
                <span className="muted">
                  {[entry.year, STATUS_LABEL[entry.status], ratingText(entry.rating), dateText(entry), entry.progress]
                    .filter((part) => part !== null && part !== '')
                    .join(' · ')}
                </span>
              </div>
              {entry.deletedAt !== null && (
                <div className="actions">
                  <span className="muted small">gone for good on {goneOn(entry.deletedAt)}</span>
                  <button disabled={busy} onClick={() => void onRestore(entry.id)}>Restore</button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      {page !== null && (
        <footer className="muted">
          {page.nodes.length} of {page.totalCount}
          {page.pageInfo.hasNextPage && (
            <button disabled={busy} onClick={() => void loadMore()}>Load more</button>
          )}
        </footer>
      )}
    </main>
  );
}
