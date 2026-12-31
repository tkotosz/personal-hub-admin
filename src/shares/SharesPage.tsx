import { when } from '@tkotosz/adventure-kit/words';
import { useCallback, useEffect, useState } from 'react';
import { directoryOf } from '../files/api.ts';
import type { PageProps } from '../shell/Shell.tsx';
import { Chips, ErrorNote, Facts, PageHead, Pill, Sheet } from '../ui/parts.tsx';
import { useApi } from '../useApi.ts';
import { listShares, revokeShare, shareState, type Share, type SharePage } from './api.ts';

const at = (iso: string | null) => (iso === null ? null : new Date(iso).toLocaleString('en-GB'));
const shortDate = (iso: string) => new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
const TONE = { active: 'ok', expired: 'plain', revoked: 'bad' } as const;

/**
 * Shares: every public link to a file, made by the owner or by a service: until when it works and
 * how often it was opened. A link can be copied, its file opened, or revoked (it stops at once).
 * `?all` lists the expired and revoked links too.
 */
export function SharesPage({ token, search, navigate, onSessionExpired }: PageProps) {
  const { busy, error, setError, run, succeeded } = useApi(onSessionExpired);
  const all = search.has('all');
  const [page, setPage] = useState<SharePage | null>(null);
  const [opened, setOpened] = useState<Share | null>(null);
  const [confirmRevoke, setConfirmRevoke] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const reload = useCallback(() => run(async () => setPage(await listShares(token, null, !all))), [run, token, all]);
  useEffect(() => void reload(), [reload]);

  const loadMore = () =>
    run(async () => {
      if (page === null) return;
      const next = await listShares(token, page.pageInfo.endCursor, !all);
      setPage({ ...next, nodes: [...page.nodes, ...next.nodes] });
    });

  const close = () => {
    setOpened(null);
    setConfirmRevoke(false);
  };
  const revoke = async (share: Share) => {
    if (succeeded(await run(() => revokeShare(token, share.id)))) {
      close();
      setNotice(`The link to ${share.fileName} no longer works.`);
      await reload();
    }
  };

  return (
    <>
      <PageHead title="Shares" sub="Public links to your files: anyone with a link can download the file, or see it when the link is a page." />
      <ErrorNote message={error} onRetry={page === null ? () => void reload() : undefined} />
      {notice !== null && (
        <p className="ok" role="status">
          {notice}
        </p>
      )}
      <Chips
        label="Links"
        value={all ? 'all' : 'active'}
        choices={[
          { value: 'active', label: 'Working now' },
          { value: 'all', label: 'All' },
        ]}
        onChange={(v) => navigate(v === 'all' ? '/shares?all' : '/shares')}
      />
      {page !== null && (
        <div className="card list">
          {page.nodes.length === 0 && <p className="muted empty">{all ? 'No public links yet.' : 'No link works now.'}</p>}
          {page.nodes.map((s) => {
            const state = shareState(s);
            return (
              <button key={s.id} className="r link" onClick={() => setOpened(s)}>
                <div className="t">
                  <b>{s.fileName}</b>
                  <span>
                    {s.asPage && 'page · '}
                    {s.views} {s.views === 1 ? 'view' : 'views'}
                    {s.lastViewedAt !== null && `, last ${when(s.lastViewedAt)}`} · by {s.createdBy}
                  </span>
                </div>
                <div className="end">
                  {state !== 'active' ? <Pill tone={TONE[state]}>{state}</Pill> : s.expiresAt === null ? 'no end' : `until ${shortDate(s.expiresAt)}`}
                </div>
              </button>
            );
          })}
          {page.pageInfo.hasNextPage && (
            <button className="btn more" disabled={busy} onClick={() => void loadMore()}>
              Load more
            </button>
          )}
        </div>
      )}
      {opened !== null && (
        <Sheet title={opened.fileName} onClose={close}>
          <Facts
            facts={[
              ['State', <Pill tone={TONE[shareState(opened)]}>{shareState(opened)}</Pill>],
              ['Opens as', opened.asPage ? 'a page' : 'a file'],
              ['Made', `${at(opened.createdAt)} by ${opened.createdBy}`],
              ['Works until', opened.revokedAt !== null ? `revoked ${at(opened.revokedAt)}` : (at(opened.expiresAt) ?? 'no end')],
              ['Views', `${opened.views}${opened.lastViewedAt === null ? '' : `, last ${at(opened.lastViewedAt)}`}`],
              ['File', opened.file.path],
            ]}
          />
          {opened.active && (
            <div className="opts">
              <input readOnly value={opened.url} aria-label="The public link" onFocus={(e) => e.target.select()} />
              <button
                className="btn"
                onClick={() =>
                  void navigator.clipboard.writeText(opened.url).then(
                    () => setNotice('Link copied.'),
                    () => setError('Could not copy: select the link and copy it.'),
                  )
                }
              >
                Copy link
              </button>
            </div>
          )}
          <div className="opts">
            <button className="btn" onClick={() => navigate(`/browse?path=${encodeURIComponent(directoryOf(opened.file.path))}&file=${encodeURIComponent(opened.file.id)}`)}>
              Open the file
            </button>
            {opened.active && (
              <button className="btn danger" onClick={() => setConfirmRevoke(true)}>
                Revoke
              </button>
            )}
          </div>
          {confirmRevoke && (
            <div className="confirm" role="alert">
              Stop this link now? Whoever has it can no longer open it.
              <button className="btn danger" disabled={busy} onClick={() => void revoke(opened)}>
                Really revoke
              </button>
              <button className="btn quiet" onClick={() => setConfirmRevoke(false)}>
                Keep
              </button>
            </div>
          )}
        </Sheet>
      )}
    </>
  );
}
