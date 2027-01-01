import { count } from '@tkotosz/adventure-kit/words';
import { useMemo, useState, type ReactNode } from 'react';
import { FilterBar } from '../activities/FilterBar.tsx';
import type { Filters } from '../activities/filters.ts';
import { Link } from '../ui/Link.tsx';
import { ErrorNote, PageHead } from '../ui/parts.tsx';
import { EXPLORE_FILTERS, type Explored, type FilterInput, type Status } from './api.ts';
import { markSentence, MarkSheet } from './MarkSheet.tsx';
import { daysText, dayText, markText } from './places.ts';
import type { useRoutes } from './useRoutes.ts';

/** What the pages of every level share: the filters stay on from one to the other. */
export type LevelProps = {
  token: string;
  onSessionExpired: () => void;
  navigate: (to: string) => void;
  filters: Filters;
  /** The filters as the service takes them, and as a text to tell them apart. */
  filter: FilterInput;
  filterKey: string;
  onFilter: (filters: Filters) => void;
  /** The address of another level with these filters. */
  to: (path: string) => string;
  status: Status | undefined;
  /** Those on the map with these filters. */
  routes: ReturnType<typeof useRoutes>;
};

/** The parts of every level, in their order: the way up, the name, the filters, the numbers, what there is to say of the map, and what is listed. */
export function LevelPage({ up, title, sub, actions, head, foot, isOld = false, error, onRetry, children, filters, onFilter, status, routes, navigate }: LevelProps & {
  up?: { to: string; label: string };
  title: string;
  sub?: string;
  actions?: ReactNode;
  head?: ReactNode;
  foot?: ReactNode;
  /** The numbers are those of the filters before, for a moment. */
  isOld?: boolean;
  error: string | null;
  onRetry?: () => void;
  children?: ReactNode;
}) {
  const sports = useMemo(() => status?.sports.map((s) => s.sport) ?? [], [status]);
  return (
    <>
      {up !== undefined && <Link className="back" to={up.to} navigate={navigate}>‹ {up.label}</Link>}
      <PageHead title={title} sub={sub}>{actions}</PageHead>
      <FilterBar has={EXPLORE_FILTERS} sports={sports} filters={filters} onChange={onFilter} />
      <ErrorNote message={error} onRetry={onRetry} />
      {error === null && head === undefined && children === undefined && <p className="muted">Loading…</p>}
      <div className={isOld ? 'explore old' : 'explore'} aria-busy={isOld}>
        {head}
        {foot}
        <ErrorNote message={routes.error && `The routes: ${routes.error}`} onRetry={() => void routes.reload()} />
        {children}
      </div>
      {status !== undefined && status.problem !== null && <p className="muted explore-problem">Not everything could be read the last time: {status.problem}</p>}
    </>
  );
}

/** A large number and what it counts: `15` `of 20 regions`. */
export type Counted = { number: string; text: string };
export const amount = (n: number, one: string, more: string): Counted => ({ number: count(n), text: n === 1 ? one : more });
export const partOf = (n: number, all: number, one: string, more: string): Counted => ({ number: count(n), text: `of ${count(all)} ${all === 1 ? one : more}` });

/** The numbers: the large ones, and what else there is to say of the place. */
export function Head({ numbers, explored, withDays = false, children }: { numbers: Counted[]; explored?: Explored; withDays?: boolean; children?: ReactNode }) {
  const facts: [string | null, string][] = explored === undefined ? [] : [
    [withDays && explored.dayCount > 0 ? count(explored.dayCount) : null, explored.dayCount === 1 ? 'day' : 'days'],
    [explored.activityCount > 0 ? count(explored.activityCount) : null, explored.activityCount === 1 ? 'activity' : 'activities'],
    [explored.photoCount > 0 ? count(explored.photoCount) : null, explored.photoCount === 1 ? 'photo' : 'photos'],
    [explored.firstDay && dayText(explored.firstDay), 'first'],
    [explored.lastDay && explored.lastDay !== explored.firstDay ? dayText(explored.lastDay) : null, 'last'],
  ];
  const known = facts.filter(([value]) => value !== null);
  const said = explored === undefined ? null : explored.mark !== null ? markSentence(explored.mark) : markText(explored) === null ? null : 'Only marked by you.';
  return (
    <div className="explore-head">
      {numbers.map(({ number, text }) => (
        <p key={text} className="explore-number">
          <b>{number}</b> {text}
        </p>
      ))}
      {known.length > 0 && (
        <div className="stats">
          {known.map(([value, label]) => (
            <div key={label}>
              <b>{value}</b>
              <span>{label}</span>
            </div>
          ))}
        </div>
      )}
      {children}
      {said !== null && <p className="muted">{said}</p>}
    </div>
  );
}

/** A place in a list: where it is, its days, how much of it was explored, and the first visit. */
export function PlaceRow({ place, where = null, parts = [], to, navigate }: { place: Pick<Explored, 'name' | 'visited' | 'dayCount' | 'firstDay' | 'mark'>; where?: string | null; parts?: (string | null)[]; to: string; navigate: (to: string) => void }) {
  const told = [where, place.dayCount > 0 ? daysText(place.dayCount) : null, ...parts, markText(place)].filter((part) => part !== null);
  return (
    <Link className="r link" to={to} navigate={navigate}>
      <div className="t">
        <b>{place.name}</b>
        {told.length > 0 && <span>{told.join(' · ')}</span>}
      </div>
      {place.firstDay !== null && <div className="end">first {dayText(place.firstDay)}</div>}
    </Link>
  );
}

const nameList = new Intl.ListFormat('en', { type: 'conjunction' });

/** That a page has no towns yet of some countries, or no regions. */
export function StillReading({ what = 'towns', countries }: { what?: 'towns' | 'regions'; countries: string[] }) {
  if (countries.length === 0) return null;
  return (
    <p className="page-note">
      Still reading the {what} of {nameList.format(countries)}.
    </p>
  );
}

/** What the owner says of the place by hand, in a sheet. */
export function MarkButton({ place, explored, token, onSessionExpired, onDone }: { place: string; explored: Explored; token: string; onSessionExpired: () => void; onDone: () => void }) {
  const [isOpen, setIsOpen] = useState(false);
  return (
    <>
      <button className="btn" onClick={() => setIsOpen(true)}>
        {explored.mark === null ? 'Mark by hand' : 'Change my mark'}
      </button>
      {isOpen && (
        <MarkSheet
          place={place}
          name={explored.name}
          mark={explored.mark}
          token={token}
          onSessionExpired={onSessionExpired}
          onClose={() => setIsOpen(false)}
          onDone={() => {
            setIsOpen(false);
            onDone();
          }}
        />
      )}
    </>
  );
}
