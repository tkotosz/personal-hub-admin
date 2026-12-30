import type { CSSProperties } from 'react';
import { KINDS, type SpotKind } from './kinds.ts';

/** The sign of a spot's kind in its color, as its pin on the map: filled, or only a ring once the owner was there. */
export function SpotSign({ kind, been = false }: { kind: SpotKind; been?: boolean }) {
  const { color, sign } = KINDS[kind];
  return (
    <span className={been ? 'spot-sign been' : 'spot-sign'} style={{ '--kind': color } as CSSProperties} aria-hidden="true">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
        <path d={sign} />
      </svg>
    </span>
  );
}
