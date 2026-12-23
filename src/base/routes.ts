import type { RoomKey, TowerData } from './demo.ts';
import { $, byId } from './dom.ts';
import { accessPath, archivePath, CORE, notificationPath, PORTS, type Point } from './layout.ts';
import { coral, gold, lilac, night, path, teal } from './svg.ts';
import type { Tower } from './tower.ts';

type Kind = 'Credentials' | 'Events' | 'Access' | 'Planned';
/** One way through the tower. Each step is also a place to jump to: a room, or a mast (`ext-…`). */
type Route = { kind: Kind; description: string; steps: string[] };

/** The representative links between the services: who uses whose key, and who hears what. */
function routesOf(data: TowerData): Route[] {
  const routes: Route[] = [];
  const link = (kind: Kind, description: string, ...steps: string[]) => routes.push({ kind, description, steps });
  const event = (from: RoomKey, to: RoomKey, description: string) => link('Events', description, from, 'core', to);

  for (const provider of data.outside)
    for (const room of provider.for) link('Credentials', provider.name + ' access', 'ext-' + provider.key, 'connections', room);
  event('files', 'bills', 'File created or moved');
  event('connections', 'mail', 'Gmail access granted');
  event('brain', 'search', 'Memory indexed');
  event('search', 'brain', 'Reindex requested');
  for (const room of ['activities', 'bills', 'files', 'inventory', 'library', 'cinema', 'gaming', 'anime'] as const)
    event(room, 'search', 'Search index update');
  for (const room of ['bills', 'inventory', 'connections', 'sync', 'automations'] as const) event(room, 'notifier', 'Notification requested');
  for (const room of ['mail', 'sync', 'brain'] as const) event(room, 'automations', 'Check event against rules');
  link('Access', 'Archive mail directly', 'automations', 'mail');
  link('Access', 'Agent tools', 'agents', 'brain');
  link('Access', 'Owner access', 'admin', 'brain');
  link('Access', 'Home layout', 'admin', 'preferences');
  link('Access', 'Morning edition', 'sync', 'morning');
  link('Access', 'Shared file', 'shares', 'files');
  for (const room of [
    'activities',
    'mail',
    'library',
    'cinema',
    'gaming',
    'anime',
    'inventory',
    'bills',
    'sync',
    'morning',
    'automations',
    'files',
    'journal',
  ]) {
    link('Planned', 'Linked memories', room, 'brain');
  }
  return routes;
}

const line = (points: Point[]) => 'M' + points.map((p) => p.join(' ')).join('L');
const drawn = (id: string) => byId(id).querySelector('path')!.getAttribute('d')!;

/** The map of who talks to whom, and the tracing of one route through the building. */
export function routeMap(tower: Tower) {
  const { data } = tower;
  const routes = routesOf(data);
  const root = $<HTMLElement>('#base');
  const steps = $<HTMLElement>('#steps');
  const nameOf = (step: string) => (step.startsWith('ext-') ? data.outside.find((o) => 'ext-' + o.key === step)!.name : data.rooms[step as RoomKey].name);

  /** The routes through a room or mast, or all of them, folded by kind. */
  function list(step?: string): string {
    const relevant = routes.filter((route) => step === undefined || route.steps.includes(step));
    return (['Credentials', 'Events', 'Access', 'Planned'] as const)
      .map((kind) => {
        const group = relevant.filter((route) => route.kind === kind);
        if (!group.length) return '';
        const rows = group
          .map(
            (route) => `<button class="route" data-route="${routes.indexOf(route)}">
        ${route.steps.map(nameOf).join(' → ')}<small>${route.description}</small></button>`,
          )
          .join('');
        return `<details ${step !== undefined && group.length < 5 ? 'open' : ''}><summary>${kind} · ${group.length}</summary>${rows}</details>`;
      })
      .join('');
  }
  const mapHtml = () => `<h2 id="detail-title">Module map</h2>
    <p>Choose a route, then tap each stop below the tower to follow it.</p>
    <p>Gold lines carry credentials. Silver wires carry events. Dashed links show a possible future for the Brain lab.</p>
    ${list()}
    <h4>Other modules</h4>
    <p>Backups copies the databases to R2. Schemas checks API changes at deploy time and has no room of its own.</p>
    <p>Morning is a page of the admin app. The map shows selected links from the running hub, with simulated activity.</p>`;

  function clear() {
    $('#trace').replaceChildren();
    document.querySelectorAll('.traced').forEach((el) => el.classList.remove('traced'));
    steps.hidden = true;
    $<HTMLElement>('#event').hidden = false;
    root.classList.remove('tracing');
  }
  function visit(step: string) {
    const el = byId('room-' + step);
    el.scrollIntoView({ block: 'center', behavior: tower.reduced ? 'instant' : 'smooth' });
    el.focus({ preventScroll: true });
  }
  function trace(index: number) {
    const { kind, steps: stops } = routes[index];
    tower.closeDialog();
    clear();
    root.classList.add('tracing');
    for (const stop of stops) byId('room-' + stop).classList.add('traced');
    const from = stops[0],
      to = stops.at(-1)!;
    let d: string,
      air = '';
    if (kind === 'Credentials') {
      d = drawn('lead-' + from.slice(4)) + ' ' + drawn('feed-' + to);
    } else {
      const start = from === 'automations' && kind === 'Events' ? notificationPath : PORTS[from as RoomKey];
      const end = PORTS[to as RoomKey];
      if (kind === 'Events') {
        d = line(start.slice(0, -1)) + line(end.slice(0, -1));
        air = path(line([start.at(-2)!, CORE, end.at(-2)!]), 'none', teal, 1.6, 'stroke-dasharray="1 4"');
      } else d = line(from === 'automations' && to === 'mail' ? archivePath() : accessPath(start[0], end[0]));
    }
    const color = { Credentials: gold, Events: teal, Access: lilac, Planned: coral }[kind];
    const dashes = kind === 'Planned' ? 'stroke-dasharray="4 4"' : '';
    $('#trace').innerHTML = path(d, 'none', night, 4, dashes) + path(d, 'none', color, 2, dashes) + air;
    $<HTMLElement>('#event').hidden = true;
    steps.hidden = false;
    steps.innerHTML =
      stops.map((stop) => `<button data-stop="${stop}">${nameOf(stop)}</button>`).join(' → ') + '<button id="end-route" aria-label="Clear route">×</button>';
    visit(from);
  }
  steps.addEventListener(
    'click',
    (event) => {
      const button = (event.target as Element).closest<HTMLElement>('button');
      if (button?.id === 'end-route') clear();
      else if (button?.dataset.stop) visit(button.dataset.stop);
    },
    { signal: tower.closing },
  );
  return { list, mapHtml, clear, trace };
}
