import type { Queue, TowerData } from './data.ts';
import { byId, find, set } from './dom.ts';
import { person } from './figures.ts';
import { brokerLead, fieldRadius, type Point, returnLead, sideMounts } from './layout.ts';
import { at, cls, coral, dot, escaped, gold, ivory, lilac, night, oval, path, rect, repeat, steel, steelLight, teal, txt } from './svg.ts';
import type { Tower } from './tower.ts';

export const orbits = [
  { radius: 30, angle: -32 },
  { radius: 26, angle: 32 },
  { radius: 22, angle: 88 },
];
export function orbitHalf(front: boolean) {
  const order = front ? [2, 1, 0] : [0, 1, 2];
  return at(
    160,
    48,
    order
      .map(
        (i) =>
          `<g class="orbit-${i}" opacity="0">` +
          path('', 'none', 'currentColor', 5, 'opacity=".18"') +
          path('', 'none', 'currentColor', 2.5, 'opacity=".48"') +
          path('', 'none', 'currentColor', 1.3) +
          path('', 'none', '#fffcec', 0.55, 'opacity=".92"') +
          '</g>',
      )
      .join(''),
  );
}
export function orbitDrive(tower: Tower) {
  const rings = orbits.map(({ radius, angle }, i) => ({
    radius,
    angle,
    halves: [...document.querySelectorAll<SVGElement>('.orbit-' + i)],
  }));
  const colors = ['#c9a7ff', '#ff899f', '#75e5ff'];
  // Each delivery adds activity. Smooth out bursts, then coast back to idle.
  let t = 0,
    traffic = 0.45,
    speed = traffic;
  function tick(dt: number) {
    traffic *= Math.exp(-dt / 5500);
    speed += (traffic - speed) * (1 - Math.exp(-dt / 450));
    if (!tower.reduced) t += (dt / 1000) * (0.23 + 2.8 * speed);
    rings.forEach(({ radius, angle, halves }, i) => {
      const tilt = 0.4 + 0.12 * Math.sin(0.69 * t + i * 2.5);
      const turn = angle + 11 * Math.sin(0.42 * t + i * 2) + t * 3;
      const intensity = 0.39 + 0.61 * speed;
      halves.forEach((half, front) => {
        if (!dt) half.style.color = colors[i];
        set(half, 'opacity', intensity * (front ? 1 : 0.56));
        if (tower.reduced && dt) return;
        set(half, 'transform', `rotate(${turn})`);
        const d = `M${-radius} 0A${radius} ${radius * tilt} 0 0 ${front ? 0 : 1} ${radius} 0`;
        for (const stroke of half.children) set(stroke, 'd', d);
      });
    });
  }
  tick(0);
  return {
    receive(amount = 0.42) {
      traffic = Math.min(1, traffic + amount);
    },
    tick,
  };
}

/** How full a queue is: from 8 waiting messages on it is amber, from 50 on red. So is one nobody reads, however little is in it. */
function backlog({ waiting, isRead }: Queue) {
  if (!isRead && waiting > 0) return { color: '#ff606e', status: 'Nobody reads it' };
  if (waiting >= 50) return { color: '#ff606e', status: 'Many' };
  return waiting >= 8 ? { color: gold, status: 'Some' } : { color: teal, status: waiting > 0 ? 'Few' : 'Empty' };
}
const waitingIn = (queues: Queue[]) => queues.reduce((n, q) => n + q.waiting, 0);
const isBusy = ({ rate, inProgress }: Queue) => (rate ?? 0) > 0 || inProgress > 0;

/** Where the queues are on the two boards: the first half is on the left one. */
const half = (queues: Queue[], side: number) => {
  const middle = Math.ceil(queues.length / 2);
  return side ? queues.slice(middle) : queues.slice(0, middle);
};
/** Three letters for a queue's name, no two the same: `inventory` INV, `admin-mcp` MCP. */
export function codesOf(names: string[]): Record<string, string> {
  const codes: Record<string, string> = {};
  const taken = new Set<string>();
  for (const name of names) {
    const letters = (name.includes('-') ? name.split('-').at(-1)! : name).toUpperCase().replace(/[^A-Z0-9]/g, '') || '?';
    const tries = [letters.slice(0, 3), ...[...letters.slice(3)].map((letter) => letters.slice(0, 2) + letter)];
    const code = tries.find((one) => !taken.has(one)) ?? letters.slice(0, 2) + taken.size;
    taken.add(code);
    codes[name] = code;
  }
  return codes;
}

