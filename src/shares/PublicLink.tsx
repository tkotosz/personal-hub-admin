import { useState } from 'react';
import { ErrorNote } from '../ui/parts.tsx';
import { useApi } from '../useApi.ts';
import { createShare, EXPIRY_CHOICES } from './api.ts';

/** Makes a public link to a file (for 7 days, 30 days or for good) and shows it to copy. */
export function PublicLink({ token, fileId, onSessionExpired }: { token: string; fileId: string; onSessionExpired: () => void }) {
  const { busy, error, setError, run, succeeded } = useApi(onSessionExpired);
  const [link, setLink] = useState<string | null>(null);

  const share = async (days: number | null) => {
    const result = await run(() => createShare(token, fileId, days));
    if (succeeded(result) && result?.share) setLink(result.share.url);
  };

  return (
    <>
      <h3>Public link</h3>
      <ErrorNote message={error} />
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
