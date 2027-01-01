import { when } from '@tkotosz/adventure-kit/words';
import { queueDetails } from './broker.ts';
import { type Entry, examples, type ExampleKind, type HubEvent, type MindKey, type RoomKey, STATES } from './data.ts';
import { $ } from './dom.ts';
import { entryHtml } from './entries.ts';
import { isRoutine, mindOf } from './events.ts';
import { issuesOf } from './health.ts';
import type { JournalFilter } from './hub.ts';
import { type Login, serviceName, stateOf } from './outside.ts';
import { READINGS } from './parts.ts';
import type { Replays, RoomDefinition, RoomDrive } from './room.ts';
import type { routeMap } from './routes.ts';
import { escaped } from './svg.ts';
import { syncFlights } from './sync.ts';
import type { Parts, Tower } from './tower.ts';
import { BOOKKEEPING } from '../journal/api.ts';

const HEADING = 'id="detail-title"';
/** The journal's entries in a room's details. */
const ENTRIES = 6;

/** A button for each thing that can be acted out in a room; `where` says in which. */
function buttons(where: string, { note, heading, choices }: Replays): string {
  const list = Object.entries(choices).map(([value, label]) => `<button class="open" data-play="${where}" data-value="${value}">${label}</button>`);
  return `<details><summary>Replays · simulated</summary>${note ? `<p>${note}</p>` : ''}${heading ? `<p>${heading}</p>` : ''}<div class="rule-demo">${list.join('')}</div></details>`;
}

