import { count, monthName, when } from '@tkotosz/adventure-kit/words';
import { useCallback, useEffect, useState } from 'react';
import type { PageProps } from '../shell/Shell.tsx';
import { Chips, ErrorNote, PageHead, Rows, Sheet } from '../ui/parts.tsx';
import { useApi } from '../useApi.ts';
import { getOverview, importPhotos, listPhotos, monthRange, type Photo, type PhotoFilter, type PhotoImport, type PhotoMonth, type PhotoPage } from './api.ts';
import { PhotoGrid } from './PhotoGrid.tsx';

const FIRST = 60;
type Looking = { by: 'text' | 'person'; words: string };

/**
 * Photos: the owner's Google Photos by month (`?month=2026-07`, the latest one without it), or, with
 * words to look for, across all months. A tap opens a photo in Google Photos. Also the imports of
 * Google Takeouts, which the photos come from.
 */
export function PhotosPage({ token, search, navigate, onSessionExpired }: PageProps) {
  const { busy, error, run, succeeded } = useApi(onSessionExpired);
  const [months, setMonths] = useState<PhotoMonth[] | null>(null);
  const [imports, setImports] = useState<PhotoImport[]>([]);
  const [page, setPage] = useState<PhotoPage | null>(null);
  const [kind, setKind] = useState<Photo['kind'] | null>(null);
  const [looking, setLooking] = useState<Looking>({ by: 'text', words: '' });
  const [draft, setDraft] = useState<Looking>(looking);
  const [showingImports, setShowingImports] = useState(false);

  const reload = useCallback(
    () =>
      run(async () => {
        const overview = await getOverview(token);
        setMonths(overview.photoMonths);
        setImports(overview.photoImports);
      }),
    [run, token],
  );
  useEffect(() => void reload(), [reload]);

  const month = search.get('month') ?? months?.[0]?.month ?? null;
  const filter = useCallback((): PhotoFilter => {
    const everywhere = looking.words !== '';
    return { ...(everywhere ? { [looking.by]: looking.words } : month === null ? {} : monthRange(month)), ...(kind === null ? {} : { kind }) };
  }, [looking, month, kind]);
  useEffect(() => {
    if (month === null) return;
    setPage(null);
    void run(async () => setPage(await listPhotos(token, filter(), FIRST, null)));
  }, [run, token, filter, month]);

  const loadMore = () =>
    run(async () => {
      if (page === null) return;
      const next = await listPhotos(token, filter(), FIRST, page.pageInfo.endCursor);
      setPage({ ...next, nodes: [...page.nodes, ...next.nodes] });
    });

  const running = imports.find((i) => i.finishedAt === null);
  const years = [...new Set((months ?? []).map((m) => m.month.slice(0, 4)))];
  const year = month?.slice(0, 4) ?? null;
  const total = months?.reduce((sum, m) => sum + m.count, 0);

  return (
    <>
      <PageHead title="Photos" sub={total === undefined ? 'Loading…' : `${count(total)} in Google Photos`}>
        <button className="btn" onClick={() => setShowingImports(true)}>
          Imports
        </button>
      </PageHead>
      <ErrorNote message={error} onRetry={() => void reload()} />
      {running !== undefined && (
        <p className="card status-line" role="status">
          Importing: {count(running.partsRead)} of {count(running.parts)} parts read, {count(running.photos)} photos so far
        </p>
      )}
      {months?.length === 0 && <p className="page-note">No photos yet. They come from a Google Takeout: see Imports.</p>}

      {month !== null && (
        <>
          <form
            className="searchbar"
            onSubmit={(e) => {
              e.preventDefault();
              setLooking({ ...draft, words: draft.words.trim() });
            }}
          >
            <input
              type="search"
              placeholder={draft.by === 'text' ? 'Description or file name' : 'Name of a person'}
              aria-label="Find photos"
              value={draft.words}
              onChange={(e) => {
                setDraft({ ...draft, words: e.target.value });
                if (e.target.value === '') setLooking({ ...draft, words: '' });
              }}
            />
            <select aria-label="Look in" value={draft.by} onChange={(e) => setDraft({ ...draft, by: e.target.value as Looking['by'] })} style={{ width: 'auto' }}>
              <option value="text">Text</option>
              <option value="person">Person</option>
            </select>
          </form>
          <Chips
            label="Kind"
            value={kind}
            choices={[
              { value: null as Photo['kind'] | null, label: 'All' },
              { value: 'PHOTO', label: 'Photos' },
              { value: 'VIDEO', label: 'Videos' },
            ]}
            onChange={setKind}
          />
          {looking.words === '' && months !== null && (
            <>
              <Chips label="Year" value={year} choices={years.map((y) => ({ value: y as string | null, label: y }))} onChange={(y) => navigate(`/photos?month=${months.find((m) => m.month.startsWith(`${y}-`))!.month}`)} />
              <Chips
                label="Month"
                value={month}
                choices={months.filter((m) => m.month.startsWith(`${year}-`)).map((m) => ({ value: m.month, label: `${monthName(Number(m.month.slice(5)))} · ${count(m.count)}` }))}
                onChange={(m) => navigate(`/photos?month=${m}`)}
              />
            </>
          )}
          {page !== null && (
            <div className="card">
              {looking.words !== '' && <h3 style={{ marginTop: 0 }}>{count(page.totalCount)} found</h3>}
              {page.nodes.length === 0 ? <p className="muted empty">No photos.</p> : <PhotoGrid photos={page.nodes} token={token} />}
              {page.pageInfo.hasNextPage && (
                <button className="btn more" disabled={busy} onClick={() => void loadMore()}>
                  Load more
                </button>
              )}
            </div>
          )}
        </>
      )}

      {showingImports && (
        <ImportsSheet
          imports={imports}
          busy={busy}
          error={error}
          onClose={() => setShowingImports(false)}
          onImport={async (directory) => {
            if (succeeded(await run(() => importPhotos(token, directory)))) await reload();
          }}
        />
      )}
    </>
  );
}

