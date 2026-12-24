import { useCallback, useEffect, useMemo, useState } from 'react';
import type { PageProps } from '../shell/Shell.tsx';
import { count, sportName } from '../ui/format.ts';
import { MapBox, type LoadMap } from '../ui/MapBox.tsx';
import { Back, Chips, ErrorNote, PageHead, Pill } from '../ui/parts.tsx';
import { useApi } from '../useApi.ts';
import { countryName, inOrder, loadBorders, loadTown, loadTowns, newPerYear, townPath, yearOf, type Borders, type OpenedTown, type Order, type Ring, type Town, type Towns, type VisitedTown } from './api.ts';

const ORDERS: { value: Order; label: string }[] = [
  { value: 'newest', label: 'Newest' },
  { value: 'visits', label: 'Most visited' },
  { value: 'name', label: 'By name' },
];

const date = (moment: string) => new Date(moment).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
const times = (n: number) => (n === 1 ? '1 visit' : `${count(n)} visits`);

/** Towns: the list, or an opened one (`?town=<id>`). */
export function TownsPage(props: PageProps) {
  const id = props.search.get('town');
  return id === null ? <EveryTown {...props} /> : <OneTown key={id} id={id} {...props} />;
}

/**
 * The collected towns and villages, those an activity came near the center of, filled with color on a map
 * and as a list (`?order=`, `?year=`: the ones new in it). Those whose border was only crossed are pale:
 * still to visit.
 */
function EveryTown({ token, search, navigate, onSessionExpired }: PageProps) {
  const { error, run } = useApi(onSessionExpired);
  const [loaded, setLoaded] = useState<Towns | null>(null);
  const [onMap, setOnMap] = useState<{ borders: Borders; counties: Ring[] } | null>(null);
  const load = useCallback(
    () =>
      run(async () => {
        await Promise.all([loadTowns(token).then(setLoaded), loadBorders(token).then(setOnMap)]);
      }),
    [run, token],
  );
  useEffect(() => void load(), [load]);

  const order = ORDERS.find((o) => o.value === search.get('order'))?.value ?? 'newest';
  const year = /^\d{4}$/.test(search.get('year') ?? '') ? Number(search.get('year')) : null;
  const all = loaded?.towns;
  // Apart from the order: a new order would draw the map again.
  const chosen = useMemo(() => (all === undefined ? [] : year === null ? all : all.filter((t) => yearOf(t) === year)), [all, year]);
  const shown = useMemo(() => inOrder(chosen, order), [chosen, order]);
  const passed = year === null ? loaded?.passedTowns : undefined;
  const open = useCallback((id: string) => navigate(townPath(id)), [navigate]);

  const show = (next: { order?: Order; year?: number | null }) => {
    const wanted = { order, year, ...next };
    const query = new URLSearchParams();
    if (wanted.order !== 'newest') query.set('order', wanted.order);
    if (wanted.year !== null) query.set('year', String(wanted.year));
    navigate(query.size === 0 ? '/towns' : `/towns?${query}`);
  };
  const years = newPerYear(all ?? []);

  return (
    <>
      <PageHead title="Towns" sub={all === undefined ? undefined : perCountry(all)} />
      <ErrorNote message={error} onRetry={() => void load()} />
      {loaded !== null && all !== undefined && (
        <>
          {loaded.townsStatus.countries.length === 0 && (
            <p className="page-note">No towns are known yet: they come from OpenStreetMap for the countries in the server's settings, within an hour or two.</p>
          )}
          {years.length > 1 && (
            <Chips
              label="New in"
              value={year}
              choices={[{ value: null, label: 'All' }, ...years.map((y) => ({ value: y.year, label: `${y.year} · ${y.count} new` }))]}
              onChange={(value) => show({ year: value })}
            />
          )}
          {chosen.length + (passed?.length ?? 0) > 0 && <TownsMap towns={chosen} passed={passed} borders={onMap?.borders ?? null} counties={onMap?.counties} onOpen={open} height={360} />}
          {passed !== undefined && passed.length > 0 && <StillToVisit towns={passed} open={open} />}
          {all.length > 0 && <Chips label="Order" value={order} choices={ORDERS} onChange={(value) => show({ order: value })} />}
          <div className="card list" role="region" aria-label="Every town">
            {shown.length === 0 && <p className="muted empty">No towns{year === null ? ' yet' : ` new in ${year}`}.</p>}
            {shown.map((t) => (
              <a
                key={t.id}
                className="r link"
                href={townPath(t.id)}
                onClick={(e) => {
                  e.preventDefault();
                  open(t.id);
                }}
              >
                <div className="t">
                  <b>{t.name}</b>
                  <span>{`${countryName(t.country)} · ${times(t.visitCount)}`}</span>
                </div>
                <div className="end">{date(t.firstVisitAt)}</div>
              </a>
            ))}
          </div>
          <Credit />
        </>
      )}
    </>
  );
}

