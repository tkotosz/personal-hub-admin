import { useCallback, useEffect, useState } from 'react';
import { useApi } from './useApi.ts';
import { adminRoute, kindOf, reindexSearch, search, searchStatus, type HitPage, type SearchStatus, type TextPart } from './search.ts';

type Props = { token: string; onSessionExpired: () => void };

/** The query in the address bar: `/search?q=…&service=…&order=date`. */
function readLocation() {
  const params = new URLSearchParams(location.search);
  return { q: params.get('q') ?? '', service: params.get('service'), order: params.get('order') === 'date' ? 'DATE' : 'RELEVANCE' } as const;
}

function writeLocation(q: string, service: string | null, order: 'RELEVANCE' | 'DATE') {
  const params = new URLSearchParams();
  if (q !== '') params.set('q', q);
  if (service !== null) params.set('service', service);
  if (order === 'DATE') params.set('order', 'date');
  const query = params.toString();
  history.replaceState(null, '', `/search${query === '' ? '' : `?${query}`}`);
}

/** Text in parts, the matching words in bold. */
function Parts({ parts }: { parts: TextPart[] }) {
  return (
    <>
      {parts.map((part, i) => (part.match ? <strong key={i}>{part.text}</strong> : <span key={i}>{part.text}</span>))}
    </>
  );
}

/**
 * One search across every service's things (the search service): the words, a service to keep
 * to, best or newest first. A hit shows its title and a snippet with the matching words in bold,
 * and opens where it lives (an activity, a video, a file). The index can be filled again from here.
 */
export function SearchScreen({ token, onSessionExpired }: Props) {
  const initial = readLocation();
  const { busy, error, run, succeeded } = useApi(onSessionExpired);
  const [words, setWords] = useState(initial.q);
  const [service, setService] = useState<string | null>(initial.service);
  const [order, setOrder] = useState<'RELEVANCE' | 'DATE'>(initial.order);
  const [page, setPage] = useState<HitPage | null>(null);
  const [status, setStatus] = useState<SearchStatus | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const find = useCallback(
    (q: string, only: string | null, by: 'RELEVANCE' | 'DATE') =>
      run(async () => {
        writeLocation(q, only, by);
        setPage(q.trim() === '' ? null : await search(token, q, only === null ? null : [only], by, null));
      }),
    [run, token],
  );

  useEffect(() => {
    void run(async () => setStatus(await searchStatus(token)));
    if (initial.q !== '') void find(initial.q, initial.service, initial.order);
    // only when the screen opens: later searches come from the form
  }, []);

  const loadMore = () =>
    run(async () => {
      if (page === null) return;
      const next = await search(token, words, service === null ? null : [service], order, page.pageInfo.endCursor);
      setPage({ ...next, nodes: [...page.nodes, ...next.nodes] });
    });

  const onReindex = async () => {
    if (succeeded(await run(() => reindexSearch(token)))) {
      setNotice('Every service was asked to send its things again; the index fills up in a few minutes.');
      setStatus(await searchStatus(token));
    }
  };

  const services = status?.services.map((s) => s.service) ?? [];

  return (
    <main className="content">
      <h1>Search</h1>
      <form
        className="search"
        role="search"
        onSubmit={(event) => {
          event.preventDefault();
          void find(words, service, order);
        }}
      >
        <input aria-label="Search words" type="search" placeholder="Words, a name, a place…" value={words} onChange={(e) => setWords(e.target.value)} autoFocus />
        <select aria-label="Only" value={service ?? ''} onChange={(e) => setService(e.target.value === '' ? null : e.target.value)}>
          <option value="">Everything</option>
          {services.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
        <select aria-label="Order" value={order} onChange={(e) => setOrder(e.target.value === 'DATE' ? 'DATE' : 'RELEVANCE')}>
          <option value="RELEVANCE">Best first</option>
          <option value="DATE">Newest first</option>
        </select>
        <button className="primary" type="submit" disabled={busy}>
          Search
        </button>
      </form>

      {notice !== null && <p className="ok" role="status">{notice}</p>}
      {error !== null && <p className="error" role="alert">{error}</p>}

      {page === null ? (
        <p className="muted">
          {status === null ? 'Loading…' : `${status.documentCount} things can be found, from ${services.length === 0 ? 'no service yet' : services.join(', ')}.`}
        </p>
      ) : page.nodes.length === 0 ? (
        <p className="muted">Nothing found.</p>
      ) : (
        <>
          <p className="muted">{page.totalCount === 1 ? '1 thing found' : `${page.totalCount} things found`}</p>
          <ul className="list hits">
            {page.nodes.map((hit) => (
              <li key={`${hit.service}/${hit.type}/${hit.documentId}`}>
                <div className="message">
                  <a href={adminRoute(hit.link)}>
                    <Parts parts={hit.titleParts} />
                  </a>
                  <span className="badge">{kindOf(hit)}</span>
                  {hit.date !== null && <span className="muted">{new Date(hit.date).toLocaleDateString()}</span>}
                  {hit.snippet.length > 0 && (
                    <span className="snippet muted">
                      <Parts parts={hit.snippet} />
                    </span>
                  )}
                </div>
              </li>
            ))}
          </ul>
          {page.pageInfo.hasNextPage && (
            <button disabled={busy} onClick={() => void loadMore()}>
              More
            </button>
          )}
        </>
      )}

      <p className="muted small">
        Missing something?{' '}
        <button className="link" disabled={busy} onClick={() => void onReindex()}>
          Fill the index again
        </button>
        {status?.lastReindex != null && <> (last asked {new Date(status.lastReindex.requestedAt).toLocaleString()})</>}
      </p>
    </main>
  );
}
