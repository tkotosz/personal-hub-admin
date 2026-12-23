import { byId, find, set } from './dom.ts';
import { person } from './figures.ts';
import { type Building, ROOF } from './layout.ts';
import { at, coral, dot, fromSeed, gold, lilac, night, path, rand, rect, repeat, steel, steelLight, teal, W } from './svg.ts';
import type { Tower } from './tower.ts';

// Both shafts use the same local coordinates. Positive x faces the tower.
// The shaft is centered at x=-9 on the left. From the outside in, the
// column, car and service wall occupy -25..-20, -20..2 and 2..20.
export function liftLayer(side: number, art: string, id = '') {
  return `<g ${id} transform="translate(${side ? W + 9 : -9} 0) scale(${side ? -1 : 1} 1)" pointer-events="none" aria-hidden="true">${art}</g>`;
}

// Behind the signal and credential wires, an opaque wall closes the cutaway.
export function liftStructure({ stops: floors }: Building, side: number) {
  const top = floors[0] - 52,
    bottom = floors.at(-1)! + 8;
  const height = bottom - top;
  let art =
    rect(-16, top, 45, height, '#20243a', 2) +
    rect(-16, top + 2, 5, height - 2, 'url(#liftColumn)') +
    rect(-11, top + 4, 22, height - 8, '#101426') +
    rect(11, top + 4, 17, height - 8, '#353c56') +
    rect(12, ROOF, 13, bottom - ROOF - 4, '#121729') +
    rect(26, ROOF, 1.5, bottom - ROOF - 4, steelLight);
  for (const x of [-10.5, 8]) {
    art += rect(x, top + 4, 2.5, height - 8, 'url(#liftColumn)') + rect(x + 0.7, top + 4, 0.45, height - 8, '#afbbce');
  }
  for (let y = top + 58; y < bottom - 12; y += 37) {
    art += rect(-8, y, 16, 1.5, '#22293e') + rect(-7, y + 2, 14, 0.5, '#30354b');
  }
  floors.forEach((y, i) => {
    art +=
      rect(-16, y, 6, 6, 'url(#shell)', 0.5) +
      dot(-13, y + 3, 0.8, steelLight) +
      rect(-6, y - 30, 12, 23, '#1b2136', 1) +
      rect(-4, y - 28, 8, 1.2, '#f7ce8c', 0.6) +
      path(`M-4 ${y - 27}h8l4 16h-16Z`, 'url(#cone)') +
      repeat(3, (n) => rect(-4, y - 14 + n * 2, 8, 1, night, 0.5));
    if (i % 2 === 0) art += repeat(5, (n) => rect(-15, y - 21 + n * 2.7, 3, 1.35, night, 0.4));
  });
  // Roof machinery cabinet and the continuous foundation.
  art +=
    rect(-16, top, 46, 5, 'url(#shell)', 1) +
    rect(-15, top, 44, 1.3, steelLight) +
    rect(-11, top + 5, 38, 10, '#414961', 1) +
    rect(-10, top + 6, 19, 8, night, 1) +
    repeat(5, (i) => rect(-8 + i * 3.5, top + 7, 1.7, 6, steel, 1)) +
    rect(11, top + 6, 14, 8, night, 1) +
    repeat(3, (i) => rect(13, top + 7 + i * 2.3, 10, 1, steelLight)) +
    rect(-16, bottom - 5, 45, 5, 'url(#shell)', 1);
  return liftLayer(side, art);
}

export function landing(y: number) {
  // The door frame and the floor edge cover the cables at the landing.
  return at(
    0,
    y,
    rect(11, 0, 19, 5, '#464e68') +
      rect(11, 0, 19, 1.2, '#808aa4') +
      rect(11, -34, 18, 34, '#14192b', 1) +
      rect(12, -33, 16, 4, 'url(#shell)', 0.8) +
      rect(16, -32, 8, 1.5, '#48516b', 0.7, 'class="landing-light"') +
      rect(13, -29, 14, 29, 'url(#liftGlass)') +
      rect(13, -29, 14, 1.2, '#ffdfaa') +
      '<svg x="13" y="-29" width="14" height="29" viewBox="13 -29 14 29" overflow="hidden">' +
      [-1, 1]
        .map((sign) =>
          at(
            20,
            0,
            `<g transform="scale(${sign} 1)">` +
              rect(0.25, -29, 6.75, 29, 'url(#liftDoor)') +
              rect(0.8, -24, 1.7, 8, '#1a2636', 0.65) +
              rect(0.95, -23, 1.2, 5, '#859caf', 0.4) +
              rect(5.8, -29, 0.7, 29, '#ffffff30') +
              '</g>',
            'class="door-leaf"',
          ),
        )
        .join('') +
      '</svg>' +
      rect(27, -15, 2.4, 5, night, 0.4) +
      dot(28.2, -12.5, 0.75, gold),
  );
}

