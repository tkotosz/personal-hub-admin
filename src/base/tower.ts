import { activityDrive } from './activities.ts';
import { animeDrive } from './anime.ts';
import { basementDrive } from './basement.ts';
import { billingDrive } from './billing.ts';
import { inspectionDrive, orbitDrive, plasmaDrive } from './broker.ts';
import { cinemaDrive } from './cinema.ts';
import { type Entry, exampleEvent, type ExampleKind, type HubEvent, type MindKey, type RoomKey, signInEvent, type TowerData } from './demo.ts';
import { dialogs } from './dialogs.ts';
import { $, find, set } from './dom.ts';
import { consumers, draw } from './draw.ts';
import { gamingDrive } from './gaming.ts';
import { inventoryDrive } from './inventory.ts';
import { clock } from './journal.ts';
import { accessPath, archivePath, GROUND, H, notificationPath, type Point, PORTS, skyHeight, tankPort } from './layout.ts';
import { libraryDrive } from './library.ts';
import { liftDrive } from './lifts.ts';
import { mailroomDrive } from './mailroom.ts';
import { morningDrive } from './morning.ts';
import { dispatchDrive } from './notifier.ts';
import { panorama } from './panorama.ts';
import { patrolAnimation } from './roof.ts';
import { routeMap } from './routes.ts';
import { coral, dot, fromStart, gold, ivory, lilac, path, teal } from './svg.ts';
import { syncDrive } from './sync.ts';
import { workshopDrive } from './workshop.ts';

/** What the rooms reach of the tower around them. */
export type Tower = {
  data: TowerData;
  /** The owner asked for less motion: scenes jump to their end. */
  reduced: boolean;
  /** What has happened, oldest first. */
  journal: Entry[];
  /** Fires when the page is left: listeners and observers end with it. */
  closing: AbortSignal;
  /** Lets an event travel to its listeners. */
  spawn: (event: HubEvent) => void;
  /** Writes down an event that goes nowhere. */
  record: (event: HubEvent) => void;
  /** No made-up event for this long, while something is replayed. */
  hold: (ms: number) => void;
  closeDialog: () => void;
  /** Makes way for a replay: closes the dialog, clears the traced route, ends the pause, and scrolls to the part given. */
  show: (part: Element | null) => void;
  refreshIssues: () => void;
};

/** A letter, a bill, a memory on its way: a light moving along the wires. */
type Packet = {
  el: SVGGraphicsElement;
  points: Point[];
  lengths: number[];
  total: number;
  /** The part of the way that leads through the air into the core; -1 when it goes around the core. */
  incoming: number;
  /** How far along it reaches the core, and whether it has. */
  coreAt: number;
  cored: boolean;
  traveled: number;
  wait: number;
  target: RoomKey;
  event: HubEvent;
};

/** The colors of what a room sends. */
const SENDS: Partial<Record<RoomKey, string>> = {
  activities: gold,
  agents: lilac,
  mail: teal,
  sync: '#7fc8ff',
  automations: '#c9a7ff',
  notifier: coral,
  bills: '#9ee07f',
  inventory: '#ffb07a',
  files: teal,
  library: '#ff9ed2',
  cinema: '#ff9ed2',
  gaming: '#ff9ed2',
  anime: '#ff9ed2',
  admin: coral,
  connections: gold,
};
export const colorOf = (room: RoomKey, other: string) => SENDS[room] ?? other;

const EVERY = 3200;

const SKIES = { day: ['#8ecdf0', '#cfeaff'], dusk: ['#2b2d5c', '#f08a6a'], night: ['#060a1c', '#1a2448'] };
type Sky = keyof typeof SKIES;
function skyAt(hours: number): Sky {
  if (hours >= 7.5 && hours < 15.8) return 'day';
  return (hours >= 15.8 && hours < 16.8) || (hours >= 6.8 && hours < 7.5) ? 'dusk' : 'night';
}

function driveRooms(tower: Tower) {
  return {
    patrol: patrolAnimation(tower),
    automations: workshopDrive(tower),
    basement: basementDrive(tower),
    notifier: dispatchDrive(tower),
    sync: syncDrive(tower),
    mail: mailroomDrive(tower),
    activities: activityDrive(tower),
    bills: billingDrive(tower),
    inventory: inventoryDrive(tower),
    morning: morningDrive(tower),
    library: libraryDrive(),
    cinema: cinemaDrive(tower),
    gaming: gamingDrive(tower),
    anime: animeDrive(tower),
    crew: inspectionDrive(tower),
    lifts: [liftDrive(tower, 0), liftDrive(tower, 1)],
    plasma: tower.data.coreDown || tower.reduced ? null : plasmaDrive(),
    rings: tower.data.coreDown ? null : orbitDrive(tower),
  };
}
/** What the dialogs can start in the rooms. */
export type Rooms = ReturnType<typeof driveRooms> & {
  signIn: (from: 'admin' | 'agents') => void;
  rule: (kind: ExampleKind, watchMail?: boolean) => void;
};

