import { $, set } from './dom.ts';
import { ROOF } from './layout.ts';
import { phase } from './motion.ts';
import { at, coral, dot, escaped, gold, ivory, night, oval, path, rect, repeat, steel, steelLight, teal, txt, W } from './svg.ts';
import type { HubEvent, TowerData } from './data.ts';
import { sayIn } from './entries.ts';
import { TELETAL } from './events.ts';
import type { Missed } from './hub.ts';
import type { Sources } from './parts.ts';
import { alarmOf, labelOf, lampOf, openable } from './room.ts';
import type { Tower } from './tower.ts';

// The pad shares the bell's footprint on the opposite lift.
export const syncFlights = {
  video: 'Film reel',
  news: 'Newspaper bundle',
  film: 'Popcorn',
  manga: 'Manga volume',
  game: 'Gamepad',
  book: 'Stack of books',
  lunch: 'Lunch box',
  crate: 'Wooden crate',
  pass: 'Fly past',
};
type Flight = keyof typeof syncFlights;
type Cargo = Exclude<Flight, 'pass'>;

/** What a source of a kind drops. */
const CARGO: Record<string, Cargo> = {
  YOUTUBE: 'video',
  FEED: 'news',
  IMDB: 'film',
  TMDB: 'film',
  HUCINEMA: 'film',
  MOVIES: 'film',
  IMDBDISCOVERY: 'film',
  ANIME: 'manga',
  MYANIMELIST: 'manga',
  MANGA: 'manga',
  STEAM: 'game',
  GOODREADS: 'book',
};
/** Of a source nobody knows (it is new, or the hub does not answer), a crate. So is a feed of releases: no newspaper has those. */
export function cargoOf(name: string, kind: string | undefined): Cargo {
  if (name === TELETAL) return 'lunch';
  if (kind === undefined || /nyaa|ncore/i.test(name)) return 'crate';
  return CARGO[kind] ?? 'crate';
}

export function syncPad(data: TowerData) {
  const sign = escaped(data.rooms.sync.sign);
  const fit = 'data-fit="35" data-size="6"';
  const lamps = repeat(2, (i) =>
    at(i ? 19 : -19, -20, rect(-1.6, -4, 3.2, 5, night, 0.7) + dot(0, -5, 2, '#ff9463', 'class="pad-lamp"') + oval(0, -5, 4, 4, 'url(#plasmaGlow)')),
  );
  const pad =
    rect(-22, -20, 44, 21, 'url(#socketSteel)', 1.5, 'stroke="#161726"') +
    rect(-21, -18, 42, 4, night, 0.5) +
    repeat(7, (i) => at(i * 6 - 21, -18, path('M0 4L3 0H6L3 4Z', gold))) +
    rect(-20, -12, 40, 11, night, 1) +
    rect(-19, -11.5, 38, 10, 'url(#copper)', 1) +
    rect(-19, -11.5, 38, 10, 'none', 1, 'class="plaque"') +
    alarmOf(-22, -20, 44, 21, 1.5) +
    txt(0, -3.9, sign, '#ffdf9a', 6, 'middle', 800, `class="pad-sign" ${fit}`) +
    txt(0, -4.5, sign, '#482634', 6, 'middle', 800, `class="pad-sign" ${fit}`) +
    lampOf(data, 'sync', 19, -9.5, 1.4) +
    lamps +
    rect(-17, -21, 34, 2, '#75dfff', 1) +
    oval(0, -21, 18, 5, 'url(#platformGlow)', 'id="sync-pad-light"') +
    path('M-17 -21L-10 -40H10L17 -21Z', 'url(#liftField)', 'none', 0, 'id="scan-field" opacity="0"') +
    rect(-22, -43, 44, 44, 'transparent', 2, 'class="hit"');
  return at(-2, ROOF - 54, pad, openable('sync', labelOf(data, 'sync')));
}

