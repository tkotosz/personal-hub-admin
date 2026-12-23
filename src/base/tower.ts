import { basementDrive } from './basement.ts';
import { inspectionDrive, orbitDrive, plasmaDrive } from './broker.ts';
import { type Entry, exampleEvent, type ExampleKind, type HubEvent, type MindKey, type RoomKey, signInEvent, type TowerData } from './demo.ts';
import { dialogs } from './dialogs.ts';
import { $, byId, find, set } from './dom.ts';
import { draw } from './draw.ts';
import { clock } from './journal.ts';
import { accessPath, buildingOf, type Building, CORE, handoverPath, notificationPath, type Point, skyHeight, topOf } from './layout.ts';
import { liftDrive } from './lifts.ts';
import { dispatchDrive } from './notifier.ts';
import { panorama } from './panorama.ts';
import { connectionsRoom, type Outside } from './outside.ts';
import { patrolAnimation, redrawOutside } from './roof.ts';
import type { RoomDefinition, RoomDrive } from './room.ts';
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
  /** Whether a room, or a part of the building, is in the tower. */
  has: (key: RoomKey) => boolean;
  /** The color of the lights a room sends, when it has one. */
  colorOf: (key: RoomKey) => string | undefined;
  /** Gives a part a class for a while: the styles make it move faster, glow or bubble. */
  pulse: (id: string, name?: string, ms?: number) => void;
  /** Acts out a single rule alone, with the trip to its destination. */
  rule: (kind: ExampleKind, watchMail?: boolean) => void;
};

/** A letter, a bill, a memory on its way: a light moving along the wires. */
type Packet = {
  el: SVGGraphicsElement;
  points: Point[];
  lengths: number[];
  total: number;
  /** The parts of the way that lead through the air, into the core and out of it; none when it goes around the core. */
  air: number[];
  /** How far along it reaches the core, and whether it has. */
  coreAt: number;
  cored: boolean;
  traveled: number;
  wait: number;
  /** The room it goes to; null when that is not in the tower, and the light ends at the core. */
  target: RoomKey | null;
  event: HubEvent;
};

/** The colors of what the parts of the building send. A room says its own. */
const COLORS: Record<RoomKey, string | undefined> = {
  agents: lilac,
  sync: '#7fc8ff',
  automations: '#c9a7ff',
  notifier: coral,
  files: teal,
  admin: coral,
  connections: gold,
};

const EVERY = 3200;

const SKIES = { day: ['#8ecdf0', '#cfeaff'], dusk: ['#2b2d5c', '#f08a6a'], night: ['#060a1c', '#1a2448'] };
type Sky = keyof typeof SKIES;
function skyAt(hours: number): Sky {
  if (hours >= 7.5 && hours < 15.8) return 'day';
  return (hours >= 15.8 && hours < 16.8) || (hours >= 6.8 && hours < 7.5) ? 'dusk' : 'night';
}

/** What moves in the building itself. */
function driveParts(tower: Tower, building: Building) {
  return {
    patrol: patrolAnimation(tower),
    automations: workshopDrive(tower),
    basement: basementDrive(tower),
    notifier: dispatchDrive(tower),
    sync: syncDrive(tower),
    crew: inspectionDrive(tower),
    lifts: [liftDrive(tower, building, 0), liftDrive(tower, building, 1)],
    plasma: tower.data.coreDown || tower.reduced ? null : plasmaDrive(),
    rings: tower.data.coreDown ? null : orbitDrive(tower),
  };
}
/** What the dialogs can start in the building. */
export type Parts = ReturnType<typeof driveParts> & { signIn: (from: 'admin' | 'agents') => void };

export type RunningTower = {
  /** What the hub said about its outside services: only what has changed is drawn again. */
  showOutside: (outside: Outside[]) => void;
  /** Stops it: no frame, timer or listener is left behind. */
  stop: () => void;
};

/**
 * Draws the tower with `arrangement` as its rooms into the page's empty elements (BasePage.tsx) and lets it run. `openPage`
 * goes to another page of the app.
 */
