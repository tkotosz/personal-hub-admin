import { count } from '@tkotosz/adventure-kit/words';
import { useCallback, useMemo, useState } from 'react';
import { useKept } from '../explore/useKept.ts';
import { useOnMap } from '../mapPage/onMap.ts';
import type { PageProps } from '../shell/Shell.tsx';
import { Link } from '../ui/Link.tsx';
import { Chips, ErrorNote, PageHead, Pill } from '../ui/parts.tsx';
import { loadSpots, type Spot } from './api.ts';
import type { SpotKind } from './kinds.ts';
import { neighborsOf, type Neighbor } from './near.ts';
import { focusOn, pinsOf } from './pins.ts';
import { aboutSpot, addressOf, cardsIn, countryChoices, filtersOf, kindChoices, linksText, matching, matchingAround, WITHIN, type Choice, type Show, type SpotFilters, type Within } from './spots.ts';
import { SpotSheet } from './SpotSheet.tsx';
import { SpotSign } from './SpotSign.tsx';
import { useNear } from './useNear.ts';

const SHOWS: { value: Show; label: string }[] = [
  { value: 'left', label: 'Still to visit' },
  { value: 'been', label: 'Been' },
  { value: 'all', label: 'All' },
];
const NONE: Spot[] = [];
const NO_NEIGHBORS: Neighbor[] = [];

/**
 * Places to visit (`/map/visit`): what the owner saw in videos and wants to go to, on the map and as a list, saved by an agent.
 * The filters are in the address (`?show=`, `&country=`, `&kind=`, and `&near=<id>&within=100` for what is near one), and so is
 * an opened place (`?place=<id>`). The map shows all that the filters let through, or where the opened one is.
 */
export function SpotsPage({ token, search, navigate, onSessionExpired }: PageProps) {
  const { value: spots, error, reload } = useKept('spots', () => loadSpots(token), onSessionExpired);
  const [notice, setNotice] = useState<string | null>(null);
  const filters = filtersOf(search);
  // Opening a place changes the address, but not the filters.
  const list = addressOf(filters);
  const around = useNear(token, filters.near, filters.within, onSessionExpired);
  const center = filters.near === null ? undefined : spots?.find((s) => s.id === filters.near);
  const neighbors = useMemo(() => (center === undefined ? NO_NEIGHBORS : neighborsOf(center, around.near ?? [], spots ?? NONE)), [center, around.near, spots]);
  const offered = useMemo(() => (center === undefined ? (spots ?? NONE) : [center, ...neighbors.map((n) => n.spot)]), [center, neighbors, spots]);
  const shown = useMemo(() => (center === undefined ? matching(offered, filters) : matchingAround(center, offered.slice(1), filters)), [center, offered, list]);
  const texts = useMemo(() => new Map(neighbors.map((n) => [n.spot.id, n.text])), [neighbors]);
  const open = (id: string) => navigate(addressOf(filters, id));
  const opened = search.get('place');
  const openedSpot = opened === null ? undefined : spots?.find((s) => s.id === opened);

  // An opened one is on the map even if the filters leave it out.
  const onMap = useMemo(() => (openedSpot === undefined || shown.includes(openedSpot) ? shown : [...shown, openedSpot]), [shown, openedSpot]);
  const content = useMemo(() => (spots === undefined ? null : { pins: { pins: pinsOf(onMap), marked: filters.near } }), [spots, onMap, filters.near]);
  // It goes to what is near once that is known, not first to the place alone.
  const isWaiting = center !== undefined && around.within !== filters.within && around.error === null;
  const focus = useMemo(() => {
    if (openedSpot !== undefined) return focusOn(`spot ${openedSpot.id}`, [openedSpot]);
    return isWaiting ? null : focusOn(center === undefined ? list : `${list} ${around.within}`, shown);
  }, [openedSpot, isWaiting, center === undefined, list, around.within, shown]);
  useOnMap(content, focus, (tap) => {
    if (tap.on === 'pins') open(tap.ids[0]);
  });

  /** Back to the list, or the other view of the map, as it was left; one opened by a link has neither behind it. */
  const close = useCallback(() => {
    const cards = cardsIn(history.state);
    if (cards > 0) history.go(-cards);
    else navigate(list);
  }, [navigate, list]);
  /** Back leads to the card it was opened from, Close still to what is behind them all. */
  const openFromCard = (address: string) => {
    const cards = cardsIn(history.state);
    navigate(address);
    history.replaceState({ ...history.state, cards: cards === 0 ? 0 : cards + 1 }, '');
  };
  const left = spots?.filter((s) => !s.been).length ?? 0;

  return (
    <>
      <PageHead title="Places to visit" sub={spots && spots.length > 0 ? `${count(left)} still to visit · ${count(spots.length - left)} been` : undefined} />
      <ErrorNote message={error} onRetry={() => void reload()} />
      {notice !== null && <p className="ok" role="status">{notice}</p>}
      {spots === undefined && error === null && <p className="muted">Loading…</p>}
      {spots?.length === 0 && (
        <p className="page-note">No places yet. When a video shows a place you want to see, send its link to Claude and ask to save the place: it finds out where that is, and the place shows here.</p>
      )}
      {spots !== undefined && spots.length > 0 && (
        <>
          <Filters spots={offered} filters={filters} onChange={(next) => navigate(addressOf(next))} />
          {filters.near !== null && (
            <NearFilter name={center?.name ?? 'a place that is not in the hub'} within={filters.within} onWithin={(within) => navigate(addressOf({ ...filters, within }))} onLeave={() => navigate(addressOf({ ...filters, near: null }))} />
          )}
          {filters.near !== null && <ErrorNote message={around.error} onRetry={() => void around.reload()} />}
          <div className="card list" role="region" aria-label="Places">
            {shown.length === 0 && <p className="muted empty">No places with these filters.</p>}
            {shown.map((s) => (
              <Link key={s.id} className={s.been ? 'r link been' : 'r link'} to={addressOf(filters, s.id)} navigate={navigate}>
                <SpotSign kind={s.kind} been={s.been} />
                <div className={texts.has(s.id) ? 't wrap' : 't'}>
                  <b>{s.name}</b>
                  <span>{texts.get(s.id) ?? aboutSpot(s)}</span>
                </div>
                <div className="end">
                  {s.been && <Pill tone="ok">been</Pill>} {s.references.length > 0 && linksText(s.references.length)}
                </div>
              </Link>
            ))}
            {center !== undefined && shown.length === 1 && around.error === null && (
              <p className="muted empty">{around.near === undefined ? 'Loading…' : neighbors.length > 0 ? 'Nothing else is near with these filters.' : `Nothing else within ${around.within} km.`}</p>
            )}
          </div>
          <p className="credit muted">
            Map: ©{' '}
            <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">
              OpenStreetMap contributors
            </a>
          </p>
        </>
      )}
      {opened !== null && spots !== undefined && (
        <SpotSheet
          key={opened}
          spot={openedSpot}
          spots={spots}
          token={token}
          onSessionExpired={onSessionExpired}
          onClose={close}
          onChanged={() => Promise.all([reload(), around.reload()])}
          onRemoved={(name) => {
            setNotice(`${name} is removed.`);
            // nothing is near what is gone
            if (opened === filters.near) navigate(addressOf({ ...filters, near: null }));
            else close();
            void reload();
          }}
          addressOf={(id) => addressOf(filters, id)}
          onOpen={openFromCard}
          onShowNear={() => (opened === filters.near ? close() : navigate(addressOf({ ...filters, near: opened })))}
        />
      )}
    </>
  );
}

