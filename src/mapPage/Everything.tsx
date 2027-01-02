import type { Focus } from '@tkotosz/adventure-kit/map';
import { count } from '@tkotosz/adventure-kit/words';
import { useMemo, useState, type ReactNode } from 'react';
import { isVirtual, NO_FILTERS } from '../activities/filters.ts';
import { hasRoute } from '../activities/overview.ts';
import { cornersOf, countryPath, dayText, inOrder, townPath, townsAddress, whereText, WORLD_PATH } from '../explore/places.ts';
import type { PageProps } from '../shell/Shell.tsx';
import { SiteMap } from '../site/SiteMap.tsx';
import { IDEAS, spotPath } from '../ideas/spots.ts';
import { summitPath } from '../summits/api.ts';
import { Link } from '../ui/Link.tsx';
import { MAP_PATHS } from './addresses.ts';
import { Collections } from './Collections.tsx';
import { find, type Found } from './find.ts';
import { useMapContext, useOnMap } from './onMap.ts';

const OWN = {};
const NEWEST = 5;

/** Everything (`/map`): how much there is of each, what is new, and all of it by name. The map starts at the country with the most days. */
export function Everything({ token, navigate, onSessionExpired }: PageProps) {
  const { around } = useMapContext();
  const { countries, towns, activities, summits, spots, layers } = around;
  const [words, setWords] = useState('');
  const found = useMemo(() => find({ countries, towns, summits, spots, activities }, words), [countries, towns, summits, spots, activities, words]);

  const areas = layers.places?.countries?.areas;
  const focus = useMemo<Focus | null>(() => {
    const home = countries?.toSorted((a, b) => b.dayCount - a.dayCount)[0]?.code;
    const area = areas?.find((a) => a.id === home);
    return area === undefined ? null : { key: 'everything', points: cornersOf([area]) };
  }, [countries, areas]);
  useOnMap(OWN, focus);

  const newTowns = useMemo(() => inOrder(towns?.filter((t) => t.visited && t.firstDay !== null) ?? [], 'newest').slice(0, NEWEST), [towns]);
  const newSummits = useMemo(() => summits?.toSorted((a, b) => b.firstDay.localeCompare(a.firstDay)).slice(0, NEWEST) ?? [], [summits]);
  const numbers: [string, number | undefined, string][] = [
    ['countries', countries?.length, WORLD_PATH],
    ['towns', towns?.filter((t) => t.visited).length, townsAddress(NO_FILTERS)],
    ['summits', summits?.length, MAP_PATHS.summits],
    ['routes', activities?.filter((a) => hasRoute(a) && !isVirtual(a.sport)).length, MAP_PATHS.routes],
    ['ideas', spots?.filter((s) => !s.been).length, IDEAS],
  ];

  return (
    <div className="everything">
      <h1 className="unseen">Map</h1>
      <input type="search" aria-label="Find on the map" placeholder="Find a place, a summit, an activity" value={words} onChange={(e) => setWords(e.target.value)} />
      {found !== null ? (
        <>
          <Names label="Countries" all={found.countries} to={countryPath} navigate={navigate} />
          <Names label="Towns" all={found.towns} to={townPath} navigate={navigate} />
          <Names label="Summits" all={found.summits} to={summitPath} navigate={navigate} />
          <Names label="Ideas" all={found.spots} to={spotPath} navigate={navigate} />
          <Names label="Activities" all={found.activities} to={(id) => `/activities?activity=${encodeURIComponent(id)}`} navigate={navigate} />
          {Object.values(found).every((all) => all.length === 0) && <p className="muted empty">Nothing on the map has this in its name.</p>}
        </>
      ) : (
        <>
          <div className="map-numbers">
            {numbers.filter(([, n]) => n !== undefined).map(([what, n, to]) => (
              <Link key={what} className="map-number" to={to} navigate={navigate}>
                <b>{count(n ?? 0)}</b>
                <span>{what}</span>
              </Link>
            ))}
          </div>
          <List label="Newest towns" isEmpty={newTowns.length === 0}>
            {newTowns.map((t) => (
              <Line key={t.id} name={t.name} about={whereText(t)} end={dayText(t.firstDay ?? '')} to={townPath(t.id)} navigate={navigate} />
            ))}
          </List>
          <List label="Newest summits" isEmpty={newSummits.length === 0}>
            {newSummits.map((s) => (
              <Line key={s.id} name={s.name} about={s.elevationMeters === null ? undefined : `${count(s.elevationMeters)} m`} end={dayText(s.firstDay)} to={summitPath(s.id)} navigate={navigate} />
            ))}
          </List>
          <Collections token={token} navigate={navigate} onSessionExpired={onSessionExpired} />
          <SiteMap token={token} onSessionExpired={onSessionExpired} />
        </>
      )}
    </div>
  );
}

function List({ label, isEmpty, children }: { label: string; isEmpty: boolean; children: ReactNode }) {
  if (isEmpty) return null;
  return (
    <>
      <h3>{label}</h3>
      <div className="card list" role="region" aria-label={label}>
        {children}
      </div>
    </>
  );
}

function Names({ label, all, to, navigate }: { label: string; all: Found[]; to: (id: string) => string; navigate: (to: string) => void }) {
  return (
    <List label={label} isEmpty={all.length === 0}>
      {all.map((one) => (
        <Line key={one.id} name={one.name} to={to(one.id)} navigate={navigate} />
      ))}
    </List>
  );
}

function Line({ name, about, end, to, navigate }: { name: string; about?: string; end?: string; to: string; navigate: (to: string) => void }) {
  return (
    <Link className="r link" to={to} navigate={navigate}>
      <div className="t">
        <b>{name}</b>
        {about !== undefined && <span>{about}</span>}
      </div>
      {end !== undefined && <div className="end">{end}</div>}
    </Link>
  );
}