/** How an import went, in a line. */
function outcome(i: PhotoImport): string {
  const parts = `${count(i.partsRead)} of ${count(i.parts)} parts`;
  const photos = `${count(i.newPhotos)} new, ${count(i.photos)} in all`;
  const problems = [
    i.failedParts.length > 0 ? `${i.failedParts.length} ${i.failedParts.length === 1 ? 'part' : 'parts'} failed` : '',
    i.leftOver !== null && i.leftOver.length > 0 ? `${count(i.leftOver.length)} files without a photo` : '',
    i.finishedAt !== null && i.withoutThumbnail > 0 ? `${count(i.withoutThumbnail)} without a thumbnail` : '',
  ];
  return [parts, photos, ...problems].filter((part) => part !== '').join(' · ');
}

function ImportsSheet({ imports, busy, error, onClose, onImport }: { imports: PhotoImport[]; busy: boolean; error: string | null; onClose: () => void; onImport: (directory: string) => Promise<void> }) {
  const [directory, setDirectory] = useState('photos/imports/');
  return (
    <Sheet title="Imports" onClose={onClose}>
      <Rows
        empty="Nothing imported yet."
        rows={imports.map((i) => ({
          key: i.id,
          title: i.directory.replace(/^photos\/imports\//, ''),
          sub: outcome(i),
          end: i.finishedAt === null ? 'running' : when(i.finishedAt),
        }))}
      />
      <h3>Import a Google Takeout</h3>
      <p className="muted">Put its files into a folder of photos/imports/ in the hub's files, then give the folder here. It runs on its own; a photo already known is never doubled.</p>
      <form
        className="form"
        onSubmit={(e) => {
          e.preventDefault();
          void onImport(directory.trim());
        }}
      >
        <label>
          Folder in the hub's files
          <input value={directory} onChange={(e) => setDirectory(e.target.value)} />
        </label>
        <button className="btn primary" disabled={busy}>
          Import
        </button>
      </form>
      <ErrorNote message={error} />
    </Sheet>
  );
}