/**
 * Draws the tower into the page's empty elements (BasePage.tsx) and lets it run. `openPage` goes to another page of the app.
 * Gives the function that stops it: no frame, timer or listener is left behind.
 */
export function startTower(data: TowerData, openPage: (address: string) => void): () => void {
  const end = new AbortController();
  const listening = { signal: end.signal };
  const root = $<HTMLElement>('#base');
  const ticker = $<HTMLElement>('#event');
  const dialog = $<HTMLDialogElement>('#dialog');
  const { coreDown, automationsDown } = data;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

  $<HTMLElement>('#view').innerHTML = panorama();
  const holder = $<HTMLElement>('#tower');
  holder.style.setProperty('--ground', (100 * (GROUND + skyHeight)) / (H + skyHeight) + '%');
  holder.innerHTML = fromStart(() => draw(data));
  const svg = $<SVGSVGElement>('#svg');
  const layer = $('#packets');

  let live = true;
  let lastSpawn = -10000;
  let nextEvent = 0;
  const packets: Packet[] = [];
  const timers = new Map<string, ReturnType<typeof setTimeout>>();

  /** Gives a part a class for a while: the styles make it move faster, glow or bubble. */
  function pulse(id: string, name = 'active', ms = 3500) {
    const el = document.getElementById(id);
    if (el === null) return; // Media's queue has no terminal of each of its rooms
    el.classList.add(name);
    clearTimeout(timers.get(id + name));
    timers.set(
      id + name,
      setTimeout(() => el.classList.remove(name), ms),
    );
  }
  function flashCore() {
    const orb = $('#orb');
    orb.classList.remove('flash');
    void orb.getBBox(); // so that the animation starts again
    orb.classList.add('flash');
  }

  function record(event: HubEvent) {
    const entry = { time: clock(), ...event };
    tower.journal.push(entry);
    ticker.textContent = `${entry.time} · ${event.text} · ${event.type}`;
  }
  const portOf = (room: RoomKey, event: HubEvent) => (room === 'brain' ? tankPort(event.tank ?? 'owner') : PORTS[room]);

  function spawn(event: HubEvent) {
    if (automationsDown) {
      if (event.from === 'automations') return;
      event = { ...event, to: event.to.filter((room) => room !== 'automations') };
    }
    record(event);
    if (event.from === 'cinema' && event.type === 'media.searchDocument.updated') rooms.cinema.change();
    if (event.type === 'sync.item.received') rooms.morning.deliver();
    if (event.type === 'inventory.searchDocument.updated') rooms.inventory.start('update');
    if (event.type === 'mail.message.received') rooms.mail.enqueue(event);
    pulse('room-' + event.from);
    if (event.via) {
      pulse('room-ext-' + event.via);
      pulse('lead-' + event.via);
      if ((consumers as readonly RoomKey[]).includes(event.from)) pulse('feed-' + event.from);
    }
    if (event.signIn) rooms.patrol.signIn(event.from as 'admin' | 'agents');
    if (event.local) rooms.automations.enqueue(event);
    else if (!event.to.length && !event.signIn) flashCore();
    for (const target of event.to) packets.push(packet(event, target));
  }
  function packet(event: HubEvent, target: RoomKey): Packet {
    const up = event.output ? notificationPath : portOf(event.from, event);
    const down = portOf(target, event).toReversed();
    const direct = event.direct ?? false;
    const points = !direct
      ? [...up, ...down.slice(1)]
      : event.output
        ? archivePath()
        : accessPath(up[0], down.at(-1)!, event.tank === 'claude' || event.tank === 'chatgpt');
    const color = event.output ? (direct ? teal : gold) : colorOf(event.from, ivory);
    const el = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    el.innerHTML = dot(0, 0, 7, color, 'opacity=".3"') + dot(0, 0, 3.4, color) + dot(0, 0, 1.6, '#fffbe8');
    layer.append(el);
    const lengths = points.slice(1).map((p, i) => Math.hypot(p[0] - points[i][0], p[1] - points[i][1]));
    const incoming = direct ? -1 : up.length - 2;
    if (!direct) {
      // Give both air gaps half a second, even for the shorter workshop leads.
      lengths[incoming] = lengths[incoming + 1] = 95;
      el.insertAdjacentHTML('beforeend', path('M-5 -4Q-2 0 -5 4M-8 -6Q-4 0 -8 6', 'none', color, 1.4, 'opacity="0"'));
    }
    const sum = (list: number[]) => list.reduce((a, b) => a + b, 0);
    return {
      el,
      points,
      lengths,
      total: sum(lengths),
      incoming,
      coreAt: sum(lengths.slice(0, up.length - 1)),
      cored: direct,
      traveled: 0,
      wait: 0,
      target,
      event,
    };
  }
  function land({ el, target, event }: Packet) {
    pulse('room-' + target);
    if (event.type === 'mail.archive') rooms.mail.enqueue(event);
    if (target === 'automations') rooms.automations.enqueue(event);
    if (target === 'notifier') rooms.notifier.enqueue(event);
    if (target === 'bills') rooms.bills.arrive(event);
    if (target === 'brain' && event.tank) pulse('tank-' + event.tank, event.read ? 'stream' : 'burst', 3200);
    el.remove();
  }
  /** Moves a packet on; true once it has arrived. */
  function advance(p: Packet, dt: number): boolean {
    if (p.wait > 0) {
      p.wait -= dt;
      if (p.wait > 0) return false;
      p.el.style.visibility = '';
    }
    p.traveled += reduced ? p.total : dt * 0.19 * (p.event.previewSpeed ?? 1);
    if (!p.cored && p.traveled >= p.coreAt) {
      p.cored = true;
      rooms.rings?.receive();
      pulse('terminal-' + p.target, 'receiving', 780);
      flashCore();
      if (!reduced) {
        p.traveled = p.coreAt;
        p.wait = 140;
        p.el.style.visibility = 'hidden';
        return false;
      }
    }
    if (p.traveled >= p.total) return true;
    let d = p.traveled,
      i = 0;
    while (i < p.lengths.length - 1 && d > p.lengths[i]) d -= p.lengths[i++];
    const [a, b] = [p.points[i], p.points[i + 1]];
    const k = p.lengths[i] ? d / p.lengths[i] : 0;
    if (p.incoming >= 0) {
      const waves = p.el.lastElementChild!;
      const air = i === p.incoming || i === p.incoming + 1;
      set(waves, 'opacity', air ? Math.max(0, Math.min(1, (Math.min(k, 1 - k) - 0.19) * 8)) : 0);
      if (air) set(waves, 'transform', `rotate(${(Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI})`);
    }
    set(p.el, 'transform', `translate(${a[0] + (b[0] - a[0]) * k} ${a[1] + (b[1] - a[1]) * k})`);
    return false;
  }

  /** The next made-up event, unless its room is busy with a replay. */
  function nextMadeUp(): HubEvent {
    const { events } = data;
    const taken = (event: HubEvent) =>
      (rooms.activities.selected && event.from === 'activities') ||
      (rooms.inventory.selected && event.from === 'inventory') ||
      (rooms.bills.selected && event.to.includes('bills'));
    while (taken(events[nextEvent % events.length])) nextEvent++;
    return events[nextEvent++ % events.length];
  }

  let previous = performance.now();
  let request = 0;
  function frame(now: number) {
    const dt = Math.min(now - previous, 100);
    previous = now;
    if (live && !document.hidden) {
      for (const room of [rooms.patrol, rooms.automations, rooms.mail, rooms.activities, rooms.bills, rooms.inventory, rooms.notifier, rooms.sync])
        room.tick(dt);
      rooms.basement(dt);
      if (!reduced) {
        for (const room of [rooms.morning, rooms.cinema, rooms.gaming, rooms.anime]) room.tick(dt);
        rooms.library(dt);
        for (const lift of rooms.lifts) lift(dt);
      }
      rooms.rings?.tick(dt);
      rooms.crew(dt);
      rooms.plasma?.(dt);
      if (!coreDown && now - lastSpawn > EVERY) {
        lastSpawn = now;
        spawn(nextMadeUp());
      }
      for (const p of [...packets]) {
        if (!advance(p, dt)) continue;
        land(p);
        packets.splice(packets.indexOf(p), 1);
      }
    }
    request = requestAnimationFrame(frame);
  }

  // The sky follows the time in Budapest, or stays as chosen.
  let chosenSky: Sky | null = null;
  function showTime() {
    const [h, m] = clock().split(':').map(Number);
    const sky = chosenSky ?? skyAt(h + m / 60);
    root.classList.remove('day', 'dusk', 'night');
    root.classList.add(sky);
    document.querySelectorAll('#sky stop').forEach((stop, i) => set(stop, 'stop-color', SKIES[sky][i]));
    $<HTMLElement>('#skybtn').textContent = chosenSky === null ? `Auto · ${sky}` : sky[0].toUpperCase() + sky.slice(1);
    document.querySelectorAll('.clock-h:not(.offline *)').forEach((el) => set(el, 'transform', `rotate(${(h % 12) * 30 + m / 2})`));
    document.querySelectorAll('.clock-m:not(.offline *)').forEach((el) => set(el, 'transform', `rotate(${m * 6})`));
  }

  function showPaused() {
    const paused = document.hidden || !live;
    root.classList.toggle('paused', paused);
    if (paused || reduced) svg.pauseAnimations();
    else svg.unpauseAnimations();
  }
  function setLive(on: boolean) {
    live = on;
    const button = $<HTMLElement>('#live');
    button.classList.toggle('active', live);
    button.textContent = live ? 'Live' : 'Paused';
    showPaused();
  }

  const tower: Tower = {
    data,
    reduced,
    journal: [...data.earlier],
    closing: end.signal,
    spawn,
    record,
    hold: (ms) => (lastSpawn = performance.now() + ms),
    closeDialog: () => dialog.close(),
    show(part) {
      dialog.close();
      routes.clear();
      if (!live) setLive(true);
      part?.scrollIntoView({ block: 'center' });
    },
    refreshIssues: () => shown.refreshIssues(),
  };
  const routes = routeMap(tower);
  const rooms: Rooms = {
    ...driveRooms(tower),
    signIn(from) {
      tower.show(null);
      tower.hold(0);
      spawn(signInEvent(from));
    },
    /** Acts out a single rule alone, with the trip to its destination. */
    rule(kind, watchMail = false) {
      if (coreDown || automationsDown) return;
      tower.show($(watchMail ? '#room-mail' : '#control-room'));
      for (const p of [...packets]) {
        if (p.target !== 'automations' && !p.event.output) continue;
        p.el.remove();
        packets.splice(packets.indexOf(p), 1);
      }
      rooms.sync.defer(kind === 'wait' ? 24 : 20);
      rooms.automations.reset();
      rooms.mail.reset();
      tower.hold(kind === 'wait' ? 20500 : 16500);
      spawn({ ...exampleEvent(kind), followUp: kind === 'wait' });
    },
  };
  const shown = dialogs(tower, rooms, routes, openPage);

  if (automationsDown) {
    const workshop = $('#room-automations');
    workshop.classList.add('offline');
    set(find(workshop, '.clock-h'), 'transform', 'rotate(245)');
    set(find(workshop, '.clock-m'), 'transform', 'rotate(90)');
    set(workshop, 'aria-label', 'Automations offline · view service log');
  }
  if (coreDown) {
    $('#room-core').classList.add('down');
    ticker.textContent = 'Broker down: nothing moves between the rooms.';
  }

  function tap(event: Event) {
    const target = event.target as Element;
    const part = target.closest<SVGElement>('#run-rule, .room');
    if (part === null) return;
    event.preventDefault();
    if (part.id === 'run-rule') {
      if (!live) setLive(true);
      spawn(exampleEvent('manual'));
    } else shown.openPart(part, target.closest<SVGElement>('.tank')?.dataset.mind as MindKey | undefined);
  }
  svg.addEventListener('click', tap, listening);
  svg.addEventListener(
    'keydown',
    (event) => {
      if (event.key === 'Enter' || event.key === ' ') tap(event);
    },
    listening,
  );
  $<HTMLElement>('#skybtn').addEventListener(
    'click',
    () => {
      const order = [null, 'day', 'dusk', 'night'] as const;
      chosenSky = order[(order.indexOf(chosenSky) + 1) % order.length];
      showTime();
    },
    listening,
  );
  $<HTMLElement>('#live').addEventListener('click', () => setLive(!live), listening);
  document.addEventListener('visibilitychange', showPaused, listening);

  showTime();
  showPaused();
  const minute = setInterval(showTime, 30_000);
  request = requestAnimationFrame(frame);

  return () => {
    end.abort();
    cancelAnimationFrame(request);
    clearInterval(minute);
    for (const timer of timers.values()) clearTimeout(timer);
    dialog.close();
  };
}