export function liftShaft({ stops: floors }: Building, side: number) {
  const top = floors[0] - 52;
  const accent = side ? '#ffd08b' : '#7ce6da';
  let art = rect(11.5, ROOF, 13.7, floors.at(-1)! - ROOF, '#6584b424') + rect(16, ROOF, 1.2, floors.at(-1)! - ROOF, '#ffffff18') + floors.map(landing).join('');

  const car =
    rect(-10.5, -36, 21, 39, '#141829', 2) +
    rect(-9, -32, 18, 32, 'url(#liftGlass)', 1) +
    rect(-8, -32, 16, 1.5, '#fff4c4', 0.7) +
    path('M-9 -26L-3 -32H3L-9 -20Z', '#ffffff21') +
    rect(-11, -37, 22, 6, 'url(#shell)', 1.5) +
    rect(-10, -37, 20, 1, steelLight) +
    path('M-3 -33L0 -35L3 -33', 'none', accent, 1.2, 'class="lift-arrow"') +
    rect(-11, 0, 22, 4, steel, 1) +
    rect(-10, 0, 20, 1.3, accent) +
    rect(-10, -31, 1, 31, steelLight) +
    rect(9, -31, 1, 31, steelLight);
  const riders = [side ? lilac : coral, side ? teal : '#7fc8ff', side ? gold : '#a2d886']
    .map((shirt, i) => `<g class="traveler" visibility="hidden">${person({ inspector: true, shirt, glasses: !!side, hat: i === 1, phones: i === 2 })}</g>`)
    .join('');
  art +=
    rect(-0.7, top + 14, 1.4, 1, '#aaa4af', 0, 'class="hoist"') +
    at(0, floors[side ? 3 : 1], car, 'class="lift-car"') +
    at(0, floors[side ? 3 : 1], riders, 'class="rider"');
  return liftLayer(side, art, `id="lift-${side}"`);
}

/** Every stop once, in no apparent order, from `first` on; then the same again. */
export function liftTrip(count: number, first: number): number[] {
  const left = Array.from({ length: count }, (_, i) => i).filter((i) => i !== first);
  const next = () => left.splice(rand(left.length), 1)[0];
  return [first, ...fromSeed(first * 7919, () => Array.from({ length: count - 1 }, next))];
}

export function liftDrive(tower: Tower, { stops }: Building, side: number) {
  const route = liftTrip(stops.length, side ? 3 : 1);
  const root = byId('lift-' + side);
  const car = find(root, '.lift-car'),
    cable = find(root, '.hoist');
  const lights = root.querySelectorAll('.landing-light'),
    doors = root.querySelectorAll('.door-leaf');
  const rider = find(root, '.rider'),
    arrow = find(root, '.lift-arrow');
  const travelers = [...rider.querySelectorAll('.traveler')].map((el) => ({
    el,
    legs: el.querySelectorAll('.stride'),
    arm: find(el, '.inspect-arm'),
  }));
  let passenger = travelers[0];
  set(passenger.el, 'visibility', 'visible');
  const clamp = (n: number) => Math.min(1, Math.max(0, n));
  const ease = (n: number) => n * n * (3 - 2 * n);
  let stop = 0,
    time = side ? 2100 : 4050;
  function tick(dt: number) {
    const current = route[stop % route.length],
      next = route[(stop + 1) % route.length];
    const start = stops[current],
      distance = stops[next] - start;
    const wait = 4400,
      travel = 1100 + Math.abs(distance) * 8;
    time += dt;
    const progress = clamp((time - wait) / travel);
    const y = start + distance * ease(progress);
    set(car, 'transform', `translate(0 ${y})`);
    set(cable, 'height', y - 37 - Number(cable.getAttribute('y')));
    set(arrow, 'transform', distance > 0 ? 'rotate(180 0 -34)' : '');
    // Disembark through the side doorway, then board for the next trip.
    const boarding = time >= 2200;
    const traveler = travelers[(stop + Number(boarding)) % travelers.length];
    if (traveler !== passenger) {
      set(passenger.el, 'visibility', 'hidden');
      passenger = traveler;
      set(passenger.el, 'visibility', 'visible');
    }
    const walk = clamp(((boarding ? wait - time : time) - 350) / 1350);
    const step = Math.sin(walk * 6 * Math.PI);
    const open = ease(clamp((walk - 0.1) * 4));
    for (const sign of [-1, 1]) {
      const door = doors[current * 2 + (sign > 0 ? 1 : 0)];
      set(door, 'transform', `translate(${20 + sign * 7 * open} 0)`);
    }
    set(lights[current], 'fill', time < wait ? '#8ef6c6' : '#252b41');
    set(rider, 'transform', `translate(${walk * 33} ${y}) scale(${boarding ? -1 : 1} 1)`);
    set(rider, 'opacity', clamp((1 - walk) * 5));
    passenger.legs.forEach((leg, i) => set(leg, 'transform', `rotate(${(i ? 1 : -1) * step * 23})`));
    set(passenger.arm, 'transform', `rotate(${step * 15})`);
    if (progress === 1) {
      stop++;
      time = 0;
    }
  }
  if (tower.reduced) time = 0;
  tick(0);
  return tick;
}
