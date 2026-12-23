import { animeModes } from './anime.ts';
import { queueDetails } from './broker.ts';
import { cinemaFilms } from './cinema.ts';
import { examples, STATES, type ExampleKind, type MindKey, type RoomKey } from './demo.ts';
import { $, byId } from './dom.ts';
import { gameDemos } from './gaming.ts';
import { stockScenes } from './inventory.ts';
import { entryHtml } from './journal.ts';
import { outings } from './activities.ts';
import type { routeMap } from './routes.ts';
import { syncFlights } from './sync.ts';
import type { Rooms, Tower } from './tower.ts';

const HEADING = 'id="detail-title"';

/** A button that acts something out in a room: `name` says which room, `value` what. */
const play = (name: string, value: string, label: string) => `<button class="open" data-play="${name}" data-value="${value}">${label}</button>`;
const choices = (heading: string, buttons: string[]) => `<h4>${heading}</h4><div class="rule-demo">${buttons.join('')}</div>`;
const each = (name: string, labels: Record<string, string>) => Object.entries(labels).map(([value, label]) => play(name, value, label));

/** What opens on a tap: a room, a mind, a mast, the journal, the map and what needs attention. */
export function dialogs(tower: Tower, rooms: Rooms, routes: ReturnType<typeof routeMap>, openPage: (address: string) => void) {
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

  /** The buttons that act out what the room does. All of it is simulated. */
  function replays(key: RoomKey): string {
    switch (key) {
      case 'admin':
      case 'agents':
        return play('sign-in', key, 'Simulate sign-in');
      case 'core':
      case 'automations':
        return coreDown || automationsDown ? '' : choices('Try a rule', each('rule', examples));
      case 'notifier':
        return coreDown ? '' : choices('Test delivery · simulated', each('notifier', { push: 'Push', email: 'Email' }));
      case 'sync':
        return coreDown
          ? ''
          : choices(
              'Replay a flight · simulated',
              each('sync', syncFlights).filter((_, i) => !reduced || Object.keys(syncFlights)[i] !== 'pass'),
            );
      case 'anime':
        return choices('Preview · simulated', each('anime', animeModes));
      case 'gaming':
        return choices(
          'Choose a game · simulated',
          Object.entries(gameDemos).map(([id, game]) => play('gaming', id, game.name)),
        );
      case 'cinema':
        return choices('Choose a feature · simulated', each('cinema', cinemaFilms));
      case 'morning':
        return reduced ? '' : play('morning', '', 'Deliver a fresh newspaper');
      case 'inventory':
        return choices('Replay inventory · simulated', each('inventory', stockScenes));
      case 'bills':
        return `<p>June · ${rooms.bills.summary()}</p>` + choices('Preview billing · simulated', each('bills', rooms.bills.scenes()));
      case 'activities':
        return choices(
          'Replay an activity · simulated',
          Object.entries(outings).map(([id, outing]) => play('activities', id, outing.name)),
        );
      case 'mail':
        return coreDown || automationsDown ? '' : play('mail', '', 'Watch a letter arrive and get archived');
      default:
        return '';
    }
  }
  const acts: Record<string, (value: string) => void> = {
    'sign-in': (value) => rooms.signIn(value as 'admin' | 'agents'),
    rule: (value) => rooms.rule(value as ExampleKind),
    mail: () => rooms.rule('multi', true),
    notifier: rooms.notifier.replay,
    sync: rooms.sync.replay,
    anime: rooms.anime.replay,
    gaming: rooms.gaming.replay,
    cinema: rooms.cinema.replay,
    morning: rooms.morning.replay,
    inventory: rooms.inventory.replay,
    bills: rooms.bills.replay,
    activities: rooms.activities.replay,
  };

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
            : `<p>${mind ? 'Brain lab' : room.about}</p>`) +
        (key === 'notifier' ? `<div id="dispatch-history" aria-live="polite">${rooms.notifier.history()}</div>` : summary ? `<p><b>${summary}</b></p>` : '') +
        (mind ? '' : replays(key)) +
        (key === 'core' ? queueDetails(data) : '') +
        routes.list(key) +
        (key === 'notifier' ? '' : `<h4>Recent</h4>${events || '<p>Nothing yet today.</p>'}`) +
        (room.page ? pageButton(`Open ${room.name}`, room.page) : ''),
    );
  }
  function openOutside(key: string) {
    const outside = data.outside.find((o) => o.key === key)!;
    const recent = tower.journal
      .filter((e) => e.via === key)
      .slice(-5)
      .reverse();
    open(
      `<h2 ${HEADING}>${outside.name}</h2>` +
        `<p class="state"><span class="dot ${outside.lamp}"></span>${outside.why ?? STATES[outside.lamp]}</p>` +
        `<p>An outside service the hub is connected to. Used by: <b>${outside.for.map((room) => data.rooms[room].name).join(', ')}</b>. Last reached: ${outside.seen}.</p>` +
        routes.list('ext-' + key) +
        `<h4>Recent</h4>${recent.map(entryHtml).join('') || '<p>Nothing through it in this session yet.</p>'}` +
        pageButton(outside.lamp === 'off' ? 'Connect' : outside.lamp === 'ok' ? 'Open connection' : 'Fix it', '/connections'),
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
    else openRoom(part.dataset.key as RoomKey, mind);
  }

  const issues = () =>
    [
      ...Object.entries(data.rooms).map(([key, { name, lamp, why }]) => ({ key, name, lamp, why })),
      ...data.outside.map(({ key, name, lamp, why }) => ({ key: 'ext-' + key, name, lamp, why })),
    ]
      .filter(({ lamp }) => lamp === 'fail' || lamp === 'warn')
      .sort((a, b) => a.lamp.localeCompare(b.lamp));
  function refreshIssues() {
    const count = issues().length;
    $<HTMLElement>('#issues').textContent = count === 1 ? '1 issue' : `${count} issues`;
  }

  listen(body, 'click', (event) => {
    const button = (event.target as Element).closest<HTMLElement>('button');
    if (button === null) return;
    const { page, play: name, value, route, issue } = button.dataset;
    if (page) openPage(page);
    else if (name) acts[name](value ?? '');
    else if (route) routes.trace(Number(route));
    else if (issue) {
      const part = byId<SVGGraphicsElement>('room-' + issue);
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
          .join(''),
    ),
  );
  refreshIssues();
  return { openPart, refreshIssues };
}
