import { useState } from 'react';
import { ErrorNote } from '../ui/parts.tsx';
import { useApi } from '../useApi.ts';
import { canBePage, createShare, EXPIRY_CHOICES } from './api.ts';

/**
 * Makes a public link to a file (for 7 days, 30 days or for good) and shows it to copy. An HTML file downloads like
 * every other one, unless "Show as a page" is chosen for this link (offered when `mediaType` says it is HTML).
 */
export function PublicLink({ token, fileId, mediaType, onSessionExpired }: { token: string; fileId: string; mediaType?: string; onSessionExpired: () => void }) {
  const { busy, error, setError, run, succeeded } = useApi(onSessionExpired);
  const [link, setLink] = useState<string | null>(null);
  const [asPage, setAsPage] = useState(false);

  const share = async (days: number | null) => {
    const result = await run(() => createShare(token, fileId, days, asPage));
    if (succeeded(result) && result?.share) setLink(result.share.url);
  };

  return (
    <>
      <h3>Public link</h3>
      <ErrorNote message={error} />
      {link === null && mediaType !== undefined && canBePage(mediaType) && (
        <div className="form">
          <label className="check">
            <input type="checkbox" checked={asPage} onChange={(e) => setAsPage(e.target.checked)} /> Show as a page
          </label>
          <p className="muted">{asPage ? 'Anyone with the link sees the page, and its scripts run.' : 'Anyone with the link downloads the file.'}</p>
        </div>
      )}
      {link === null ? (
        <div className="opts">
          {EXPIRY_CHOICES.map((c) => (
            <button key={c.label} className="btn" disabled={busy} onClick={() => void share(c.days)}>
              {c.days === null ? 'A link that never ends' : `A link for ${c.label}`}
            </button>
          ))}
        </div>
      ) : (
        <div className="opts">
          <input readOnly value={link} aria-label="The public link" onFocus={(e) => e.target.select()} />
          <button className="btn" onClick={() => void navigator.clipboard.writeText(link).catch(() => setError('Could not copy: select the link and copy it.'))}>
            Copy link
          </button>
        </div>
      )}
    </>
  );
}