/** What is written on a board, and its bars: the left one counts the queues, the right one what waits in them all. */
function queueBars({ queues }: TowerData, side: number): string {
  if (queues === null) return txt(46, 17, side ? 'WAITING' : 'QUEUES', '#8b93ab', 8.2, 'middle', 700) + txt(46, 38, 'not known', '#8b93ab', 7, 'middle', 600);
  const title = side ? waitingIn(queues) + ' WAITING' : queues.length + ' QUEUES';
  const mine = half(queues, side);
  const codes = codesOf(queues.map(({ name }) => name));
  const step = 84 / Math.max(6, Math.ceil(queues.length / 2));
  const width = Math.min(9.6, step - 2);
  return (
    txt(46, 17, title, ivory, 8.2, 'middle', 700) +
    mine
      .map((q, i) => {
        const cx = 4 + step * (i + 0.5),
          { color } = backlog(q);
        const lit = q.waiting === 0 ? 1 : Math.min(5, 1 + Math.ceil(Math.log2(1 + q.waiting) / 1.6));
        const bar = repeat(5, (j) =>
          rect(cx - width / 2, 45 - j * 2.25, width, 1.55, j < lit ? color : '#30374e', 0.6, j < lit && q.waiting === 0 ? 'opacity=".55"' : ''),
        );
        return cls(isBusy(q) ? 'queue busy' : 'queue', bar) + txt(cx, 35, codes[q.name], q.waiting ? color : '#a7afc8', step < 13 ? 4.3 : 4.8, 'middle', 700);
      })
      .join('')
  );
}
const consoles = (data: TowerData, side: number) => repeat(3, (i) => at(18 + 28 * i, 48, queueConsole(data, side, i)));

export function queuePanel(data: TowerData, x: number, side: number) {
  let panel = rect(0, 0, 92, 56, '#35394e', 3) + rect(2, 2, 88, 52, '#14192b', 2) + rect(4, 4, 84, 19, data.coreDown ? '#431e31' : '#20283c', 1.5);
  if (data.coreDown) {
    panel +=
      txt(46, 17, side ? 'OFFLINE' : 'BROKER', '#ffb5ad', 9, 'middle', 800) +
      cls('emergency', dot(46, 40, 22, 'url(#light)') + rect(15, 38, 62, 4, '#ff515d', 2) + rect(17, 39, 58, 1.4, '#ffded0', 1));
  } else panel += `<g id="queues-${side}">${queueBars(data, side)}</g>`;
  return at(x, 20, panel + `<g id="consoles-${side}">${consoles(data, side)}</g>`);
}
/** Draws the boards again when the broker has said something new. */
export function queueBoards({ data }: Tower) {
  const names = () => data.queues?.map(({ name }) => name).join();
  let drawn = names();
  return {
    show() {
      if (data.coreDown) return;
      for (const side of [0, 1]) byId('queues-' + side).innerHTML = queueBars(data, side);
      if (names() === drawn) return;
      drawn = names();
      for (const side of [0, 1]) byId('consoles-' + side).innerHTML = consoles(data, side);
    },
  };
}
export function queueDetails({ queues, coreDown }: TowerData) {
  if (coreDown) return '<h4>Emergency stop</h4><p>Nothing is known of the queues. No message is delivered.</p>';
  if (queues === null) return '<h4>Queues</h4><p>The hub does not tell how the queues are right now.</p>';
  const codes = codesOf(queues.map(({ name }) => name));
  const perSecond = (rate: number | null) => (rate === null ? '–' : rate === 0 ? '0' : rate < 0.1 ? '<0.1' : rate.toFixed(1));
  return `<h4>${queues.length} queues · ${waitingIn(queues)} waiting</h4>
    <table class="queue-table"><thead><tr><th>Queue</th><th>Waiting</th><th>Taken</th><th>Per second</th></tr></thead>
    <tbody>${[...queues]
      .sort((a, b) => b.waiting - a.waiting)
      .map((q) => {
        const { color, status } = backlog(q);
        return `<tr><td><small>${escaped(codes[q.name])}</small> ${escaped(q.name)}${q.isRead ? '' : ` <em>${q.waiting > 0 ? status : 'nobody reads it'}</em>`}</td>
      <td style="color:${color}">${q.waiting}</td><td>${q.inProgress}</td><td>${perSecond(q.rate)}</td></tr>`;
      })
      .join('')}</tbody></table>`;
}