/** `120 towns and villages: 90 in Hungary, 30 in Finland`. */
function perCountry(towns: VisitedTown[]): string {
  const counts = new Map<string, number>();
  for (const t of towns) counts.set(t.country, (counts.get(t.country) ?? 0) + 1);
  const total = towns.length === 1 ? '1 town or village' : `${count(towns.length)} towns and villages`;
  if (counts.size < 2) return total;
  return `${total}: ${[...counts].sort((a, b) => b[1] - a[1]).map(([country, n]) => `${count(n)} in ${countryName(country)}`).join(', ')}`;
}

/** The towns whose border was crossed, but whose center no activity came near: the pale ones on the map. */
function StillToVisit({ towns, open }: { towns: Town[]; open: (id: string) => void }) {
  const byName = useMemo(() => [...towns].sort((a, b) => a.name.localeCompare(b.name, 'hu')), [towns]);
  return (
    <details className="card still-to-visit">
      <summary>
        <i aria-hidden="true" /> {count(towns.length)} still to visit <span className="muted">· you only crossed their border</span>
      </summary>
      <div className="pills">
        {byName.map((t) => (
          <a
            key={t.id}
            className="pill plain"
            href={townPath(t.id)}
            onClick={(e) => {
              e.preventDefault();
              open(t.id);
            }}
          >
            {t.name}
          </a>
        ))}
      </div>
    </details>
  );
}

/** An opened town with its visits: asked for alone, as the visits of every town take seconds. */
function OneTown({ id, token, navigate, onSessionExpired }: PageProps & { id: string }) {
  const { error, run } = useApi(onSessionExpired);
  const [opened, setOpened] = useState<{ town: OpenedTown; borders: Borders } | null | undefined>(undefined);
  const load = useCallback(() => run(async () => setOpened(await loadTown(token, id))), [run, token, id]);
  useEffect(() => void load(), [load]);
  return (
    <>
      <Back to="/towns" label="Towns" navigate={navigate} />
      <ErrorNote message={error} onRetry={() => void load()} />
      {opened === null && <p className="error" role="alert">Not a town you were in.</p>}
      {opened && <TownWithVisits {...opened} navigate={navigate} />}
    </>
  );
}

function TownWithVisits({ town, borders, navigate }: { town: OpenedTown; borders: Borders; navigate: (to: string) => void }) {
  const alone = useMemo(() => (town.isCollected ? { towns: [town] } : { towns: [], passed: [town] }), [town]);
  const stay = useCallback(() => {}, []);
  return (
    <>
      <PageHead title={town.name} sub={`${countryName(town.country)} · ${town.isCollected ? times(town.visitCount) : 'still to visit'}`} />
      {!town.isCollected && <p className="page-note">You crossed its border, but never came within a kilometer of its center.</p>}
      <TownsMap {...alone} borders={borders} onOpen={stay} height={260} />
      <div className="card list" role="region" aria-label={town.isCollected ? 'Visits' : 'Activities that crossed its border'}>
        {town.visits.map((v) => {
          const to = `/activities?activity=${encodeURIComponent(v.activity.id)}`;
          return (
            <a
              key={v.activity.id}
              className="r link"
              href={to}
              onClick={(e) => {
                e.preventDefault();
                navigate(to);
              }}
            >
              <div className="t">
                <b>{v.activity.name}</b>
                <span>
                  {sportName(v.activity.sport)} {town.isCollected && v.isFirst && <Pill tone="ok">first time</Pill>}
                </span>
              </div>
              <div className="end">{date(v.enteredAt)}</div>
            </a>
          );
        })}
      </div>
      <p>
        <a href={`https://www.openstreetmap.org/${town.id}`} target="_blank" rel="noreferrer">
          On OpenStreetMap ↗
        </a>
      </p>
      <Credit />
    </>
  );
}

const NO_COUNTIES: Ring[] = [];
const NO_TOWNS: Town[] = [];

/** The towns filled with color, the passed ones pale, with the lines of the counties; an empty box of the same height until their borders are there. */
function TownsMap({ towns, passed = NO_TOWNS, borders, counties = NO_COUNTIES, onOpen, height }: { towns: Town[]; passed?: Town[]; borders: Borders | null; counties?: Ring[]; onOpen: (id: string) => void; height: number }) {
  const areas = useMemo(() => {
    const drawn = (those: Town[], isPale: boolean) => those.flatMap(({ id, name }) => {
      const polygons = borders?.get(id) ?? [];
      return polygons.length === 0 ? [] : [{ id, name, polygons, isPale }];
    });
    // the pale ones first, so that a collected neighbor's border is drawn over theirs
    return [...drawn(passed, true), ...drawn(towns, false)];
  }, [towns, passed, borders]);
  const load = useCallback<LoadMap>(
    async () => {
      const { showTowns } = await import('../activities/trackMap.ts');
      return (container, onFailed) => showTowns(container, areas, counties, onOpen, onFailed);
    },
    [areas, counties, onOpen],
  );
  if (areas.length === 0) return <div className="track-map" style={{ height }} aria-hidden="true" />;
  return <MapBox load={load} height={height} label="Map of the towns" fallback={<p className="muted">The map can't be shown now.</p>} />;
}

function Credit() {
  return (
    <p className="muted credit">
      Towns: ©{' '}
      <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">
        OpenStreetMap contributors
      </a>
    </p>
  );
}
