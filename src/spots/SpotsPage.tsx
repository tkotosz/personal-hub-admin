import { useCallback, useMemo, useState } from 'react';
import { Link } from '../explore/LevelPage.tsx';
import { useKept } from '../explore/useKept.ts';
import type { PageProps } from '../shell/Shell.tsx';
import { count } from '../ui/format.ts';
import { Chips, ErrorNote, PageHead, Pill } from '../ui/parts.tsx';
import { loadSpots, type Spot } from './api.ts';
import type { SpotKind } from './kinds.ts';
import { aboutSpot, addressOf, countryChoices, filtersOf, kindChoices, linksText, matching, type Choice, type Show, type SpotFilters } from './spots.ts';
import { SpotSheet } from './SpotSheet.tsx';
import { SpotSign } from './SpotSign.tsx';
import { SpotsMap } from './SpotsMap.tsx';

const SHOWS: { value: Show; label: string }[] = [
  { value: 'left', label: 'Still to visit' },
  { value: 'been', label: 'Been' },
  { value: 'all', label: 'All' },
];
const NONE: Spot[] = [];

/**
 * Places to visit (`/places`): what the owner saw in videos and wants to go to, on a map and as a list, saved by an agent.
 * The filters are in the address (`?show=`, `&country=`, `&kind=`), and so is an opened place (`?place=<id>`).
 */
export function SpotsPage({ token, search, navigate, onSessionExpired }: PageProps) {
  const { value: spots, error, reload } = useKept('spots', () => loadSpots(token), onSessionExpired);
  const [notice, setNotice] = useState<string | null>(null);
  const filters = filtersOf(search);
  // Opening a place changes the address, but not the filters.
  const list = addressOf(filters);
  const shown = useMemo(() => matching(spots ?? NONE, filters), [spots, list]);
  const open = (id: string) => navigate(addressOf(filters, id));
  const opened = search.get('place');
  /** Back to the list as it was left; one opened by a link has none behind it. */
  const close = useCallback(() => {
    if (history.state?.from === '/places') history.back();
    else navigate(list);
  }, [navigate, list]);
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
          <Filters spots={spots} filters={filters} onChange={(next) => navigate(addressOf(next))} />
          <div className="spots">
            <SpotsMap spots={shown} filters={list} onOpen={open} />
            <div className="card list" role="region" aria-label="Places">
              {shown.length === 0 && <p className="muted empty">No places with these filters.</p>}
              {shown.map((s) => (
                <Link key={s.id} className={s.been ? 'r link been' : 'r link'} to={addressOf(filters, s.id)} navigate={navigate}>
                  <SpotSign kind={s.kind} been={s.been} />
                  <div className="t">
                    <b>{s.name}</b>
                    <span>{aboutSpot(s)}</span>
                  </div>
                  <div className="end">
                    {s.been && <Pill tone="ok">been</Pill>} {s.references.length > 0 && linksText(s.references.length)}
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </>
      )}
      {opened !== null && spots !== undefined && (
        <SpotSheet
          key={opened}
          spot={spots.find((s) => s.id === opened)}
          token={token}
          onSessionExpired={onSessionExpired}
          onClose={close}
          onChanged={reload}
          onRemoved={(name) => {
            setNotice(`${name} is removed.`);
            close();
            void reload();
          }}
        />
      )}
    </>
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