export function signalDish(data: TowerData, [x, y]: Point) {
  const angle = (Math.atan2(48 - y, 160 - x) * 180) / Math.PI;
  if (data.coreDown) return ruinedDish(x, y, angle);
  const halfSpan = 14;
  const depth = fieldRadius - Math.sqrt(fieldRadius ** 2 - halfSpan ** 2);
  const arc = `M${depth} -${halfSpan}A${fieldRadius} ${fieldRadius} 0 0 0 ${depth} ${halfSpan}`;
  return at(
    x,
    y,
    `<g transform="rotate(${angle})">` +
      // Seat the cable in a ribbed sleeve, then flare the mount along the arc.
      rect(-10, -2.7, 7, 5.4, 'url(#socketSteel)', 1.4, `stroke="${night}"`) +
      path('M-8 -2V2M-6.5 -2V2', 'none', steel, 1) +
      path('M-6 -3L-3 -5L-2.5 -8L1 -8Q-1 0 1 8L-2.5 8L-3 5L-6 3Z', 'url(#socketSteel)', night, 1) +
      rect(-6, -3, 1.8, 6, 'url(#copper)', 0.5) +
      path(arc, 'none', night, 4.5) +
      path(arc, 'none', '#ff798f', 3.1) +
      path(arc, 'none', '#ff627e', 4, 'filter="url(#arcGlow)"') +
      path(arc, 'none', '#fff3cc', 1.65) +
      '</g>',
  );
}
function queueConsole(data: TowerData, board: number, place: number) {
  const index = board * 3 + place;
  const mine = half(data.queues ?? [], board);
  const accent = [gold, lilac, teal][index % 3];
  const housing =
    rect(-11, 13, 22, 9, 'url(#shell)', 1) +
    rect(-9, 16, 18, 4, night, 0.8) +
    rect(-10, 21, 20, 1, steel) +
    rect(-13, 0, 26, 10, 'url(#shell)', 1.5) +
    rect(-12, 0.5, 24, 1, steelLight, 0.5) +
    path('M-12 8H12L14 13H-14Z', '#414962', night, 0.6) +
    rect(-14, 13, 28, 2, steel, 1) +
    rect(-13, 13, 26, 0.7, '#919bb7', 0.35);
  return (
    housing +
    repeat(2, (side) => {
      const channel = index * 2 + side,
        queue = data.coreDown ? undefined : mine[place * 2 + side];
      const screen = rect(-5.4, 2, 10.8, 5.6, '#080f20', 0.8);
      const display =
        channel % 3 === 0
          ? path('M-4 5H-2L-1 3L.5 6.5L2 4H4', 'none', '#88f8ea', 0.65)
          : repeat(3, (j) => rect(-4, 3 + j * 1.35, 3 + ((j * 2 + channel) % 6), 0.75, j === 0 ? accent : '#7ddcf7', 0.3));
      const keys = repeat(6, (j) =>
        rect(
          -5.2 + (j % 3) * 3.6,
          9 + Math.floor(j / 3) * 1.95,
          3,
          1.35,
          queue === undefined ? '#242838' : [accent, '#858fa9', coral, '#686f8e', teal, ivory][(j + channel) % 6],
          0.35,
        ),
      );
      return at(
        side ? 6 : -6,
        0,
        screen + keys + (queue === undefined ? '' : display + rect(-5.4, 2, 10.8, 5.6, '#96ffff', 0.8, `id="terminal-${escaped(queue.name)}" opacity="0"`)),
      );
    })
  );
}

