import type { CSSProperties, ReactNode } from 'react';
import { Facts } from '../ui/Facts.tsx';
import { Picture, PicturesFrom, type Pictures } from '../ui/pictures.tsx';
import { LakeDrawing } from './LakeDrawing.tsx';
import { Shores } from './Shores.tsx';
import type { LakeShown, LapOf, LapPhotoOf } from './types.ts';
import { lakeFacts, lapText } from './words.ts';

export const LAKE_COLOR = '#2bbfae';

/** What only the owner has on a lake. */
export type LakeTools<T extends LakeShown = LakeShown> = {
  /** What a lap is known by, whatever else comes into the lake. */
  lapKey(lap: LapOf<T>): string;
  /** Such as why it is not the fastest, its photos, and that it was no lap. */
  underLap(lap: LapOf<T>): ReactNode;
  /** Below the title and the line of text. */
  underHead: ReactNode;
  /** Below the laps: what was no lap, and the way to put one in. */
  leftOut: ReactNode;
};

type Props<T extends LakeShown> = {
  lake: T;
  /** Such as Around Mirror Lake. */
  title: string;
  pictures: Pictures<LapPhotoOf<T>>;
  /** Over the page: the way back, and for the owner what is done with the lake. */
  bar: ReactNode;
  /** Null for everyone else: then there is nothing of the owner's. */
  tools: LakeTools<T> | null;
  /** Its color where the app shows it elsewhere, too. */
  color?: string;
  /** Below the credits. */
  foot?: ReactNode;
};

/** One lake with every time it was ridden around. */
export function LakeView<T extends LakeShown>({ lake, title, pictures, bar, tools, color = LAKE_COLOR, foot }: Props<T>) {
  const laps: LapOf<T>[] = lake.laps;
  return (
    <PicturesFrom pictures={pictures}>
      <div className="lake" style={{ '--lake': color } as CSSProperties}>
        {bar}
        <main>
          <h1>{title}</h1>
          {lake.text !== null && <p>{lake.text}</p>}
          {tools?.underHead}
          <LakeDrawing lake={lake} color={color} perKilometer={8} />
          {lake.sums.count > 0 && <Facts facts={lakeFacts(lake.sums)} className="trail-facts" />}
          <ol className="lake-laps">
            {laps.map((lap, i) => (
              <li key={tools === null ? i : tools.lapKey(lap)}>
                <b>{lap.name}</b> {lap.isFastest && <em>fastest</em>}
                <p className="muted">{lapText(lap)}</p>
                {lap.notFastestBecause !== null && <p>* {lap.notFastestBecause}</p>}
                {lap.photos.length > 0 && (
                  <div className="trip-strip">
                    {lap.photos.map((photo) => (
                      <span key={photo.id} className="trip-shot">
                        <Picture photo={photo} alt={photo.caption ?? `From ${lap.name}`} />
                      </span>
                    ))}
                  </div>
                )}
                {tools?.underLap(lap)}
              </li>
            ))}
          </ol>
          {tools?.leftOut}
          <Shores />
          {foot}
        </main>
      </div>
    </PicturesFrom>
  );
}
