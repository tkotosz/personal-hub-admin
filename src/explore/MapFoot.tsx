import type { ReactNode } from 'react';
import { ErrorNote } from '../ui/parts.tsx';

type Props = {
  /** What the colors mean. */
  legend?: ReactNode;
  /** The borders of the countries come from Natural Earth too. */
  isWorld?: boolean;
  /** What went wrong with the borders. */
  error: string | null;
  onRetry: () => void;
};

/** What there is to say of a page's areas on the map: their colors, where the borders come from, and what went wrong with them. */
export function MapFoot({ legend, isWorld = false, error, onRetry }: Props) {
  return (
    <>
      <div className="map-foot muted">
        {legend}
        <span className="credit">
          Borders: ©{' '}
          <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">
            OpenStreetMap contributors
          </a>
          {isWorld && (
            <>
              ,{' '}
              <a href="https://www.naturalearthdata.com/" target="_blank" rel="noreferrer">
                Natural Earth
              </a>
            </>
          )}
        </span>
      </div>
      <ErrorNote message={error && `The map: ${error}`} onRetry={onRetry} />
    </>
  );
}

/** What a stronger color stands for: `days` or `towns`. */
export function ShadesLegend({ of }: { of: 'days' | 'towns' }) {
  return (
    <span className="shades">
      fewer {of} <i aria-hidden="true" /> more {of}
    </span>
  );
}

/** The three ways a town is drawn; without `withOthers` only the two the owner came near. */
export function TownsLegend({ withOthers }: { withOthers: boolean }) {
  return (
    <span className="shades">
      <i className="swatch" aria-hidden="true" /> visited
      <i className="swatch passed" aria-hidden="true" /> only its border crossed
      {withOthers && (
        <>
          <i className="swatch other" aria-hidden="true" /> not visited
        </>
      )}
    </span>
  );
}
