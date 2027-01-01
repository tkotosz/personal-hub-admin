import type { CSSProperties, MouseEvent, ReactNode } from 'react';
import { drawnLake, LakeDrawing } from './LakeDrawing.tsx';
import { Shores } from './Shores.tsx';
import type { LakeListed, LakeOf, LakesShown } from './types.ts';
import { doneText, lakeText } from './words.ts';

export const LAKES_COLOR = '#e3c02f';

/** What only the owner has on the list. */
export type LakesTools<L extends LakeListed = LakeListed> = {
  /** What a lake is known by, whatever else comes into the list. */
  lakeKey(lake: L): string;
  underLake(lake: L): ReactNode;
};

type Props<T extends LakesShown> = {
  list: T;
  /** Over the page: the way back, and for the owner what is done with the list. */
  bar: ReactNode;
  /** Null for everyone else: then there is nothing of the owner's. */
  tools: LakesTools<LakeOf<T>> | null;
  /** Its color where the app shows it elsewhere, too. */
  color?: string;
  /** The address of a lake's own page; null when it has none. */
  hrefOf(lake: LakeOf<T>): string | null;
  /** A plain click on such a link: the app goes there without loading the page anew. */
  onGo(href: string): void;
  /** Below the credits. */
  foot?: ReactNode;
};

/** The lakes worth riding around, all at one scale. */
export function LakesView<T extends LakesShown>({ list, bar, tools, color = LAKES_COLOR, hrefOf, onGo, foot }: Props<T>) {
  const lakes: LakeOf<T>[] = list.lakes;
  const widest = Math.max(1, ...lakes.map((lake) => drawnLake(lake).width));
  const go = (event: MouseEvent, href: string) => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    onGo(href);
  };
  return (
    <div className="lakes" style={{ '--lake': color, '--widest': widest } as CSSProperties}>
      {bar}
      <main>
        <h1>{list.title}</h1>
        {list.text !== null && <p>{list.text}</p>}
        <p className="lakes-done">{doneText(lakes)}</p>
        <ul className="lakes-list">
          {lakes.map((lake, i) => {
            const href = hrefOf(lake);
            return (
              <li key={tools === null ? i : tools.lakeKey(lake)}>
                <LakeDrawing lake={lake} color={color} perKilometer="var(--km)" />
                <b>{href === null ? lake.name : <a href={href} onClick={(event) => go(event, href)}>{lake.name}</a>}</b>
                <span className="muted">{lakeText(lake)}</span>
                {tools?.underLake(lake)}
              </li>
            );
          })}
        </ul>
        <Shores />
        {foot}
      </main>
    </div>
  );
}
