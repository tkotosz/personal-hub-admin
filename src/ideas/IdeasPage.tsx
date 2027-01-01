import type { Focus, Tap, View } from '@tkotosz/adventure-kit/map';
import { useOver } from '@tkotosz/adventure-kit/ui';
import { count } from '@tkotosz/adventure-kit/words';
import { useCallback, useMemo, useRef, useState } from 'react';
import { useKept } from '../explore/useKept.ts';
import { useLiveMap } from '../mapPage/useLiveMap.ts';
import { NewTripSheet } from '../plans/year/NewTripSheet.tsx';
import type { PageProps } from '../shell/Shell.tsx';
import { Link } from '../ui/Link.tsx';
import { Chips, ErrorNote, PageHead, Pill } from '../ui/parts.tsx';
import { loadSpots, type Spot } from './api.ts';
import type { SpotKind } from './kinds.ts';
import { neighborsOf, type Neighbor } from './near.ts';
import { focusOn, pinsOf } from './pins.ts';
import { aboutSpot, addressOf, cardsIn, countryChoices, filtersOf, groupsOf, kindChoices, linksText, matching, matchingAround, WITHIN, type Choice, type Show, type SpotFilters, type Within } from './spots.ts';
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
 * Ideas (`/adventures/ideas`): the places and routes the owner saw in videos and wants to go to, on a map and as a list, saved by
 * an agent. Those with a star are on top as Someday, and any of them can become a trip. The filters are in the address (`?show=`,
 * `&country=`, `&kind=`, and `&near=<id>&within=100` for what is near one), and so is an opened place (`?place=<id>`). The map
 * shows all that the filters let through, or where the opened one is.
 */
