import { $, set } from './dom.ts';
import { ROOF } from './layout.ts';
import { phase } from './motion.ts';
import { at, coral, dot, gold, ivory, night, oval, path, rect, repeat, steel, steelLight, teal, txt, W } from './svg.ts';
import type { Tower } from './tower.ts';

// The pad shares the bell's footprint on the opposite lift.
export const syncFlights = { crate: 'Cargo crate', video: 'Film reel', news: 'Newspaper bundle', pass: 'Fly past' };

export function syncPad() {
  const lamps = repeat(2, (i) =>
    at(i ? 19 : -19, -20, rect(-1.6, -4, 3.2, 5, night, 0.7) + dot(0, -5, 2, '#ff9463', 'class="pad-lamp"') + oval(0, -5, 4, 4, 'url(#plasmaGlow)')),
  );
  const pad =
    rect(-22, -20, 44, 21, 'url(#socketSteel)', 1.5, 'stroke="#161726"') +
    rect(-21, -18, 42, 4, night, 0.5) +
    repeat(7, (i) => at(i * 6 - 21, -18, path('M0 4L3 0H6L3 4Z', gold))) +
    rect(-20, -12, 40, 11, night, 1) +
    rect(-19, -11.5, 38, 10, 'url(#copper)', 1) +
    txt(0, -3.9, '31 sources', '#ffdf9a', 6, 'middle', 800) +
    txt(0, -4.5, '31 sources', '#482634', 6, 'middle', 800) +
    lamps +
    rect(-17, -21, 34, 2, '#75dfff', 1) +
    oval(0, -21, 18, 5, 'url(#platformGlow)', 'id="sync-pad-light"') +
    path('M-17 -21L-10 -40H10L17 -21Z', 'url(#liftField)', 'none', 0, 'id="scan-field" opacity="0"') +
    rect(-22, -43, 44, 44, 'transparent', 2, 'class="hit"');
  return at(-2, ROOF - 54, pad, 'id="room-sync" class="room" data-key="sync" role="button" tabindex="0" aria-label="Sync, 31 sources"');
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
  const flights = ['video', 'pass', 'crate', 'news', 'pass'];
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
  let time = 0,
    flight = 0,
    kind = 'crate',
    delivered = false;
  function send() {
    if (tower.data.coreDown || kind === 'pass' || delivered) return;
    delivered = true;
    const source =
      kind === 'video'
        ? { via: 'youtube', text: 'New video in a followed channel' }
        : { text: kind === 'news' ? 'New article in a news feed' : 'New item in a followed feed' };
    tower.spawn({ type: 'sync.item.received', from: 'sync', to: ['automations'], kind: 'skip', ...source });
  }
  function start(id: string) {
    kind = id;
    time = 0;
    delivered = false;
    cargo.innerHTML = cargoArt(id);
    if (tower.reduced) return send();
    render();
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
    if (cargoFlight && landing >= 2.8) send();
  }
  function tick(dt: number) {
    if (tower.data.coreDown) return;
    time += dt / 1000;
    if (time >= 15) return start(flights[++flight % flights.length]);
    if (!tower.reduced && time < 14.2) render();
  }
  function replay(id: string) {
    tower.show(null);
    $('#main').scrollTop = 0;
    tower.hold(12000);
    start(id);
  }
  // A rule replay owns the conveyor until its scripted actions finish.
  function defer(seconds: number) {
    kind = 'pass';
    time = 15 - seconds;
    if (!tower.reduced) render();
  }
  if (!tower.reduced && !tower.data.coreDown) start('crate');
  return { tick, replay, defer };
}
