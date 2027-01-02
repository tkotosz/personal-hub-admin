import type { CSSProperties, ReactNode, RefObject } from 'react';

type Props = { className: 'lakes' | 'lake'; page?: RefObject<HTMLDivElement | null>; stuck: RefObject<HTMLDivElement | null>; isWide: boolean; color: string; bar: ReactNode; map: ReactNode; children: ReactNode };

/** What both pages are in: a trail's page without its heights. On a phone the map stays on top; on wide screens it is on the right. */
export const LakePage = ({ className, page, stuck, isWide, color, bar, map, children }: Props) => (
  <div ref={page} className={`trail ${className} ${isWide ? 'wide' : 'phone'}`} style={{ '--trail': color } as CSSProperties}>
    {!isWide && (
      <div ref={stuck} className="trail-stuck">
        {bar}
        {map}
      </div>
    )}
    <main>
      {isWide && bar}
      {children}
    </main>
    {isWide && <aside>{map}</aside>}
  </div>
);