export function IdeasPage({ token, search, navigate, onSessionExpired }: PageProps) {
  const { value: spots, error, reload } = useKept('spots', () => loadSpots(token), onSessionExpired);
  const [notice, setNotice] = useState<string | null>(null);
  const [planned, plan, closePlan] = useOver<Spot>();
  const filters = filtersOf(search);
  // Opening a place changes the address, but not the filters.
  const list = addressOf(filters);
  const around = useNear(token, filters.near, filters.within, onSessionExpired);
  const center = filters.near === null ? undefined : spots?.find((s) => s.id === filters.near);
  const neighbors = useMemo(() => (center === undefined ? NO_NEIGHBORS : neighborsOf(center, around.near ?? [], spots ?? NONE)), [center, around.near, spots]);
  const offered = useMemo(() => (center === undefined ? (spots ?? NONE) : [center, ...neighbors.map((n) => n.spot)]), [center, neighbors, spots]);
  const shown = useMemo(() => (center === undefined ? matching(offered, filters) : matchingAround(center, offered.slice(1), filters)), [center, offered, list]);
  const texts = useMemo(() => new Map(neighbors.map((n) => [n.spot.id, n.text])), [neighbors]);
  const open = (id: string) => {
    left.current = where();
    navigate(addressOf(filters, id));
  };
  const opened = search.get('place');
  const openedSpot = opened === null ? undefined : spots?.find((s) => s.id === opened);

  // An opened one is on the map even if the filters leave it out.
  const onMap = useMemo(() => (openedSpot === undefined || shown.includes(openedSpot) ? shown : [...shown, openedSpot]), [shown, openedSpot]);
  const content = useMemo(() => ({ pins: { pins: pinsOf(onMap), marked: filters.near } }), [onMap, filters.near]);
  // It goes to what is near once that is known, not first to the place alone.
  const isWaiting = center !== undefined && around.within !== filters.within && around.error === null;
  const focus = useMemo(() => {
    if (openedSpot !== undefined) return focusOn(`spot ${openedSpot.id}`, [openedSpot]);
    return isWaiting ? null : focusOn(center === undefined ? list : `${list} ${around.within}`, shown);
  }, [openedSpot, isWaiting, center === undefined, list, around.within, shown]);
  const [box, setBox] = useState<HTMLDivElement | null>(null);
  /** Where the map was before a card was opened: it goes back there, and not to all of them again. */
  const left = useRef<{ focus: string; view: View } | null>(null);
  const viewFor = (to: Focus) => (left.current?.focus === to.key ? left.current.view : undefined);
  const onTap = (tap: Tap) => {
    if (tap.on === 'pins') open(tap.ids[0]);
  };
  const { where, hasFailed } = useLiveMap(box, { content, focus, covered: 0, onTap, viewFor });

  /** Back to the list, the year or the map, as it was left; one opened by a link has nothing behind it. */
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
  const toVisit = spots?.filter((s) => !s.been).length ?? 0;
  // what is near one is in order of its distance
  const groups = center === undefined ? groupsOf(shown) : [{ name: null, spots: shown }];

  return (
    <>
      <Link className="back" to="/adventures" navigate={navigate}>
        ‹ Adventures
      </Link>
      <PageHead title="Ideas" sub={spots && spots.length > 0 ? `${count(toVisit)} still to visit · ${count(spots.length - toVisit)} been` : undefined} />
      <ErrorNote message={error} onRetry={() => void reload()} />
      {notice !== null && <p className="ok" role="status">{notice}</p>}
      {spots === undefined && error === null && <p className="muted">Loading…</p>}
      {spots?.length === 0 && (
        <p className="page-note">No ideas yet. When a video shows a place you want to see, send its link to Claude and ask to save the place: it finds out where that is, and the place shows here.</p>
      )}
      {spots !== undefined && spots.length > 0 && (
        <>
          <Filters spots={offered} filters={filters} onChange={(next) => navigate(addressOf(next))} />
          {filters.near !== null && (
            <NearFilter name={center?.name ?? 'a place that is not in the hub'} within={filters.within} onWithin={(within) => navigate(addressOf({ ...filters, within }))} onLeave={() => navigate(addressOf({ ...filters, near: null }))} />
          )}
          {filters.near !== null && <ErrorNote message={around.error} onRetry={() => void around.reload()} />}
          <div className="ideas">
            {hasFailed ? <p className="ideas-map muted">The map can't be shown now.</p> : <div className="ideas-map"><div ref={setBox} className="map-live" role="region" aria-label="Map" /></div>}
            <div role="region" aria-label="Ideas">
              {shown.length === 0 && <p className="muted empty">No ideas with these filters.</p>}
              {groups.map((group) => (
                <section key={group.name} aria-label={group.name ?? undefined}>
                  {group.name !== null && <h3>{group.name}</h3>}
                  <div className="card list">
                    {group.spots.map((s) => (
                      <a
                        key={s.id}
                        className={s.been ? 'r link been' : 'r link'}
                        href={addressOf(filters, s.id)}
                        onClick={(e) => {
                          e.preventDefault();
                          open(s.id);
                        }}
                      >
                        <SpotSign kind={s.kind} been={s.been} />
                        <div className={texts.has(s.id) ? 't wrap' : 't'}>
                          <b>{s.name}</b>
                          <span>{texts.get(s.id) ?? aboutSpot(s)}</span>
                        </div>
                        <div className="end">
                          {s.been && <Pill tone="ok">been</Pill>} {s.references.length > 0 && linksText(s.references.length)}
                        </div>
                      </a>
                    ))}
                  </div>
                </section>
              ))}
              {center !== undefined && shown.length === 1 && around.error === null && (
                <p className="muted empty">{around.near === undefined ? 'Loading…' : neighbors.length > 0 ? 'Nothing else is near with these filters.' : `Nothing else within ${around.within} km.`}</p>
              )}
            </div>
          </div>
          <p className="credit muted">
            Map: ©{' '}
            <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">
              OpenStreetMap contributors
            </a>
          </p>
        </>
      )}
      {opened !== null && spots !== undefined && planned === null && (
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
          onPlan={plan}
          onShowNear={() => (opened === filters.near ? close() : navigate(addressOf({ ...filters, near: opened })))}
        />
      )}
      {planned !== null && <NewTripSheet token={token} idea={planned} onClose={closePlan} navigate={navigate} onSessionExpired={onSessionExpired} />}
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
