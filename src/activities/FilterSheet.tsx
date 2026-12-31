import { count, sportName } from '@tkotosz/adventure-kit/words';
import { useCallback, useMemo, useState, type FormEvent } from 'react';
import { Chips, Sheet } from '../ui/parts.tsx';
import { DistanceFilter } from './DistanceFilter.tsx';
import { ACTIVITY_FILTERS, isFiltered, isVirtual, matching, NO_FILTERS, PERIODS, SOURCES, sportsToOffer, toggled, type FilterKind, type Filters, type Near } from './filters.ts';
import type { Overview } from './overview.ts';
import { PlacePicker } from './PlacePicker.tsx';

/**
 * Which filters a page has, and what there is to choose from. `activities`: those on the device, which are filtered there.
 * `sports`: where a service filters instead, the sports it knows, the most frequent first.
 */
export type Offer = { has?: readonly FilterKind[]; activities?: Overview[]; sports?: string[] };

const NO_ACTIVITIES: Overview[] = [];

/** The filters to change, on a copy: the button at the bottom takes them over, and says how many activities are left where that is known. */
export function FilterSheet({ has = ACTIVITY_FILTERS, activities = NO_ACTIVITIES, sports: known, filters, onClose, onApply }: Offer & { filters: Filters; onClose: () => void; onApply: (filters: Filters) => void }) {
  const [draft, setDraft] = useState(filters);
  /** The place filters switched on; one without a place yet keeps the button off. */
  const [places, setPlaces] = useState({ start: filters.startsNear !== null, end: filters.endsNear !== null });
  const [now] = useState(() => new Date());
  const change = useCallback((next: Partial<Filters>) => setDraft((d) => ({ ...d, ...next })), []);

  const left = useMemo(() => matching(activities, draft, now).length, [activities, draft, now]);
  // The picked ones too: they would otherwise hide.
  const sports = useMemo(() => (known === undefined ? sportsToOffer(activities, draft, now) : [...new Set([...known, ...(draft.sports ?? [])])]), [known, activities, draft, now]);
  // Places are suggested from the period and the sports alone: a place already chosen would leave no other. A game's
  // places are none, unless its sport is picked.
  const { period, from, to, sports: picked } = draft;
  const suggestFrom = useMemo(() => matching(activities, { ...NO_FILTERS, period, from, to, sports: picked }, now).filter((a) => !isVirtual(a.sport) || picked?.includes(a.sport)), [activities, period, from, to, picked, now]);

  const isMissing = (places.start && draft.startsNear === null) || (places.end && draft.endsNear === null);
  const togglePlace = (end: 'start' | 'end', isOn: boolean) => {
    setPlaces({ ...places, [end]: isOn });
    // The other end's place to begin with: most rides end where they started.
    const place: Near | null = isOn ? (end === 'start' ? draft.endsNear : draft.startsNear) : null;
    change(end === 'start' ? { startsNear: place } : { endsNear: place });
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!isMissing) onApply(draft);
  };

  return (
    <Sheet title={known === undefined ? 'Filter activities' : 'Filter'} onClose={onClose}>
      <form className="form filters" onSubmit={submit}>
        {has.includes('source') && (
          <div className="field">
            <span className="muted">Source</span>
            {/* a photo has no sport */}
            <Chips label="Source" value={draft.source} choices={SOURCES} onChange={(source) => change({ source, ...(source === 'photos' && { sports: null }) })} />
          </div>
        )}

        {has.includes('period') && (
          <div className="field">
            <span className="muted">Period</span>
            <Chips label="Period" value={period} choices={PERIODS} onChange={(value) => change({ period: value, from: null, to: null })} />
            {period === 'custom' && (
              <div className="two">
                <label>
                  From
                  <input type="date" value={from ?? ''} max={to ?? undefined} onChange={(e) => change({ from: e.target.value || null })} />
                </label>
                <label>
                  To
                  <input type="date" value={to ?? ''} min={from ?? undefined} onChange={(e) => change({ to: e.target.value || null })} />
                </label>
              </div>
            )}
          </div>
        )}

        {has.includes('sports') && draft.source !== 'photos' && (
          <div className="field">
            <span className="muted">Sports</span>
            <div className="chips" role="group" aria-label="Sports">
              <button type="button" className={picked === null ? 'on' : ''} aria-pressed={picked === null} onClick={() => change({ sports: null })}>
                All
              </button>
              {sports.map((sport) => {
                const isOn = picked?.includes(sport) ?? false;
                return (
                  <button key={sport} type="button" className={isOn ? 'on' : ''} aria-pressed={isOn} onClick={() => change({ sports: toggled(picked, sport) })}>
                    {sportName(sport)}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {has.includes('distance') && <DistanceFilter activities={activities} filters={draft} now={now} onChange={change} />}

        {has.includes('places') && (['start', 'end'] as const).map((end) => (
          <div className="field" key={end}>
            <label className="check">
              <input type="checkbox" checked={places[end]} onChange={(e) => togglePlace(end, e.target.checked)} />
              {end === 'start' ? 'Starts near a place' : 'Ends near a place'}
            </label>
            {places[end] && (
              <PlacePicker end={end} activities={suggestFrom} near={end === 'start' ? draft.startsNear : draft.endsNear} onChange={(near) => change(end === 'start' ? { startsNear: near } : { endsNear: near })} />
            )}
          </div>
        ))}

        <div className="filters-foot">
          {(isFiltered(draft) || places.start || places.end) && (
            <button
              type="button"
              className="btn"
              onClick={() => {
                setDraft(NO_FILTERS);
                setPlaces({ start: false, end: false });
              }}
            >
              Clear all
            </button>
          )}
          <button className="btn primary" disabled={isMissing}>
            {isMissing ? 'Choose the place on the map' : known !== undefined ? 'Show' : `Show ${left === 1 ? '1 activity' : `${count(left)} activities`}`}
          </button>
        </div>
      </form>
    </Sheet>
  );
}