export function inspectionDrive(tower: Tower) {
  const crews = ['field-tech', 'core-analyst'].map((id, i) => {
    const el = byId(id);
    return { el, legs: el.querySelectorAll('.stride'), body: find(el, '.inspector-body'), arm: find(el, '.inspect-arm'), phase: i ? 4 : 0 };
  });
  if (tower.reduced) {
    set(crews[1].el, 'transform', 'translate(204 90) scale(-1 1)');
    return (_dt: number) => {};
  }
  return (dt: number) => {
    crews.forEach((crew, i) => {
      const duration = i ? 17 : 15;
      crew.phase = (crew.phase + dt / 1000) % duration;
      const t = crew.phase;
      // Walk out to the console, check it, then return to the dish.
      const outward = t >= 3 && t < duration - 4;
      const progress = Math.max(0, Math.min(1, (t - 3) / 4, (duration - t) / 4));
      const walking = progress > 0 && progress < 1;
      // Stop between labels so the technician can reach the adjacent keypad.
      const x = 118 - (i ? 60 : 88) * progress;
      const direction = (i ? -1 : 1) * (outward ? -1 : 1);
      const step = walking ? Math.sin(progress * (i ? 8 : 12) * Math.PI) : 0;
      set(crew.el, 'transform', `translate(${i ? 320 - x : x} 90) scale(${direction} 1)`);
      crew.legs.forEach((leg, j) => set(leg, 'transform', `rotate(${(j ? 1 : -1) * step * 23})`));
      set(crew.body, 'transform', `translate(0 ${-step * step * 0.65})`);
      const reach = walking ? -12 + step * 18 : (outward ? -38 : -79) + 9 * Math.sin(t * 3);
      set(crew.arm, 'transform', `rotate(${reach})`);
    });
  };
}

export function plasmaFeeds() {
  return [...sideMounts, brokerLead.at(-2)!, returnLead.at(-2)!]
    .map(([x, y], i) => {
      const angle = (Math.atan2(48 - y, 160 - x) * 180) / Math.PI;
      const curve = 'M1 0Q7 -2 12 0T24 0';
      return at(
        x,
        y,
        `<g transform="rotate(${angle})">` +
          path(curve, 'none', '#ff9871', 2.4, 'opacity=".15"') +
          path(curve, 'none', '#ffd591', 0.8, `class="plasma-feed" style="animation-delay:-${i * 0.47}s"`) +
          '</g>',
      );
    })
    .join('');
}

// A hot patch forms several small cells. Compress them near the limb so
// the texture follows the sphere, and leave the rest of the surface clear.
/** The core between its two boards, with the crew that looks after it. */
export function brokerArt(data: TowerData): string {
  return (
    queuePanel(data, 12, 0) +
    queuePanel(data, 216, 1) +
    dot(160, 48, 42, 'url(#light)', 'class="broker-light"') +
    (data.coreDown ? '' : plasmaFeeds()) +
    orbitHalf(false) +
    at(160, 48, data.coreDown ? burnedCore() : plasmaSun()) +
    orbitHalf(true) +
    at(118, 90, person({ inspector: true, shirt: '#368da8', hat: true, phones: true }), 'id="field-tech"') +
    at(
      204,
      90,
      person({ inspector: true, shirt: coral, coat: true, glasses: true, hold: rect(3, 3, 5, 7, steel, 1) + rect(3.6, 3.7, 3.8, 5, teal, 0.6) }),
      'id="core-analyst"',
    )
  );
}

export function hotPatch(angle: number) {
  const radius = 3 + Math.random() * 6;
  const cells = repeat(4 + Math.floor(Math.random() * 7), () => {
    const direction = Math.random() * 2 * Math.PI;
    const spread = Math.random() * 3.6;
    const size = 0.45 + Math.random() ** 2 * 1.12;
    const x = spread * Math.cos(direction),
      y = spread * Math.sin(direction);
    const color = Math.random() < 0.42 ? '#fff6af' : '#ef4514';
    return oval(
      x,
      y,
      size,
      size * (0.7 + Math.random() * 0.65),
      color,
      `class="sun-cell" style="animation-delay:-${Math.random() * 2}s;animation-duration:${0.48 + Math.random() * 0.95}s"`,
    );
  });
  return `<g transform="rotate(${angle}) translate(${radius} 0) scale(${1 - radius / 19} 1)">${cells}</g>`;
}

export function plasmaSun() {
  const cells = repeat(3, (i) => `<g class="hot-patch">${hotPatch(i * 117 + Math.random() * 85)}</g>`);
  return (
    '<g id="orb">' +
    dot(0, 0, 24, 'url(#sunHalo)') +
    '<g id="prominences"></g>' +
    dot(0, 0, 12.5, 'url(#coreSphere)', 'stroke="#ffde75" stroke-width=".65"') +
    cls('solar-surface', cells) +
    cls('sun-pulse', dot(-2, -2, 10, 'url(#sunHalo)')) +
    '</g>'
  );
}

