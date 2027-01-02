import { useCallback, useMemo, useRef, useState, type CSSProperties, type MouseEvent, type ReactNode } from 'react';
import type { OnMap } from '../map/types.ts';
import { MapCredits } from '../ui/Credits.tsx';
import { Facts } from '../ui/Facts.tsx';
import { useFullScreen } from '../ui/MapFrame.tsx';
import { useReading } from '../ui/useReading.ts';
import { useStay } from '../ui/useStay.ts';
import { counted, kilometers } from '../words/adventures.ts';
import { LAKES_COLOR } from './colors.ts';
import { drawnLake, LakeDrawing } from './LakeDrawing.tsx';
import { LakePage } from './LakePage.tsx';
import { LakesMap, pointsOf, wayOnMap } from './LakesMap.tsx';
import type { LakeListed, LakeOf, LakesShown } from './types.ts';
import { aboutLake, doneText, leftText, listedFacts } from './words.ts';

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
  /** What the bar hides of the map's top on a phone, in pixels, when it is more than a row of round buttons. */
  barHeight?: number;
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

/** `data-chapter` of what is no lake: the map shows all of them there. */
const NO_LAKE = -1;
/** What a lake still to ride is drawn in, in pixels. */
const ROW = { width: 60, height: 54 };

/**
 * The lakes worth riding around: how many were, all of them at one scale, those that were ridden around with their numbers, and those
 * still to ride. The map goes to the one that is read or touched, and its name is marked in the text.
 */