export function cargoArt(kind: string) {
  if (kind === 'video')
    return (
      dot(0, -7, 7, steelLight, 'stroke="#222137"') +
      dot(0, -7, 6, ivory) +
      dot(0, -7, 1.1, steel) +
      repeat(5, (i) => dot(3.6 * Math.cos(i * 1.257), -7 + 3.6 * Math.sin(i * 1.257), 1.6, steel))
    );
  if (kind === 'news')
    return (
      repeat(4, (i) => rect(-8 + (i % 2), -3 - i * 2.6, 16, 3, ivory, 1, 'stroke="#ad957c" stroke-width=".5"')) +
      rect(-6, -10, 12, 1, steel) +
      rect(-1, -11, 2, 11, '#ab5544')
    );
  if (kind === 'film')
    return (
      repeat(9, (i) => dot(-5.6 + i * 1.4, -12 - ((i * 5) % 3), 2, i % 3 ? ivory : '#ffe39a')) +
      path('M-7.5 -11H7.5L5.5 0H-5.5Z', ivory, '#7c2434', 0.5) +
      repeat(3, (i) => path(`M${-5.6 + i * 4.4} -11H${-3.2 + i * 4.4}L${-2.4 + i * 3.4} 0H${-4.2 + i * 3.4}Z`, '#e0404f'))
    );
  if (kind === 'manga')
    return (
      rect(-5.5, -15, 11, 15, '#ee5f7d', 0.8, 'stroke="#5b2038" stroke-width=".6"') +
      rect(-5.5, -15, 1.8, 15, '#a93455', 0.6) +
      dot(1, -8, 3.4, '#ffe3b0') +
      path('M-2.4 -8.5Q-2 -13 1 -12.6Q4.6 -12.6 4.4 -8.4L2.6 -10L1 -9L-0.6 -10Z', '#39294a') +
      rect(-2.6, -3.4, 7, 1.7, ivory, 0.4)
    );
  if (kind === 'game')
    return (
      path('M-9 -3Q-9 -11 -4 -11H4Q9 -11 9 -3Q8.6 0 6 -1.6L4 -4H-4L-6 -1.6Q-8.6 0 -9 -3Z', '#39456b', '#171a2c', 0.7) +
      path('M-5 -9.4V-5.8M-6.8 -7.6H-3.2', 'none', ivory, 1.2) +
      dot(4, -8.8, 0.95, gold) +
      dot(5.8, -7.4, 0.95, coral) +
      dot(2.2, -7.4, 0.95, teal)
    );
  if (kind === 'book')
    return ['#a8484b', '#4f8f86', '#d9a24f']
      .map((color, i) =>
        at((i % 2) * 1.4 - 0.7, -i * 4.4, rect(-8, -4.2, 16, 4.2, color, 0.8) + rect(-6.6, -3.2, 14.6, 2.2, ivory, 0.3) + rect(-8, -4.2, 2, 4.2, '#0003', 0.6)),
      )
      .join('');
  if (kind === 'lunch')
    return (
      path('M-3 -10V-12.5H3V-10', 'none', steel, 1.4) +
      rect(-8, -10, 16, 10, '#5fae86', 1.6, 'stroke="#23483a" stroke-width=".6"') +
      rect(-8, -6, 16, 1.2, '#2f6b52') +
      rect(-1.6, -7, 3.2, 3, gold, 0.6) +
      path('M-5.5 -2h3M2.5 -2h3', 'none', ivory, 0.8)
    );
  return (
    rect(-7, -14, 14, 14, '#94532f', 1, 'stroke="#522e27"') +
    repeat(3, (i) => rect(-5.5 + i * 4, -12, 3.6, 10, '#cb8546')) +
    path('M-6 -13L6 -1M-6 -1L6 -13', 'none', '#ffcb7c', 1.6) +
    rect(-7, -14, 14, 2, '#e8aa63') +
    rect(-7, -2, 14, 2, '#e8aa63')
  );
}