/** What the page looks around, with a way out, and how far. */
function NearFilter({ name, within, onWithin, onLeave }: { name: string; within: Within; onWithin: (within: Within) => void; onLeave: () => void }) {
  return (
    <div className="spots-near">
      <button className="btn" aria-label={`Leave: near ${name}`} onClick={onLeave}>
        <span>Near {name}</span> <span aria-hidden="true">✕</span>
      </button>
      <Chips label="How far" value={within} choices={WITHIN.map((km) => ({ value: km, label: `${km} km` }))} onChange={onWithin} />
    </div>
  );
}

function Filters({ spots, filters, onChange }: { spots: Spot[]; filters: SpotFilters; onChange: (filters: SpotFilters) => void }) {
  return (
    <div className="spots-filters">
      <Chips label="Show" value={filters.show} choices={SHOWS} onChange={(show) => onChange({ ...filters, show })} />
      <Choose<string> label="Country" every="Every country" value={filters.country} choices={countryChoices(spots, filters)} onChange={(country) => onChange({ ...filters, country })} />
      <Choose<SpotKind> label="Kind" every="Every kind" value={filters.kind} choices={kindChoices(spots, filters)} onChange={(kind) => onChange({ ...filters, kind })} />
    </div>
  );
}

function Choose<T extends string>({ label, every, value, choices, onChange }: { label: string; every: string; value: T | null; choices: Choice<T>[]; onChange: (value: T | null) => void }) {
  return (
    <select aria-label={label} value={value ?? ''} onChange={(e) => onChange(choices.find((c) => c.value === e.target.value)?.value ?? null)}>
      <option value="">{every}</option>
      {choices.map((c) => (
        <option key={c.value} value={c.value}>
          {c.label}
        </option>
      ))}
    </select>
  );
}
