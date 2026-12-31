import { useState } from 'react';

/** Removes a trip or a trail, after asking once more. */
export function Removal({ what, busy, onRemove }: { what: 'trip' | 'trail'; busy: boolean; onRemove: () => void }) {
  const [isAsked, setIsAsked] = useState(false);
  if (!isAsked) {
    return (
      <button type="button" className="btn danger" onClick={() => setIsAsked(true)}>
        Remove…
      </button>
    );
  }
  return (
    <div className="confirm">
      Remove the {what} and everything written here? Activities and photos stay.
      <button type="button" className="btn danger" disabled={busy} onClick={onRemove}>
        Remove
      </button>
      <button type="button" className="btn" onClick={() => setIsAsked(false)}>
        Keep
      </button>
    </div>
  );
}