// Short, asymmetric plasma plumes. Use the simulation clock so Pause freezes
// their shape and the time until the next eruption.
export function plasmaDrive() {
  const corona = byId('prominences');
  const patches = [...document.querySelectorAll('.hot-patch')].map((el, i) => ({
    el,
    age: i * 950,
    duration: 3400 + Math.random() * 2200,
  }));
  const plumes = new Set<{ group: SVGGElement; age: number; duration: number; height: number; width: number; drift: number }>();
  let untilNext = 300;
  function erupt() {
    const group = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    set(group, 'transform', `rotate(${360 * Math.random()}) translate(0 -11.5)`);
    group.innerHTML = path('', '#ff5f18', 'none', 0, 'opacity=".68"') + path('', 'none', '#ffcb52', 0.92) + path('', 'none', '#fffacc', 0.52);
    corona.append(group);
    plumes.add({
      group,
      age: 0,
      duration: 650 + Math.random() * 1100,
      height: 4 + Math.random() ** 2 * 7,
      width: 1.6 + Math.random() * 3,
      drift: Math.random() * 10 - 5,
    });
  }
  return (dt: number) => {
    for (const patch of patches) {
      patch.age += dt;
      if (patch.age >= patch.duration) {
        patch.age = 0;
        patch.duration = 3000 + Math.random() * 3500;
        patch.el.innerHTML = hotPatch(Math.random() * 360);
      }
      set(patch.el, 'opacity', Math.min(1, 1.5 * Math.sin((Math.PI * patch.age) / patch.duration)));
    }
    untilNext -= dt;
    if (untilNext <= 0) {
      erupt();
      untilNext = Math.random() < 0.3 ? 230 : 850 + Math.random() * 1650;
    }
    for (const plume of plumes) {
      const { group, duration, width, height, drift } = plume;
      const t = (plume.age += dt) / duration;
      if (t >= 1) {
        group.remove();
        plumes.delete(plume);
        continue;
      }
      const lift = Math.sin(Math.PI * Math.sqrt(t));
      const y = -height * lift,
        x = drift * t,
        w = width * (0.55 + t * 0.65);
      // Curl one edge into a wisp and let the hotter strand recede first.
      const curl = Math.sin(t * 5) * w;
      const edge = `M${-w} 2 C${-w} ${y * 0.55} ${x - w - curl} ${y * 0.75} ${x + curl} ${y}`;
      const [gas, rim, hot] = group.children;
      set(gas, 'd', edge + ` Q${x - 0.6 * w} ${y * 0.72} ${w} 2Z`);
      set(rim, 'd', edge + ` Q${x + w} ${y} ${x + w * 0.85} ${y * 0.72}`);
      set(hot, 'd', `M${-w * 0.45} 1 Q${x - w} ${y * 0.45} ${x + curl * 0.4} ${y * (1 - t)}`);
      set(group, 'opacity', Math.min(1, lift * 1.8));
    }
  };
}

export function ruinedDish(x: number, y: number, angle: number) {
  const flip = x < 160 ? 1 : -1;
  return at(
    x,
    y,
    `<g transform="rotate(${angle}) scale(1 ${flip})">` +
      rect(-10, -3, 8, 6, 'url(#socketSteel)', 1) +
      path('M-5 -3L-2 -8L1 -6L-1 -3L2 0L0 4L-4 5Z', '#4d4149', night, 1) +
      path('M-3 -5L-5 -10L-3 -14M-2 3L1 7L-2 9', 'none', '#847782', 2.5) +
      path('M0 -2L3 -4L5 -2M-2 5L-4 8', 'none', '#e67542', 1) +
      cls('ember', dot(4, -3, 4, 'url(#sunHalo)') + dot(4, -3, 0.9, ivory), 'animation-delay:-' + (x % 5) * 0.37 + 's') +
      '</g>',
  );
}

export function burnedCore() {
  return (
    '<g id="orb">' +
    dot(0, 0, 28, 'url(#scorch)') +
    repeat(13, (i) => `<g transform="rotate(${i * 137})">` + path(`M0 11l-2 4 3 2 -1 ${3 + (i % 7)}`, 'none', '#100f19', 1.3) + '</g>') +
    dot(0, 0, 12, '#160f1a', 'stroke="#70393b" stroke-width="1.5"') +
    path('M-10 -6L-5 -4L-4 -1L0 1L4 -4L10 -5M0 1L-2 6L1 11', 'none', '#a33c29', 1.2) +
    cls('ember', dot(0, 1, 7, 'url(#sunHalo)')) +
    repeat(8, (i) => at(-22 + i * 6, 40 - (i % 2), path('M-3 2L-1 -2L3 1Z', i % 2 ? '#514653' : '#8c655b'))) +
    '</g>'
  );
}