export function LakesView<T extends LakesShown>({ list, bar, barHeight, tools, color = LAKES_COLOR, hrefOf, onGo, foot }: Props<T>) {
  const { isWide, ...full } = useFullScreen(true);
  const page = useRef<HTMLDivElement>(null);
  const stuck = useRef<HTMLDivElement>(null);
  /** The lake the map is at; `asked` counts the times it was sent somewhere, as it may have been moved away since. */
  const [look, setLook] = useState<{ key: string | null; asked: number }>({ key: null, asked: 0 });

  // the owner's list changes while it is open; everyone else's lakes are known by their place
  const lakes = useMemo(() => {
    const all = list.lakes.map((lake: LakeOf<T>, i) => ({ lake, key: tools === null ? String(i) : tools.lakeKey(lake), drawn: drawnLake(lake) }));
    const isRidden = ({ lake }: (typeof all)[number]) => lake.sums.count > 0;
    return { all, ridden: all.filter(isRidden), open: all.filter((one) => !isRidden(one)) };
  }, [list.lakes, tools === null]);
  const { all, ridden, open } = lakes;
  const shown = all.find(({ key }) => key === look.key);

  const lineAt = useCallback(() => (stuck.current?.offsetHeight ?? 0) + innerHeight * 0.2, []);
  const stay = useStay();
  const goTo = useReading(
    page,
    lineAt,
    (at) => {
      if (stay.isOn()) return;
      const read = at === null ? undefined : ridden[at]?.key;
      // one still to ride is a row among others: the map goes there only when it is asked to, and then stays
      if (read === undefined) setLook((now) => (ridden.some(({ key }) => key === now.key) ? { ...now, key: null } : now));
      else setLook((now) => (now.key === read ? now : { ...now, key: read }));
    },
    'chapter',
  );
  const show = (key: string) => {
    setLook(({ asked }) => ({ key, asked: asked + 1 }));
    const at = ridden.findIndex((one) => one.key === key);
    const target = page.current!.querySelector(at === -1 ? `[data-open="${open.findIndex((one) => one.key === key)}"]` : `[data-chapter="${at}"]`)!;
    stay.begin(target);
    if (at === -1) target.scrollIntoView({ behavior: 'instant', block: 'start' });
    else goTo(at);
  };
  const showAll = () => {
    setLook(({ asked }) => ({ key: null, asked: asked + 1 }));
    stay.begin(null);
  };
  const latest = useRef(show);
  latest.current = show;

  const ways = useMemo(
    () => lakes.all.map(({ lake, key }) => ({ id: key, name: lake.name, note: lake.sums.count > 1 ? `${lake.sums.count} times` : kilometers(lake.loopMeters), color, ...wayOnMap(lake) })),
    [lakes, color],
  );
  const lit = shown?.key ?? null;
  const content = useMemo((): OnMap => ({ adventures: { adventures: ways, lit, onOpen: (key) => latest.current(key) } }), [ways, lit]);
  const focus = useMemo(() => ({ key: `${lit} ${look.asked}`, points: shown === undefined ? lakes.all.flatMap(({ lake }) => pointsOf(lake)) : pointsOf(shown.lake) }), [lakes, lit, look.asked]);

  const map = (
    <LakesMap
      content={content} focus={focus} isWide={isWide} full={full} label="Map of the lakes" barHeight={barHeight}
      whole={{ says: 'All lakes', isPart: shown !== undefined, onWhole: showAll }}
    />
  );
  const named = (lake: LakeOf<T>) => {
    const href = hrefOf(lake);
    if (href === null) return lake.name;
    const go = (event: MouseEvent) => {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      onGo(href);
    };
    return <a href={href} onClick={go}>{lake.name}<span aria-hidden="true"> ›</span></a>;
  };
  return (
    <LakePage className="lakes" page={page} stuck={stuck} isWide={isWide} color={color} bar={bar} map={map}>
      <h1>{list.title}</h1>
      {list.text !== null && <p className="trail-text">{list.text}</p>}
      {all.length === 0 ? (
        <p className="trail-text">No lake is on the list yet.</p>
      ) : (
        <>
          <div className="trail-done">
            <b>{doneText(list.lakes)}</b>
            <span>ridden around<br />{leftText(list.lakes)}</span>
          </div>
          <div className="trail-stages" aria-hidden="true">
            {[...ridden, ...open].map(({ lake, key }) => <span key={key}>{lake.sums.count > 0 && <i style={{ inset: 0 }} />}</span>)}
          </div>
          <AllLakes lakes={all} color={color} shown={shown?.key} onShow={show} />
        </>
      )}
      {ridden.length > 0 && <section className="lakes-part" data-chapter={NO_LAKE}><h2>Ridden around</h2></section>}
      {ridden.map(({ lake, key }, at) => {
        const facts = listedFacts(lake.sums);
        return (
          <section key={key} className="lakes-ridden" data-chapter={at} aria-label={lake.name} aria-current={key === shown?.key || undefined}>
            <h3>{named(lake)}</h3>
            <p className="trail-about">{aboutLake(lake)}</p>
            {facts.length > 0 && <Facts facts={facts} className="trail-facts" />}
            {tools !== null && <div className="lakes-tools">{tools.underLake(lake)}</div>}
          </section>
        );
      })}
      {open.length > 0 && (
        <section className="lakes-part" data-chapter={NO_LAKE}>
          <h2>Still to ride</h2>
          {open.map(({ lake, key, drawn: { width, height } }, i) => (
            <article key={key} className="lakes-open" data-open={i} aria-label={lake.name}>
              <button type="button" className="lakes-show" aria-label={`Show ${lake.name} on the map`} aria-pressed={key === shown?.key} onClick={() => show(key)} />
              <LakeDrawing lake={lake} color={color} perKilometer={Math.min(ROW.width / (width || 1), ROW.height / (height || 1))} />
              <h3>{named(lake)}</h3>
              <span>{kilometers(lake.loopMeters)}</span>
              {tools !== null && <div className="lakes-tools">{tools.underLake(lake)}</div>}
            </article>
          ))}
        </section>
      )}
      <p className="lakes-how">A lake counts once a ride, or rides on days in a row, went all the way around its water.</p>
      <MapCredits also="shores" />
      {foot}
    </LakePage>
  );
}

type One = { lake: LakeListed; key: string; drawn: { width: number; height: number } };

/** All at one scale: the two widest fill a row, unless one would get too high. */
function AllLakes({ lakes, color, shown, onShow }: { lakes: One[]; color: string; shown: string | undefined; onShow: (key: string) => void }) {
  const widths = lakes.map(({ drawn }) => drawn.width).sort((a, b) => b - a);
  const scale = { '--row': widths[0] + (widths[1] ?? 0) || 1, '--high': Math.max(...lakes.map(({ drawn }) => drawn.height)) || 1 };
  return (
    <div className="lakes-all" role="group" aria-label={`${counted(lakes.length, 'lake', 'lakes')} at the same scale`}>
      <div style={scale as CSSProperties}>
        {lakes.map(({ lake, key }) => (
          <button key={key} type="button" aria-pressed={key === shown} onClick={() => onShow(key)}>
            <LakeDrawing lake={lake} color={color} perKilometer="var(--km)" />
            {lake.name}
            <small>{kilometers(lake.loopMeters)}</small>
          </button>
        ))}
      </div>
      <p className="muted" aria-hidden="true">All at the same scale.</p>
    </div>
  );
}