/** What opens on a tap: a room, a mind, a mast, the journal, the map and what needs attention. */
export function dialogs(
  tower: Tower,
  parts: Parts,
  arrangement: RoomDefinition[],
  rooms: Map<RoomKey, RoomDrive>,
  routes: ReturnType<typeof routeMap>,
  openPage: (address: string) => void,
) {
  const { data, reduced, hub } = tower;
  const { coreDown, automationsDown } = data;
  const dialog = $<HTMLDialogElement>('#dialog');
  const body = $<HTMLElement>('#dialog-body');
  const listen = <K extends keyof HTMLElementEventMap>(el: HTMLElement, type: K, handle: (event: HTMLElementEventMap[K]) => void) =>
    el.addEventListener(type, handle, { signal: tower.closing });

  /** Counts what was opened: an answer for one that is not open any more is dropped. */
  let opened = 0;
  /** The room, or the mind in it, whose details are open. */
  let current: { key: RoomKey; mind?: MindKey } | null = null;
  /** What the parts of the open details show that may change. */
  const shown = new Map<string, string>();
  function open(html: string, room: typeof current = null) {
    opened++;
    current = room;
    shown.clear();
    body.innerHTML = html;
    if (!dialog.open) dialog.showModal();
    dialog.scrollTop = 0;
  }
  listen(dialog, 'close', () => {
    opened++;
    current = null;
  });
  const pageButton = (label: string, page: string) => `<button class="open" data-page="${escaped(page)}">${label}</button>`;
  /** Puts what is asked for into a part of the open details once it is there. */
  function fill(id: string, asked: Promise<string>, failure: string) {
    const mine = opened;
    const put = (html: string) => {
      if (mine === opened) $<HTMLElement>('#' + id).innerHTML = html;
    };
    asked.then(put, () => put(failure));
  }

  /** What can be acted out in the parts of the building, and how. All of it is simulated. */
  const tryRule: RoomDrive = {
    replays: () => (coreDown || automationsDown ? null : { choices: { ...(data.known.automations ? { last: 'The last real run' } : {}), ...examples } }),
    replay: (value) => void (value === 'last' ? tower.runAgain() : tower.rule(value as ExampleKind)),
  };
  const signIn = (from: 'admin' | 'agents'): RoomDrive => ({
    replays: () => ({ choices: { [from]: 'Sign in' } }),
    replay: () => parts.signIn(from),
  });
  const acts: Record<RoomKey, RoomDrive | undefined> = {
    admin: signIn('admin'),
    agents: signIn('agents'),
    core: tryRule,
    automations: tryRule,
    notifier: { replays: () => (coreDown ? null : { choices: { ring: 'Ring the bell' } }), replay: parts.notifier.replay },
    sync: {
      replays: () => (coreDown ? null : { choices: Object.fromEntries(Object.entries(syncFlights).filter(([id]) => !reduced || id !== 'pass')) }),
      replay: parts.sync.replay,
    },
    files: { replays: () => ({ choices: { store: 'Store a file' } }), replay: () => parts.basement.act('files.file.created') },
    shares: { replays: () => ({ choices: { share: 'Print a ticket' } }), replay: () => parts.basement.act('shares.share.created') },
    search: { replays: () => ({ choices: { index: 'Look around' } }), replay: () => parts.basement.act('search.searchDocument.updated') },
  };
  const driveOf = (key: RoomKey) => rooms.get(key) ?? acts[key];
  function replays(key: RoomKey): string {
    const offered = driveOf(key)?.replays?.();
    return offered ? buttons(key, offered) : '';
  }

  /** Which of the journal's entries are about a room or a mind, and how to ask for them. */
  function entriesOf(key: RoomKey, mind?: MindKey): { filter: JournalFilter; first: number; isAbout: (entry: HubEvent) => boolean; page: string } {
    const isAbout = arrangement.find((room) => room.key === key)?.isAbout;
    const service = data.rooms[key].service ?? key;
    const page = `/journal?service=${encodeURIComponent(service)}`;
    const filter = { sources: [service], exceptTypes: BOOKKEEPING };
    if (mind !== undefined)
      return { filter: { types: ['brain.memory.*'] }, first: 60, isAbout: ({ subject }) => mindOf(subject) === mind, page: '/journal?service=brain' };
    if (key === 'admin')
      return { filter: { actors: ['owner'], exceptTypes: BOOKKEEPING }, first: ENTRIES, isAbout: ({ actor }) => actor === 'owner', page: '/journal?by=owner' };
    if (key === 'core' || key === 'journal') return { filter: { exceptTypes: BOOKKEEPING }, first: ENTRIES, isAbout: () => true, page: '/journal' };
    // A room that is only a part of its service has to look at more of them.
    return { filter, first: isAbout === undefined ? ENTRIES : 30, isAbout: isAbout ?? (({ from }) => from === key), page };
  }
  const list = (entries: Entry[]) => entries.map(entryHtml).join('') || '<p>Nothing lately.</p>';
  /** The latest of them: those of the journal, and what the tower has seen since. */
  function journalOf(key: RoomKey, mind?: MindKey): string {
    if (!hub.has('journalEvents')) return '';
    const { filter, first, isAbout, page } = entriesOf(key, mind);
    const seen = tower.journal.filter((entry) => !(entry.routine ?? isRoutine(entry.type)) && isAbout(entry)).toReversed();
    const entries = async () => {
      const asked = (await hub.entries(filter, first)).filter(isAbout);
      const same = (entry: Entry) => [entry.at, entry.type, entry.subject].join(' ');
      const known = new Set(asked.map(same));
      const all = [...seen.filter((entry) => !known.has(same(entry))), ...asked].sort((a, b) => (b.at ?? '').localeCompare(a.at ?? ''));
      return list(all.slice(0, ENTRIES));
    };
    const failure = seen.length > 0 ? list(seen.slice(0, ENTRIES)) : '<p>The journal does not answer.</p>';
    queueMicrotask(() => fill('recent', entries(), failure));
    return `<h4>Journal</h4><div id="recent">${seen.length > 0 ? list(seen.slice(0, ENTRIES)) : '<p>Asking…</p>'}</div>${pageButton('All of it in the Journal', page)}`;
  }

  /** What a room has learned from the hub. */
  function detailsOf(key: RoomKey): string {
    if (key === 'core') return queueDetails(data);
    const reading = READINGS[key];
    const known = data.known[key];
    if (reading === undefined) return '';
    if (!reading.needs.every(hub.has)) return '<p>The service behind it is not running.</p>';
    if (known === undefined) return '<p>Asking the hub…</p>';
    return known === null ? '<p>The hub does not answer this right now.</p>' : reading.details(known);
  }
  function more(key: RoomKey): string {
    const reading = READINGS[key];
    if (reading?.more === undefined || !reading.needs.every(hub.has)) return '';
    queueMicrotask(() => fill('more', reading.more!(hub.ask), ''));
    return '<div id="more"></div>';
  }

  /** How a room is right now, and the line of its sign. */
  function stateOfRoom(key: RoomKey, mind?: MindKey): string {
    const room = data.rooms[key];
    const count = mind === undefined ? null : data.minds[mind].count;
    const summary = mind === undefined ? escaped(room.sign) : count === null ? '' : `${count} memories`;
    return (
      `<p class="state"><span class="dot ${room.lamp}"></span><span>${room.why ?? STATES[room.lamp]}</span></p>` + (summary ? `<p><b>${summary}</b></p>` : '')
    );
  }
  function openRoom(key: RoomKey, mind?: MindKey) {
    const room = data.rooms[key];
    const title = mind === undefined ? room.name : mind === 'owner' ? 'Your mind' : `${data.minds[mind].name}’s mind`;
    // A mind has its own page: the brain's, with that mind chosen.
    const page = mind === undefined ? room.page : mind === 'owner' ? '/brain/memories' : `/brain/memories?mind=${mind}`;
    const isLeftOut = !tower.has(key) && room.page !== undefined && !arrangement.some((one) => one.key === key);
    const how = stateOfRoom(key, mind),
      known = mind === undefined ? detailsOf(key) : '';
    open(
      `<h2 ${HEADING}>${title}</h2>` +
        `<div id="how">${how}</div>` +
        (page ? pageButton(`Open ${title}`, page) : '') +
        (isLeftOut ? '<p>This room is not in the tower. The pencil at the top adds it.</p>' : '') +
        (mind === undefined ? `<div id="known">${known}</div>${more(key)}` : '') +
        journalOf(key, mind) +
        `<p class="about">${mind ? data.rooms.brain.name : room.about}</p>` +
        (mind ? '' : replays(key)) +
        routes.list(key),
      { key, mind },
    );
    shown.set('how', how).set('known', known);
  }
  /** Something new is known: the details show it when they are open. What has not changed is left alone, so nothing loses its focus. */
  function refresh() {
    if (current === null || !dialog.open) return;
    const { key, mind } = current;
    const put = (id: string, html: string) => {
      const part = document.getElementById(id);
      if (part === null || shown.get(id) === html) return;
      shown.set(id, html);
      part.innerHTML = html;
    };
    put('how', stateOfRoom(key, mind));
    if (mind === undefined) put('known', detailsOf(key));
  }

  function openOutside(key: string) {
    const outside = data.outside.find((o) => o.key === key);
    if (outside === undefined) return; // it has left the roof
    const users = outside.for.map((user) => serviceName(user, data.rooms)).join(', ');
    const facts = ({ lastUsedAt, expiresAt }: Login) =>
      [
        `Last used: ${lastUsedAt === null ? 'never' : when(lastUsedAt)}`,
        expiresAt === null ? '' : `Expires: ${new Date(expiresAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}`,
      ]
        .filter(Boolean)
        .join(' · ');
    const { logins } = outside;
    const known =
      logins.length === 1
        ? `<p>${facts(logins[0])}</p>`
        : logins
            .map(
              (login) =>
                `<div class="login"><span class="dot ${login.lamp}"></span><span><b>${login.name}</b><br>${login.why ?? stateOf(login)}<br><small>${facts(login)}</small></span></div>`,
            )
            .join('');
    open(
      `<h2 ${HEADING}>${outside.name}</h2>` +
        `<p class="state"><span class="dot ${outside.lamp}"></span>${outside.why ?? stateOf(outside)}</p>` +
        (users ? `<p>Used by: <b>${users}</b></p>` : '') +
        known +
        routes.list('ext-' + key) +
        pageButton({ ok: 'Open Connections', unknown: 'Open Connections', off: 'Connect', warn: 'Fix it', fail: 'Fix it' }[outside.lamp], '/connections'),
    );
  }
  function openJournal() {
    const entries = tower.journal.toReversed();
    open(
      `<h2 ${HEADING}>Log</h2><p>What the tower has seen, newest first. The Journal keeps everything for 30 days.</p>` +
        pageButton('Open Journal', '/journal') +
        (entries.map(entryHtml).join('') || '<p>Nothing yet.</p>'),
    );
  }
  /** Opens what a room or mast on the drawing stands for. */
  function openPart(part: Element, mind?: MindKey) {
    const { ext, key } = (part as SVGElement).dataset;
    if (ext) openOutside(ext);
    else openRoom(key!, mind);
  }

  /** What the hub did not say. Without it, no issues would be a claim. */
  const unknown = () => [
    ...(data.services === null ? ['The hub has not said how its services are.'] : []),
    ...(data.outside.some(({ lamp }) => lamp === 'unknown') ? ['The hub has not said how the connections are.'] : []),
  ];
  const issues = () => issuesOf(data, READINGS, tower.has);
  function refreshIssues() {
    const count = issues().length;
    $<HTMLElement>('#issues').textContent = count === 1 ? '1 issue' : `${count === 0 && unknown().length > 0 ? '?' : count} issues`;
  }

  listen(body, 'click', (event) => {
    const button = (event.target as Element).closest<HTMLElement>('button');
    if (button === null) return;
    const { page, play: name, value, route, issue } = button.dataset;
    if (page) openPage(page);
    else if (name) driveOf(name)?.replay?.(value ?? '');
    else if (route) routes.trace(route);
    else if (issue) {
      const part = document.getElementById('room-' + issue) as Element as SVGGraphicsElement | null;
      if (part === null) return openRoom(issue);
      dialog.close();
      part.scrollIntoView({ block: 'center' });
      part.focus({ preventScroll: true });
      openPart(part);
    }
  });
  listen(dialog, 'click', (event) => {
    if (event.target === dialog) dialog.close();
  });
  listen($<HTMLElement>('#close'), 'click', () => dialog.close());
  listen($<HTMLElement>('#log'), 'click', openJournal);
  listen($<HTMLElement>('#event'), 'click', openJournal);
  listen($<HTMLElement>('#map'), 'click', () => open(routes.mapHtml()));
  listen($<HTMLElement>('#issues'), 'click', () => {
    const all = issues();
    open(
      `<h2 ${HEADING}>Needs attention</h2>` +
        all
          .map(
            ({ key, name, lamp, why }) =>
              `<button class="issue" data-issue="${escaped(key)}"><span class="dot ${lamp}"></span><span><b>${name}</b><br>${why ?? STATES[lamp]}</span></button>`,
          )
          .join('') +
        unknown()
          .map((text) => `<p>${text}</p>`)
          .join('') +
        (all.length + unknown().length === 0 ? '<p>Nothing right now.</p>' : ''),
    );
  });
  refreshIssues();
  return { openPart, refreshIssues, refresh };
}