export function startTower(data: TowerData, arrangement: RoomDefinition[], openPage: (address: string) => void): RunningTower {
  const building = buildingOf(arrangement);
  const { ports } = building;
  const end = new AbortController();
  const listening = { signal: end.signal };
  const root = $<HTMLElement>('#base');
  const ticker = $<HTMLElement>('#event');
  const dialog = $<HTMLDialogElement>('#dialog');
  const { coreDown, automationsDown } = data;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

  $<HTMLElement>('#view').innerHTML = panorama();
  const holder = $<HTMLElement>('#tower');
  holder.style.setProperty('--ground', (100 * (building.ground + skyHeight)) / (building.height + skyHeight) + '%');
  holder.innerHTML = fromStart(() => draw(data, building));
  const svg = $<SVGSVGElement>('#svg');
  const layer = $('#packets');

  let live = true;
  let lastSpawn = -10000;
  let nextEvent = 0;
  const packets: Packet[] = [];
  const timers = new Map<string, ReturnType<typeof setTimeout>>();

  function pulse(id: string, name = 'active', ms = 3500) {
    const el = document.getElementById(id);
    if (el === null) return; // the room is not in the tower, or it has no such part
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
  /** The way from a room to the core. Null when the room is not in the tower. */
  function wayOf(key: RoomKey, event: HubEvent): Point[] | null {
    const own = arrangement.find((room) => room.key === key)?.way;
    return own ? own(event, topOf(building, key)) : (ports[key] ?? null);
  }

  function spawn(event: HubEvent) {
    if (automationsDown) {
      if (event.from === 'automations') return;
      event = { ...event, to: event.to.filter((room) => room !== 'automations') };
    }
    record(event);
    for (const room of rooms.values()) room.happened?.(event);
    pulse('room-' + event.from);
    if (event.via) {
      // The mast itself only moves faster when its service really was in use.
      pulse('lead-' + event.via);
      pulse('feed-' + event.from);
    }
    if (event.signIn) parts.patrol.signIn(event.from as 'admin' | 'agents');
    if (event.local) parts.automations.enqueue(event);
    else if (!event.to.length && !event.signIn) flashCore();
    const targets = event.to.filter(tower.has);
    for (const target of targets) packets.push(packet(event, target));
    // Whoever would hear it is not in the tower: it still reaches the core.
    if (event.to.length && !targets.length) {
      if (tower.has(event.from)) packets.push(packet(event, null));
      else flashCore();
    }
  }
  function packet(event: HubEvent, target: RoomKey | null): Packet {
    // From a room that is not in the tower a light appears at the core, on its way to who hears it.
    const up = event.output ? notificationPath : (wayOf(event.from, event) ?? [CORE]);
    const back = target === null ? null : wayOf(target, event)!;
    const direct = (event.direct ?? false) && back !== null;
    const points = !direct ? [...up, ...(back?.toReversed().slice(1) ?? [])] : event.output ? handoverPath(building, target!) : accessPath(up[0], back!);
    const color = event.output ? (event.direct ? teal : gold) : (tower.colorOf(event.from) ?? ivory);
    const el = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    el.innerHTML = dot(0, 0, 7, color, 'opacity=".3"') + dot(0, 0, 3.4, color) + dot(0, 0, 1.6, '#fffbe8');
    layer.append(el);
    const lengths = points.slice(1).map((p, i) => Math.hypot(p[0] - points[i][0], p[1] - points[i][1]));
    const air = direct ? [] : [up.length - 2, up.length - 1].filter((i) => i in lengths);
    if (!direct) {
      // Give both air gaps half a second, even for the shorter workshop leads.
      for (const i of air) lengths[i] = 95;
      el.insertAdjacentHTML('beforeend', path('M-5 -4Q-2 0 -5 4M-8 -6Q-4 0 -8 6', 'none', color, 1.4, 'opacity="0"'));
    }
    const sum = (list: number[]) => list.reduce((a, b) => a + b, 0);
    return { el, points, lengths, total: sum(lengths), air, coreAt: sum(lengths.slice(0, up.length - 1)), cored: direct, traveled: 0, wait: 0, target, event };
  }
  function land({ el, target, event }: Packet) {
    el.remove();
    if (target === null) return;
    pulse('room-' + target);
    if (target === 'automations') parts.automations.enqueue(event);
    if (target === 'notifier') parts.notifier.enqueue(event);
    rooms.get(target)?.arrive?.(event);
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
      parts.rings?.receive();
      if (p.target !== null) pulse('terminal-' + p.target, 'receiving', 780);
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
    if (p.air.length) {
      const waves = p.el.lastElementChild!;
      const air = p.air.includes(i);
      set(waves, 'opacity', air ? Math.max(0, Math.min(1, (Math.min(k, 1 - k) - 0.19) * 8)) : 0);
      if (air) set(waves, 'transform', `rotate(${(Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI})`);
    }
    set(p.el, 'transform', `translate(${a[0] + (b[0] - a[0]) * k} ${a[1] + (b[1] - a[1]) * k})`);
    return false;
  }

  /** The next made-up event, unless its room is busy with a replay. */
  function nextMadeUp(): HubEvent {
    const { events } = data;
    const taken = (event: HubEvent) => [...rooms.values()].some((room) => room.busy?.(event));
    while (taken(events[nextEvent % events.length])) nextEvent++;
    return events[nextEvent++ % events.length];
  }

  let previous = performance.now();
  let request = 0;
  function frame(now: number) {
    const dt = Math.min(now - previous, 100);
    previous = now;
    if (live && !document.hidden) {
      for (const part of [parts.patrol, parts.automations, parts.notifier, parts.sync]) part.tick(dt);
      for (const room of rooms.values()) room.tick?.(dt);
      parts.basement(dt);
      if (!reduced) for (const lift of parts.lifts) lift(dt);
      parts.rings?.tick(dt);
      parts.crew(dt);
      parts.plasma?.(dt);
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
    has: (key) => ports[key] !== undefined,
    colorOf: (key) => COLORS[key] ?? arrangement.find((room) => room.key === key)?.color,
    pulse,
    rule(kind, watchMail = false) {
      if (coreDown || automationsDown) return;
      tower.show($(watchMail ? '#room-mail' : '#control-room'));
      for (const p of [...packets]) {
        if (p.target !== 'automations' && !p.event.output) continue;
        p.el.remove();
        packets.splice(packets.indexOf(p), 1);
      }
      parts.sync.defer(kind === 'wait' ? 24 : 20);
      parts.automations.reset();
      for (const room of rooms.values()) room.reset?.();
      tower.hold(kind === 'wait' ? 20500 : 16500);
      spawn({ ...exampleEvent(kind), followUp: kind === 'wait' });
    },
  };
  const routes = routeMap(tower, building);
  const parts: Parts = {
    ...driveParts(tower, building),
    signIn(from) {
      tower.show(null);
      tower.hold(0);
      spawn(signInEvent(from));
    },
  };
  const rooms = new Map<RoomKey, RoomDrive>(arrangement.map((room) => [room.key, room.drive?.(tower) ?? {}]));
  const shown = dialogs(tower, parts, rooms, routes, openPage);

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

  const look = (outside: Outside[]) => JSON.stringify(outside.map(({ key, name, lamp }) => [key, name, lamp]));
  function showOutside(outside: Outside[]) {
    const changed = look(outside) !== look(data.outside);
    data.outside = outside;
    if (changed) {
      const { lamp, why, sign } = connectionsRoom(outside);
      Object.assign(data.rooms.connections, { lamp, why, sign });
      if (root.classList.contains('tracing')) routes.clear();
      redrawOutside(data);
      set(find($('#room-connections'), '.lamp'), 'class', 'lamp ' + lamp);
      shown.refreshIssues();
    }
    for (const { key, busy } of outside) byId('room-ext-' + key).classList.toggle('busy', busy);
  }

  return {
    showOutside,
    stop() {
      end.abort();
      cancelAnimationFrame(request);
      clearInterval(minute);
      for (const timer of timers.values()) clearTimeout(timer);
      dialog.close();
    },
  };
}