/** The plane that brings what the sources have. It flies behind the clouds; what it drops comes down in front of the tower. */
export function planeArt() {
  const plane =
    path('M-21 -1L-26 -13H-21L-12 -3Z', '#e44f4f') +
    path('M-7 -3L-14 -14H-7L5 -3Z', '#9db0c7') +
    path('M-25 -4H12Q18 -4 23 2Q25 6 14 7H-11L-24 1Z', ivory, night, 0.7) +
    path('M-22 1H22L23 3H-17Z', '#e44f4f') +
    path('M13 -3H16L21 0H13Z', '#30516c') +
    repeat(4, (i) => rect(-11 + i * 5, -2, 2.7, 2, '#33415a', 0.6)) +
    path('M-4 2H7L-10 14H-17Z', '#7a92b1', night, 0.6) +
    rect(-5, 5, 12, 4, '#53617e', 2) +
    rect(3, 5, 4, 4, '#ed6a4e', 1) +
    at(7, 7, oval(0, 0, 1.4, 7, '#defaff99', 'id="cargo-prop"') + dot(0, 0, 1.5, gold)) +
    dot(-16, 13, 1.2, coral) +
    dot(-23, -12, 1.1, teal);
  return `<g id="cargo-plane" visibility="hidden" pointer-events="none" aria-hidden="true">${plane}</g>`;
}
export function deliveryArt() {
  const canopy =
    path('M-15 -28Q-14 -43 0 -43Q14 -43 15 -28Q11 -32 8 -28Q4 -32 0 -28Q-4 -32 -8 -28Q-11 -32 -15 -28Z', '#ed515d', '#913148', 0.6) +
    path('M-8 -28Q-8 -40 0 -43Q-3 -38 0 -28Q-4 -32 -8 -28M8 -28Q8 -40 0 -43Q12 -40 15 -28Q11 -32 8 -28', ivory) +
    path('M-15 -28L-6 -12L-8 -28M0 -28L-6 -12M0 -28L6 -12L8 -28M15 -28L6 -12', 'none', '#f8e6cc', 0.75);
  return (
    '<g pointer-events="none" aria-hidden="true">' +
    at(0, 0, '<g id="cargo-chute">' + canopy + '</g><g id="sync-cargo"></g>', 'id="airdrop" visibility="hidden"') +
    at(
      -2,
      ROOF - 54 - 21,
      at(0, 0, rect(-12, -2, 24, 4, '#31cfff77', 2) + rect(-11, -0.8, 22, 1.6, '#dfffff', 0.8), 'id="cargo-scan" opacity="0"') +
        '<g id="cargo-pixels" opacity="0">' +
        repeat(24, (i) => rect(-1, -1, 2, 2, i % 3 ? '#73dbff' : ivory, 0.4)) +
        '</g>' +
        dot(0, -7, 3, '#7fc8ff', 'id="cargo-signal" opacity="0"'),
    ) +
    '</g>'
  );
}

/** How high the plane flies: as high as the clouds. */
const FLIGHT_Y = -52;

