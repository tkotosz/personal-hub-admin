import { when } from '../ui/format.ts';
import { queueDetails } from './broker.ts';
import { examples, STATES, type ExampleKind, type MindKey, type RoomKey } from './demo.ts';
import { $ } from './dom.ts';
import { entryHtml } from './journal.ts';
import { type Login, serviceName, stateOf } from './outside.ts';
import type { Replays, RoomDrive } from './room.ts';
import type { routeMap } from './routes.ts';
import { syncFlights } from './sync.ts';
import type { Parts, Tower } from './tower.ts';

const HEADING = 'id="detail-title"';

/** A button for each thing that can be acted out in a room; `where` says in which. */
function buttons(where: string, { note, heading, choices }: Replays): string {
  const list = Object.entries(choices).map(([value, label]) => `<button class="open" data-play="${where}" data-value="${value}">${label}</button>`);
  return (note ? `<p>${note}</p>` : '') + (heading ? `<h4>${heading}</h4><div class="rule-demo">${list.join('')}</div>` : list.join(''));
}

/** What opens on a tap: a room, a mind, a mast, the journal, the map and what needs attention. */
export function dialogs(tower: Tower, parts: Parts, rooms: Map<RoomKey, RoomDrive>, routes: ReturnType<typeof routeMap>, openPage: (address: string) => void) {
  const { data, reduced } = tower;
  const { coreDown, automationsDown } = data;
  const dialog = $<HTMLDialogElement>('#dialog');
  const body = $<HTMLElement>('#dialog-body');
  const listen = <K extends keyof HTMLElementEventMap>(el: HTMLElement, type: K, handle: (event: HTMLElementEventMap[K]) => void) =>
    el.addEventListener(type, handle, { signal: tower.closing });

  function open(html: string) {
    body.innerHTML = html;
    if (!dialog.open) dialog.showModal();
    dialog.scrollTop = 0;
  }
  const pageButton = (label: string, page: string) => `<button class="open" data-page="${page}">${label}</button>`;

  /** What can be acted out in the parts of the building, and how. All of it is simulated. */
  const tryRule: RoomDrive = {
    replays: () => (coreDown || automationsDown ? null : { heading: 'Try a rule', choices: examples }),
    replay: (value) => tower.rule(value as ExampleKind),
  };
  const signIn = (from: 'admin' | 'agents'): RoomDrive => ({
    replays: () => ({ choices: { [from]: 'Simulate sign-in' } }),
    replay: () => parts.signIn(from),
  });
  const acts: Record<RoomKey, RoomDrive | undefined> = {
    admin: signIn('admin'),
    agents: signIn('agents'),
    core: tryRule,
    automations: tryRule,
    notifier: {
      replays: () => (coreDown ? null : { heading: 'Test delivery · simulated', choices: { push: 'Push', email: 'Email' } }),
      replay: parts.notifier.replay,
    },
    sync: {
      replays: () => {
        if (coreDown) return null;
        const flights = Object.entries(syncFlights).filter(([id]) => !reduced || id !== 'pass');
        return { heading: 'Replay a flight · simulated', choices: Object.fromEntries(flights) };
      },
      replay: parts.sync.replay,
    },
  };
  const driveOf = (key: RoomKey) => rooms.get(key) ?? acts[key];
  function replays(key: RoomKey): string {
    const offered = driveOf(key)?.replays?.();
    return offered ? buttons(key, offered) : '';
  }

  function openRoom(key: RoomKey, mind?: MindKey) {
    const room = data.rooms[key];
    const offline = key === 'automations' && automationsDown;
    const recent = tower.journal
      .filter((e) => {
        if (mind) return e.tank === mind;
        if (key === 'core') return !e.direct && !e.signIn && !e.local;
        return e.from === key || e.to.includes(key);
      })
      .slice(-6)
      .reverse();
    const events = recent
      .filter((e) => !e.diagnostic)
      .map(entryHtml)
      .join('');
    const title = mind === undefined ? room.name : mind === 'owner' ? 'Your mind' : `${data.minds[mind].name}’s mind`;
    const summary = mind ? data.minds[mind].count + ' memories' : room.sign;
    open(
      `<h2 ${HEADING}>${title}</h2>` +
        `<p class="state"><span class="dot ${room.lamp}"></span>${room.why ?? STATES[room.lamp]}</p>` +
        (offline
          ? '<h4>Service log · simulated</h4>' +
            recent
              .filter((e) => e.diagnostic)
              .map(entryHtml)
              .join('')
          : key === 'core' && coreDown
            ? ''
            : `<p>${mind ? room.name : room.about}</p>`) +
        (key === 'notifier' ? `<div id="dispatch-history" aria-live="polite">${parts.notifier.history()}</div>` : summary ? `<p><b>${summary}</b></p>` : '') +
        (tower.has(key) ? '' : '<p>This room is not in the tower. The pencil at the top adds it.</p>') +
        (mind ? '' : replays(key)) +
        (key === 'core' ? queueDetails(data) : '') +
        routes.list(key) +
        (key === 'notifier' ? '' : `<h4>Recent</h4>${events || '<p>Nothing yet today.</p>'}`) +
        (room.page ? pageButton(`Open ${room.name}`, room.page) : ''),
    );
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
    open(
      `<h2 ${HEADING}>Journal</h2><p>Every hub event, newest first (made-up).</p>` +
        pageButton('Open Journal', '/journal') +
        tower.journal.toReversed().map(entryHtml).join(''),
    );
  }
  /** Opens what a room or mast on the drawing stands for. */
  function openPart(part: SVGElement, mind?: MindKey) {
    if (part.dataset.ext) openOutside(part.dataset.ext);
    else if (part.dataset.key === 'journal') openJournal();
    else openRoom(part.dataset.key!, mind);
  }

  const unknown = () => data.rooms.connections.lamp === 'unknown';
  /** Connections only sums up its masts, which are there themselves. */
  const issues = () =>
    [
      ...Object.entries(data.rooms)
        .filter(([key]) => key !== 'connections')
        .map(([key, { name, lamp, why }]) => ({ key, name, lamp, why })),
      ...data.outside.map(({ key, name, lamp, why }) => ({ key: 'ext-' + key, name, lamp, why })),
    ]
      .filter(({ lamp }) => lamp === 'fail' || lamp === 'warn')
      .sort((a, b) => a.lamp.localeCompare(b.lamp));
  function refreshIssues() {
    const count = issues().length;
    // Without an answer from the hub, none would be a claim.
    $<HTMLElement>('#issues').textContent = count === 1 ? '1 issue' : `${count === 0 && unknown() ? '?' : count} issues`;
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
  listen($<HTMLElement>('#issues'), 'click', () =>
    open(
      `<h2 ${HEADING}>Needs attention</h2>` +
        issues()
          .map(
            ({ key, name, lamp, why }) =>
              `<button class="issue" data-issue="${key}"><span class="dot ${lamp}"></span><span><b>${name}</b><br>${why ?? STATES[lamp]}</span></button>`,
          )
          .join('') +
        (unknown() ? `<p>${data.rooms.connections.why}</p>` : issues().length === 0 ? '<p>Nothing right now.</p>' : ''),
    ),
  );
  refreshIssues();
  return { openPart, refreshIssues };
}
