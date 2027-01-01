import { count, when } from '@tkotosz/adventure-kit/words';
import { useCallback, useEffect, useState, type FormEvent, type MouseEvent } from 'react';
import type { PageProps } from '../shell/Shell.tsx';
import { ErrorNote, PageHead } from '../ui/parts.tsx';
import { useApi } from '../useApi.ts';
import { adminRoute, byMeaningOnly, kindOf, reindexSearch, search as find, searchStatus, type HitPage, type SearchHit, type SearchStatus, type TextPart } from './api.ts';

/** The words that matched, marked. */
function Marked({ parts }: { parts: TextPart[] }) {
  return (
    <>
      {parts.map((p, i) => (p.match ? <mark key={i}>{p.text}</mark> : <span key={i}>{p.text}</span>))}
    </>
  );
}

/** One thing found, opening its page; with a link of its own to the memory about it, when there is one. */
function Hit({ hit, navigate }: { hit: SearchHit; navigate: PageProps['navigate'] }) {
  const link = (to: string) => ({
    href: to,
    onClick: (e: MouseEvent) => {
      e.preventDefault();
      navigate(to);
    },
  });
  return (
    <div className="r link hit">
      <a className="t" {...link(adminRoute(hit.link))}>
        <b>
          <Marked parts={hit.titleParts} />
        </b>
        <span>
          {kindOf(hit)}
          {byMeaningOnly(hit) && ' · by meaning'}
          {hit.snippet.length > 0 && ' · '}
          <Marked parts={hit.snippet} />
        </span>
      </a>
      {hit.memoryLink !== null && (
        <a className="pill" aria-label={`Memory of ${hit.title}`} {...link(adminRoute(hit.memoryLink))}>
          Memory
        </a>
      )}
      {hit.date !== null && <div className="end">{when(hit.date)}</div>}
    </div>
  );
}

/** Search: one box across every service (`?q=`), by words and by meaning; a hit opens its page in this app. */
export function SearchPage({ token, search, navigate, onSessionExpired }: PageProps) {
  const { busy, error, run, succeeded } = useApi(onSessionExpired);
  const words = search.get('q') ?? '';
  const [typed, setTyped] = useState(words);
  const [order, setOrder] = useState<'RELEVANCE' | 'DATE'>('RELEVANCE');
  const [hits, setHits] = useState<HitPage | null>(null);
  const [status, setStatus] = useState<SearchStatus | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const reload = useCallback(
    () =>
      run(async () => {
        if (words.trim() === '') {
          setHits(null);
          setStatus(await searchStatus(token));
        } else {
          setHits(await find(token, words, null, order, null));
        }
      }),
    [run, token, words, order],
  );
  useEffect(() => void reload(), [reload]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    navigate(`/search?q=${encodeURIComponent(typed.trim())}`);
  };
  const loadMore = () =>
    run(async () => {
      if (hits === null) return;
      const next = await find(token, words, null, order, hits.pageInfo.endCursor);
      setHits({ ...next, nodes: [...hits.nodes, ...next.nodes] });
    });

  return (
    <>
      <PageHead title="Search" />
      <form className="searchbar" role="search" onSubmit={submit}>
        <input type="search" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="Words, a name, a question…" aria-label="Search everything" autoFocus={words === ''} />
        <button className="btn primary">Search</button>
      </form>
      <ErrorNote message={error} />
      {notice !== null && <p className="ok" role="status">{notice}</p>}

      {hits !== null && (
        <>
          <div className="toolbar">
            <span className="muted">{count(hits.totalCount)} found</span>
            <span className="spacer" />
            <button className={`btn small${order === 'RELEVANCE' ? ' primary' : ''}`} onClick={() => setOrder('RELEVANCE')}>
              Best first
            </button>
            <button className={`btn small${order === 'DATE' ? ' primary' : ''}`} onClick={() => setOrder('DATE')}>
              Newest first
            </button>
          </div>
          {hits.meaningSkipped && order === 'RELEVANCE' && (
            <p className="muted" role="status">Only the words were looked for just now, not the meaning.</p>
          )}
          <div className="card list">
            {hits.nodes.length === 0 && <p className="muted empty">Nothing found.</p>}
            {hits.nodes.map((h) => (
              <Hit key={`${h.service}:${h.type}:${h.documentId}`} hit={h} navigate={navigate} />
            ))}
            {hits.pageInfo.hasNextPage && (
              <button className="btn more" disabled={busy} onClick={() => void loadMore()}>
                Load more
              </button>
            )}
          </div>
        </>
      )}

      {hits === null && status !== null && (
        <div className="card">
          <p className="muted">
            {count(status.documentCount)} things in the index
            {status.lastReindex !== null && `, last rebuilt ${when(status.lastReindex.requestedAt)}`}.
          </p>
          <div className="rows">
            {status.services.map((s) => (
              <div className="r" key={s.service}>
                <div className="t">
                  <b>{s.service}</b>
                </div>
                <div className="end">{count(s.documentCount)}</div>
              </div>
            ))}
          </div>
          <button
            className="btn"
            disabled={busy}
            onClick={() => void run(() => reindexSearch(token)).then((r) => succeeded(r) && setNotice('Every service sends its documents again: the index is rebuilt over the next minutes.'))}
          >
            Rebuild the index
          </button>
        </div>
      )}
    </>
  );
}