export function syncDrive(tower: Tower) {
  const plane = $('#cargo-plane'),
    prop = $('#cargo-prop'),
    drop = $('#airdrop'),
    chute = $('#cargo-chute');
  const cargo = $('#sync-cargo'),
    scan = $('#cargo-scan'),
    pixels = $('#cargo-pixels'),
    signal = $('#cargo-signal');
  const lamps = document.querySelectorAll('.pad-lamp'),
    glow = $('#sync-pad-light'),
    field = $('#scan-field');
  // Convert the desktop gutters to tower coordinates. Keep the same speed
  // throughout each pass and release the cargo as the plane crosses x=0.
  const svg = $<SVGSVGElement>('#svg'),
    holder = $<HTMLElement>('#tower');
  const duration = 11.6;
  let startX = 0,
    speed = 0,
    release = 0;
  function fitFlight() {
    const gutter = ((holder.clientWidth - svg.clientWidth) * svg.viewBox.baseVal.width) / (2 * svg.clientWidth);
    startX = -52 - gutter;
    speed = (W - 2 * startX) / duration;
    release = -startX / speed;
  }
  fitFlight();
  const resized = new ResizeObserver(fitFlight);
  resized.observe(holder);
  tower.closing.addEventListener('abort', () => resized.disconnect());
  /** What a source has sent, on its way: several of one source come in one drop. */
  type Parcel = { source: string; count: number; title: string; events: HubEvent[]; simulated: boolean };
  const parcels: Parcel[] = [];
  let kind: Flight = 'pass',
    parcel: Parcel | null = null,
    /** Seconds into the flight. After a flight it is a moment until the next. */
    time = 0,
    flying = false,
    landed = true,
    /** Seconds without a plane. */
    calm = 0;
  const signs = document.querySelectorAll<SVGTextElement>('#room-sync .pad-sign');
  const say = (text: string) => signs.forEach((sign) => sayIn(sign, text));
  const kindOf = (source: string) => (tower.data.known.sync as Sources | null | undefined)?.sources.find(({ name }) => name === source)?.kind;
  /** What the plane brought has become a light, and is written down. */
  function land() {
    if (landed) return;
    landed = true;
    if (parcel === null || tower.data.coreDown) return;
    const { events } = parcel;
    for (const event of events.slice(0, -1)) tower.record(event);
    if (events.length > 0) tower.spawn(events.at(-1)!);
  }
  function start(next: Flight, brings: Parcel | null) {
    kind = next;
    parcel = brings;
    time = calm = 0;
    flying = true;
    landed = kind === 'pass';
    cargo.innerHTML = kind === 'pass' ? '' : cargoArt(kind);
    if (tower.reduced) {
      flying = false;
      return land();
    }
    render();
  }
  function add(source: string, title: string, event: HubEvent | null) {
    const known = parcels.find((one) => one.source === source && !one.simulated);
    if (known === undefined) parcels.push({ source, title, count: 1, events: event === null ? [] : [event], simulated: false });
    else {
      known.count++;
      known.title = title;
      if (event !== null) known.events.push(event);
    }
  }
  /** Something new has come in. */
  function deliver(event: HubEvent) {
    if (event.source === undefined) tower.spawn(event);
    else add(event.source, event.text, event);
  }
  /** What came while nobody looked: one drop for each source, the latest five of them. */
  function missed(items: Missed[]) {
    for (const source of [...new Set(items.map((item) => item.source))].slice(0, 5)) {
      const mine = items.filter((item) => item.source === source);
      parcels.push({ source, title: mine[0].title, count: mine.length, events: [], simulated: false });
    }
  }
  function render() {
    const t = time,
      air = t - release,
      cargoFlight = kind !== 'pass';
    const landing = air - 5.3,
      active = cargoFlight && landing >= 0 && landing < 2.8;
    set(plane, 'visibility', t >= 0 && t < duration ? 'visible' : 'hidden');
    set(plane, 'transform', `translate(${startX + speed * t} ${FLIGHT_Y + 2 * Math.sin(t * 1.3)})`);
    set(prop, 'transform', `scale(1 ${Math.cos(t * 33)})`);
    set(drop, 'visibility', cargoFlight && air >= 0 && landing < 1.6 ? 'visible' : 'hidden');
    if (cargoFlight && air >= 0 && landing < 1.6) {
      // Free fall, then a slower descent as the canopy catches the air.
      const f = Math.min(1, air / 5.3);
      const x = -2 + (1 - f) * (5 * Math.sin(air * 3.2) + 2);
      const y = FLIGHT_Y + 10 + (ROOF - 85 - FLIGHT_Y) * f + 12 * phase(air, 0, 1) * (1 - f);
      set(drop, 'transform', `translate(${x} ${y}) rotate(${8 * Math.sin(air * 3.2) * (1 - f)})`);
      const open = phase(air, 0.45, 0.65) * (1 - phase(landing, 0, 0.4));
      set(chute, 'transform', `translate(0 -12) scale(${open}) translate(0 12)`);
      set(cargo, 'opacity', 1 - phase(landing, 1.28, 0.32));
    }
    const lit = cargoFlight && air > 3.7 && landing < 2.8;
    lamps.forEach((lamp, i) => set(lamp, 'fill', lit && Math.sin(t * 12 + i * Math.PI) > 0 ? '#fffcc9' : '#ff935b'));
    set(glow, 'opacity', lit ? 1 : 0.45);
    set(scan, 'opacity', active && landing > 0.4 && landing < 1.4 ? 1 : 0);
    set(field, 'opacity', active ? 1 - phase(landing, 1.7, 0.7) : 0);
    set(scan, 'transform', `translate(0 ${-14 * phase(landing, 0.4, 1)})`);
    const scatter = phase(landing, 1.25, 0.5),
      gather = phase(landing, 1.75, 0.65);
    set(pixels, 'opacity', active ? scatter * (1 - gather) : 0);
    if (active)
      Array.from(pixels.children).forEach((el, i) => {
        const x = ((i % 6) - 2.5) * 2.3 + scatter * 7 * Math.sin(i * 7);
        const y = -2 - Math.floor(i / 6) * 3 - scatter * (4 + (i % 5));
        set(el, 'transform', `translate(${x * (1 - gather)} ${y + (-7 - y) * gather})`);
      });
    const feed = phase(landing, 2.35, 0.45);
    set(signal, 'opacity', active ? gather : 0);
    set(signal, 'transform', `translate(${13 * feed} ${28 * feed})`);
    if (cargoFlight && landing >= 2.8) land();
  }
  /** While something comes down the sign tells whose it is, and the line at the bottom what. */
  let announced: Parcel | null = null;
  function announce() {
    const air = time - release;
    const shows = parcel !== null && flying && air > 0 && air < 5.3 + 2.8 ? parcel : null;
    if (shows === announced) return;
    announced = shows;
    if (shows === null) return say(tower.data.rooms.sync.sign);
    say(shows.count > 1 ? `${shows.source} ×${shows.count}` : shows.source);
    $<HTMLElement>('#event').textContent =
      `${shows.simulated ? 'Simulated · ' : ''}${shows.source} · ${shows.title}${shows.count > 1 ? ` · and ${shows.count - 1} more` : ''}`;
  }
  /** The plane is on its way, and what it dropped is done with. */
  const inTheAir = () => flying && time < Math.max(duration, kind === 'pass' ? 0 : release + 5.3 + 2.8) + 0.6;
  function tick(dt: number) {
    if (tower.data.coreDown) return;
    time += dt / 1000;
    if (inTheAir()) {
      render();
      return announce();
    }
    if (flying) {
      flying = false;
      set(plane, 'visibility', 'hidden');
      announce();
    }
    calm += dt / 1000;
    if (calm < 1.5) return;
    const next = parcels.shift();
    if (next !== undefined) start(cargoOf(next.source, kindOf(next.source)), next);
    else if (calm > 50 && !tower.reduced) start('pass', null);
  }
  function replay(id: string) {
    tower.show(null);
    $('#main').scrollTop = 0;
    land();
    const title = syncFlights[id as Flight];
    start(id as Flight, id === 'pass' ? null : { source: 'Simulated', title, count: 1, events: [], simulated: true });
  }
  /** No plane for a while: a rule is acted out alone. */
  function wait(seconds: number) {
    land();
    flying = false;
    calm = -seconds;
    set(plane, 'visibility', 'hidden');
    set(drop, 'visibility', 'hidden');
    for (const el of [scan, field, pixels, signal]) set(el, 'opacity', 0);
    announce();
  }
  if (!tower.reduced && !tower.data.coreDown) start('pass', null);
  /** The hub has said how the sources are. */
  function learn() {
    if (announced === null) say(tower.data.rooms.sync.sign);
  }
  return { tick, replay, wait, deliver, missed, learn };
}
