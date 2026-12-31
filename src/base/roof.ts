import dex from './icons/dex.svg';
import type { TowerData } from './data.ts';
import { $, set } from './dom.ts';
import { clockFace } from './figures.ts';
import { rigHeight, ROOF, transformerOffset } from './layout.ts';
import { at, brass, brassLight, cls, dot, gold, ivory, night, oval, path, rect, repeat, steel, steelLight, teal, txt } from './svg.ts';
import { mastOf } from './logos.ts';
import { stateOf } from './outside.ts';
import { labelOf, lampOf, openable } from './room.ts';
import type { Tower } from './tower.ts';

/** The masts and the plugs of their cables share the space there is, however many they are. */
const mastWidth = (count: number) => 324 / count;
const mastX = (i: number, count: number) => 18 + (i + 0.5) * mastWidth(count);

/** A mast is drawn for the space 13 have; more of them are drawn smaller. */
const mastScale = (count: number) => Math.min(1, mastWidth(count) / mastWidth(13));

function gantry(data: TowerData) {
  // A steel truss across the roof, one mast per outside connection on it.
  let s = '';
  for (const x of [24, 180, 336]) s += rect(x - 2.4, 78, 4.8, ROOF - 78, '#4c5270') + rect(x - 2.4, 78, 1.4, ROOF - 78, '#ffffff1a');
  s +=
    rect(18, 72, 324, 4, '#5b6280', 1) +
    rect(18, 84, 324, 3, '#5b6280', 1) +
    repeat(27, (i) => path(`M${18 + i * 12} 76L${24 + i * 12} 84L${30 + i * 12} 76`, 'none', '#5b6280', 1.2));
  s += rect(18, 71, 324, 15, night, 2) + rect(18, 70, 324, 2, 'url(#copper)');

  return s + `<g id="masts">${masts(data)}</g>`;
}

function masts({ outside }: TowerData) {
  let s = '';
  outside.forEach((o, i) => {
    const scale = mastScale(outside.length);
    const width = mastWidth(outside.length) / scale;
    const { kind, plate, logo } = mastOf(o.key, o.name);
    const off = o.lamp === 'off' || o.lamp === 'unknown';
    const pole = off ? '#6a6f80' : 'var(--mast)';
    const tip = (y: number) => rect(-0.7, y, 1.4, 5, pole) + dot(0, y, 1.3, '#fff3c4');
    const carried = `<g ${off ? 'filter="saturate(0) brightness(.75)"' : ''}>`;
    let top: string, aerial: number;
    if (kind === 'dish') {
      aerial = -37;
      top =
        path('M-5 0L0 -11L5 0', 'none', pole, 1.4) +
        rect(-1.4, -13, 2.8, 13, pole) +
        tip(aerial) +
        dot(0, -21.5, 11.6, night) +
        dot(0, -21.5, 11, 'url(#copper)') +
        `${carried}${dot(0, -21.5, 9.9, plate)}${path('M-8.6 -24.5A9.1 9.1 0 0 1 8.6 -24.5', 'none', '#ffffff55', 0.9)}${at(0, -21.5, logo)}</g>`;
    } else if (kind === 'pole') {
      aerial = -41;
      top =
        tip(aerial) +
        rect(-7, -36.5, 14, 36.5, night, 3) +
        `${carried}${rect(-6, -35.5, 12, 35.5, plate, 2.2)}${rect(-6, -35.5, 1.6, 35.5, '#ffffff33', 0.8)}${at(0, -19, logo)}</g>` +
        rect(-8.5, -3.4, 17, 3.4, 'url(#copper)', 0.8);
    } else {
      aerial = -38;
      top =
        rect(-0.9, -36, 1.8, 18, pole) +
        path('M-5 -23H5M-4 -27.5H4M-3 -32H3', 'none', pole, 1.1) +
        dot(0, aerial, 1.3, '#fff3c4') +
        rect(-11.3, -19, 22.6, 19, night, 2.6) +
        `${carried}${rect(-10.3, -18, 20.6, 17.4, plate, 1.8)}${rect(-10.3, -18, 20.6, 1.2, '#ffffff40', 0.6)}${at(0, -9, logo)}</g>`;
    }
    let m = `<g ${o.lamp === 'fail' ? 'transform="rotate(7)"' : ''}>${top}</g>`;
    if (o.lamp === 'ok' || o.lamp === 'warn')
      m += at(
        0,
        aerial,
        repeat(2, (j) =>
          cls('wave', dot(0, 0, 6, 'none', `stroke="${o.lamp === 'warn' ? gold : teal}" stroke-width=".7"`), `animation-delay:${j * 1.1 + (i % 3) * 0.4}s`),
        ),
      );
    if (o.lamp === 'fail') m += `<g class="spark">${path('M7 -34l4 -3l-1 4l4 -2', 'none', gold, 0.9)}${path('M-6 -31l-4 -2l2 3', 'none', '#ffe37a', 0.8)}</g>`;
    m += rect(-6, 2.5, 12, 8.5, night, 2, 'stroke="#5b6280" stroke-width=".7"') + dot(0, 6.7, 2.9, '', `class="lamp ${o.lamp}"`);
    m += rect(-width / 2 + 0.5, -42, width - 1, 55, 'transparent', 2, 'class="hit"');
    s += `<g id="room-ext-${o.key}" class="room mast ${o.busy ? 'busy' : ''}" data-ext="${o.key}" tabindex="0" role="button" aria-label="${o.name}, ${stateOf(o)}" transform="translate(${mastX(i, outside.length)} 72) scale(${scale})">${m}</g>`;
  });
  return s;
}

const bushingX = (slot: number, count: number) => (count === 1 ? 172.3 : 136 + (slot * 72.6) / (count - 1));
/** Where the cable of each mast ends, and its way there: by hand for the 13 there are, calculated for any other number. */
function leadsOf(count: number): [number, string][] {
  const leads: [number, string][] = [
    [3, 'C31 109 116 118 132 84 C148 53 89 64 118 85'],
    [0, 'C60 115 131 68 117 103 C108 126 78 87 111 85'],
    [5, 'C85 100 157 55 155 79 C151 106 120 83 145 79'],
    [2, 'C107 75 84 100 128 95 C169 90 132 55 125 71'],
    [7, 'C129 83 144 114 172 83 C202 51 142 62 165 82'],
    [1, 'C170 77 176 91 142 83 C112 76 129 50 146 68'],
    [10, 'C194 79 208 92 230 77 C259 54 210 53 213 77'],
    [4, 'C220 103 166 57 173 72 C189 107 225 66 190 63'],
    [11, 'C257 86 209 70 236 91 C261 114 282 66 251 72'],
    [6, 'C282 96 205 113 204 84 C203 56 246 76 214 86'],
    [9, 'C306 99 241 96 246 86 C254 58 287 95 241 97'],
    [8, 'C327 115 256 49 230 80 C211 105 273 120 242 86'],
    [12, 'C333 97 283 110 280 86 C278 62 304 62 300 80 C295 101 246 101 238 82'],
  ];
  if (count === leads.length) return leads;
  return Array.from({ length: count }, (_, i) => {
    // Neighbors change places, so that the cables cross.
    const slot = i % 2 === 1 ? i - 1 : Math.min(i + 1, count - 1);
    const x = mastX(i, count),
      jack = transformerOffset + bushingX(slot, count);
    const middle = x + (jack - x) * 0.45,
      sag = 98 + ((i * 5) % 4) * 5,
      rise = 58 + ((i * 3) % 4) * 5;
    return [
      slot,
      `C${x} ${sag} ${middle} ${sag + 6} ${middle} ${(sag + rise) / 2} C${middle} ${rise} ${x + (jack - x) * 0.8} ${rise} ${x + (jack - x) * 0.85} 80`,
    ];
  });
}
/** One continuous path per provider, also used to trace the selected route. */
function powerLines(data: TowerData) {
  const leads = leadsOf(data.outside.length);
  return leads
    .map(([slot, curve], i) => {
      const x = mastX(i, leads.length),
        jack = transformerOffset + bushingX(slot, leads.length);
      const d = `M${x} 47 ${curve} Q${jack} ${64 + (i % 4) * 7} ${jack} 106`;
      return (
        `<g id="lead-${data.outside[i].key}">` +
        path(d, 'none', '#0b1021', 6.4) +
        path(d, 'none', mastOf(data.outside[i].key, data.outside[i].name).cable, 4.2) +
        path(d, 'none', '#ffffff40', 1, 'transform="translate(0 -1)"') +
        rect(x - 3.6, 46, 7.2, 7, night, 1) +
        rect(x - 3.6, 50, 7.2, 1.5, steelLight) +
        '</g>'
      );
    })
    .join('');
}

export function electrician() {
  // Facing left, with a meter on his belt and a probe held up to the panel.
  const yellow = '#ffda19',
    orange = '#f58a32';
  let s = oval(0, 0, 10, 1.3, '#0006');
  s += path('M-2 -12L-4 -1M2 -12L4 -1', 'none', '#263752', 4) + rect(-8, -3, 7, 3, night, 1) + rect(0, -3, 7, 3, night, 1);
  s += rect(-6, -24, 12, 14, orange, 3) + rect(-6, -16, 12, 2, '#fff5b4') + rect(-6, -12, 13, 3, '#533742', 1) + rect(3, -13, 5, 7, brass, 1);
  s += dot(-2, -28, 5, '#f6b385') + rect(0, -29, 3, 5, '#59392e', 1) + dot(-5, -28, 0.8, night) + dot(-6.5, -26.5, 1, '#f6b385');
  s +=
    path('M-9 -30Q-9 -37 -2 -37Q5 -37 5 -30Z', yellow, '#b7751b', 0.7) +
    rect(-11, -31, 17, 2.4, yellow, 1) +
    rect(-4, -38, 3, 7, '#ffb20e', 1) +
    path('M-8 -32Q-8 -35 -5 -35', 'none', '#fff6a1', 1.3);
  s += rect(-9, -16, 6, 9, yellow, 1) + rect(-8, -15, 4, 3, night, 0.4) + dot(-6, -10, 1, steel);
  s += path('M-6 -8C-13 6 -19 -15 -13 -21', 'none', '#ee624d', 1.2);
  s += at(
    1,
    -21,
    cls(
      'inspect',
      path('M0 0L-6 4L-14 -1', 'none', '#37537a', 4) +
        dot(-14, -1, 2.3, '#ffe5ac') +
        path('M-13 0L-18 -4', 'none', '#e45139', 2.5) +
        path('M-18 -4L-21 -6', 'none', ivory, 1),
    ),
  );
  return at(227, 174, s);
}

const bushings = ({ outside }: TowerData) =>
  repeat(outside.length, (i) =>
    at(bushingX(i, outside.length), 100, rect(-1.6, 0, 3.2, 11, night) + repeat(3, (j) => rect(-2.6, j * 3, 5.2, 1.8, '#c0d0ce', 0.7))),
  );

/** Draws the outside services again, once the hub has said something new about them. */
export function redrawOutside(data: TowerData) {
  const focused = document.activeElement?.closest('.mast')?.id;
  $('#masts').innerHTML = masts(data);
  $('#leads').innerHTML = powerLines(data);
  $('#bushings').innerHTML = bushings(data);
  if (focused !== undefined) document.getElementById(focused)?.focus({ preventScroll: true });
}

export function transformerHouse(data: TowerData) {
  let s = rect(128, 115, 87, 59, '#394254', 2) + path('M128 117L136 106H207L216 117Z', '#535e73', night, 1.4);
  // Porcelain bushings and a shallow copper roof.
  s += `<g id="bushings">${bushings(data)}</g>`;
  s +=
    rect(125, 113, 93, 5, 'url(#copper)', 1) +
    rect(130, 119, 83, 14, night, 1) +
    txt(168, 129, 'Connections', ivory, 9.3, 'middle', 700) +
    lampOf(data, 'connections', 206, 126, 3);
  s += rect(131, 135, 80, 34, night, 1) + rect(126, 169, 91, 5, steel, 1);
  // Cooling fins, exposed windings, and the inspection panel.
  s += repeat(2, (i) => at(135 + i * 16, 139, rect(0, 0, 13, 25, '#464d59', 2) + repeat(8, (j) => rect(-1, 2 + j * 2.7, 15, 2.4, 'url(#copper)', 1))));
  s +=
    rect(169, 137, 19, 30, '#596479', 1) +
    repeat(4, (i) => rect(172, 159 + i * 2, 13, 1, night)) +
    path('M178 139L187 155H170Z', '#ffd447', night, 1) +
    path('M178 143H181L178 148H181L176 153L177 149H175Z', night);
  s += at(200, 143, dot(0, 0, 6, steelLight) + dot(0, 0, 5, ivory) + cls('needle', path('M0 2V-4', 'none', night, 1)) + dot(0, 1, 1, night));
  s += repeat(5, (i) => rect(191 + i * 3.8, 153, 2.5, 9, steel, 0.6) + dot(192.2 + i * 3.8, 155, 1, i === 3 ? gold : teal, 'class="tw"'));
  const outlet = rect(173, 168, 14, 6, night, 1) + rect(175, 169, 10, 2, gold, 1);
  return at(transformerOffset, 0, s + electrician() + rect(125, 107, 111, 67, 'transparent', 2, 'class="hit"')) + outlet;
}

/** The agents' clouds, by the name the journal has for each. */
const CLOUDS: Record<string, { name: string; mark: string; x: number; y: number; delay: number }> = {
  claude: { name: 'Claude', mark: 'claude', x: 32, y: -36, delay: 0 },
  chatgpt: { name: 'ChatGPT', mark: 'openai', x: 126, y: -50, delay: 8 },
  gemini: { name: 'Gemini', mark: 'gemini', x: 218, y: -35, delay: 14 },
  muse: { name: 'Muse', mark: 'muse', x: 303, y: -51, delay: 21 },
};
/** Where the dish catches what the agents send. */
const FOCUS = [292, 100];
/** From an agent's cloud to the dish, seen while it uses a tool. */
function beam(agent: string, x: number, y: number): string {
  const d = `M${x} ${y + 8}L${FOCUS.join(' ')}`;
  return `<g id="beam-${agent}" class="agent-beam" pointer-events="none" aria-hidden="true">${path(d, 'none', '#a9f4ff', 5, 'opacity=".25"')}${path(d, 'none', '#f2ffff', 1.4, 'stroke-dasharray="7 9"')}</g>`;
}
export const isAgent = (actor: string | undefined): actor is string => actor !== undefined && CLOUDS[actor] !== undefined;

// The high and low edges of each impression follow the same light as the cloud.
export function agentCloud(name: string, mark: string, x: number, y: number, delay: number) {
  const mirrored = mark === 'openai';
  const shape =
    'M-42 6Q-40 1 -33 2Q-30 -6 -21 -5Q-16 -18 -6 -15C3 -24 17 -16 18 -8Q29 -10 32 0Q41 -1 43 6Q39 10 29 9Q22 13 10 10Q-3 14 -14 10Q-27 12 -30 9Q-41 10 -42 6Z';
  const cloud =
    path(shape, 'url(#cloudPearl)') +
    path('M-33 2Q-30 -6 -21 -5Q-16 -18 -6 -15C3 -24 17 -16 18 -8', 'none', '#ffffff8a', 1.3) +
    path('M-41 7Q-34 2 -26 5Q-21 -4 -13 0Q-19 1 -20 7Z M15 5Q23 -5 29 3Q36 1 43 6Z', '#ffffff59') +
    oval(-28, 11, 19, 0.65, '#fff8') +
    oval(32, 8, 18, 0.8, '#fffb') +
    oval(41, 12, 5, 0.55, '#fff8');

  const relief = (color: string) => at(0, -3, `<g mask="url(#${mark}-mask)">${rect(-12, -12, 24, 24, color)}</g>`);
  return at(
    x,
    y,
    cls(
      'agent-cloud',
      `<title>${name}</title><g transform="scale(${mirrored ? -1 : 1} 1)">${cloud}</g>` + at(0, 1.1, relief('#ffffffcc')) + relief('var(--cloud-shadow)'),
      `animation-delay:-${delay}s`,
    ),
    `role="img" aria-label="${name}"`,
  );
}
export function dexGuard() {
  const shell = '#222332',
    blue = 'url(#dexSteel)',
    edge = '#0e1424';
  // Keep the original blue glyph, replacing its fixed centre with a movable lens.
  const head =
    dot(0, 0, 11.1, shell, 'stroke="#101626" stroke-width=".8"') +
    `<image href="${dex}" x="-11.207" y="-10.778" width="22.4" height="21.8"/>` +
    dot(0, 0, 3.35, shell) +
    cls('lens', dot(0, 0, 3.3, '#f04d5c') + dot(-1, -1, 0.6, '#ffadae'));
  // Bevelled blue steel with a light-catching lower edge on each engraved letter.
  const body =
    rect(-5, -28, 10, 17, edge, 2) +
    rect(-4, -14, 8, 2, 'url(#dexJoint)', 0.7) +
    path('M-9 -25L-6 -27H6L9 -25L7 -16L4 -13H-4L-7 -16Z', blue, edge, 1) +
    path('M-8 -24L-6 -25H6L8 -24M-7 -23L-6 -18', 'none', '#a8e3ff', 0.65) +
    path('M-7 -17L-4 -14H4L7 -17L4 -16H-4Z', '#163958') +
    repeat(2, (i) => dot(i ? 6.6 : -6.6, -23.4, 0.58, edge)) +
    txt(0, -17.85, 'DEX', '#b8e4fc', 5.5, 'middle', 900) +
    txt(0, -18.35, 'DEX', '#10273d', 5.5, 'middle', 900);
  const limbs = [-1, 1]
    .map(
      (side) =>
        at(
          side * 3.6,
          -13,
          cls(
            'thigh',
            rect(-1.9, -1, 3.8, 8, edge, 1) +
              rect(-1.7, 0, 3.4, 4, 'url(#dexJoint)', 1) +
              at(
                0,
                6,
                cls(
                  'shin',
                  rect(-2.4, 0, 4.8, 6, blue, 1) +
                    dot(0, 0, 2, edge) +
                    dot(0, 0, 0.9, '#659bc2') +
                    at(0, 5, cls('foot', rect(-3, -0.6, 6, 2.6, edge, 1) + rect(-2, -0.7, 4, 1, blue, 0.5))),
                ),
              ),
          ),
        ) +
        at(
          side * 9.5,
          -24,
          cls(
            'shoulder',
            rect(-1.9, 0, 3.8, 7, 'url(#dexJoint)', 1) +
              dot(0, 0, 3.3, blue, 'stroke="#0e1424" stroke-width=".7"') +
              dot(0, 0, 1.3, edge) +
              dot(0, 0, 0.7, '#91ceec') +
              at(0, 6, cls('elbow', rect(-2.3, 0, 4.6, 6, blue, 1.5) + dot(0, 0, 1.8, shell) + dot(0, 6, 2, edge))),
          ),
        ),
    )
    .join('');
  return (
    '<g id="patrol" transform="translate(49 178) scale(.84)" pointer-events="none" aria-hidden="true">' +
    oval(0, 0, 11, 1.5, '#0006') +
    cls('chassis', limbs + body + at(0, -37.5, cls('scanner', head))) +
    '</g>'
  );
}

export function patrolAnimation(tower: Tower) {
  const guard = $('#patrol');
  const parts = Object.fromEntries(
    ['thigh', 'shin', 'foot', 'shoulder', 'elbow', 'scanner', 'lens', 'chassis'].map((name) => [name, guard.querySelectorAll('.' + name)]),
  );
  const rotate = (part: string, i: number, degrees: number) => set(parts[part][i], 'transform', `rotate(${degrees})`);
  const stops = { admin: 49, agents: 306 };
  let x = stops.admin,
    target = stops.agents,
    wait = 2000,
    phase = 0,
    checking = false,
    green = 0;

  function signIn(key: keyof typeof stops) {
    target = stops[key];
    checking = true;
    wait = green = 0;
    if (tower.reduced) x = target;
  }

  function tick(dt: number) {
    const speed = checking ? 0.093 : 0.032;
    const distance = wait > 0 ? 0 : Math.min(Math.abs(target - x), speed * dt);
    wait = Math.max(0, wait - dt);
    green = Math.max(0, green - dt);
    x += Math.sign(target - x) * distance;
    phase += (distance * Math.PI) / (checking ? 13 : 10);
    if (x === target) {
      if (checking) green = 1150;
      checking = false;
      wait = 2000;
      target = x === stops.admin ? stops.agents : stops.admin;
    }
    guard.classList.toggle('accepted', green > 0);
    set(guard, 'transform', `translate(${x} 178) scale(.84)`);
    if (tower.reduced) return;
    const direction = Math.sign(target - x);
    const scan = wait / 2000;
    const gaze = direction * Math.cos(Math.PI * scan);
    rotate('scanner', 0, gaze * 9);
    set(parts.lens[0], 'transform', `translate(${gaze * 2.35} ${-2.2 * Math.sin(Math.PI * scan) + 0.45 * Math.sin(phase / 3)})`);

    // Opposite arm and leg swings. Bend the knee on the returning step
    // and counter-rotate the boot so its sole stays parallel to the roof.
    const stride = wait ? 0 : Math.sin(phase);
    set(parts.chassis[0], 'transform', `translate(0 ${Math.abs(stride) * (checking ? 1.8 : 1)})`);
    for (let i = 0; i < 2; i++) {
      const side = i ? 1 : -1;
      const swing = side * stride * direction;
      const knee = wait ? 0 : direction * Math.max(0, -side * Math.cos(phase)) * (checking ? 72 : 42);
      const hip = swing * (checking ? 39 : 28) - knee * 0.55;
      rotate('thigh', i, hip);
      rotate('shin', i, knee);
      rotate('foot', i, -hip - knee);
      rotate('shoulder', i, side * 10 - swing * (checking ? 40 : 23));
      rotate('elbow', i, -side * 7 - direction * (checking ? 48 : 10));
    }
  }
  return { tick, signIn };
}

export function gatehouse(data: TowerData) {
  // A low copper canopy and clock above the glazed security entrance.
  let g =
    rect(35, 120, 83, 54, 'url(#shell)', 2) +
    path('M30 124L42 114H111L123 124Z', steel, night, 1.2) +
    repeat(9, (i) => path(`M${44 + i * 8} 115L${36 + i * 10} 123`, 'none', steelLight, 0.8)) +
    rect(30, 123, 93, 3, 'url(#copper)', 1) +
    dot(76.5, 117, 9, brassLight) +
    clockFace(76.5, 117, 6.5) +
    rect(38, 127, 77, 10, night, 1) +
    txt(76.5, 134, 'ADMINISTRATION', '#efd5a2', 5.5, 'middle', 700, 'letter-spacing="1.15"');
  for (const x of [40, 94]) {
    g +=
      rect(x, 139, 19, 24, night, 1) +
      rect(x + 1.5, 140, 16, 21, 'url(#lodgeWindow)') +
      path(`M${x + 9.5} 140V161M${x + 1} 147H${x + 18}`, 'none', steel, 1.4) +
      rect(x - 1, 162, 21, 2, steelLight, 0.6) +
      repeat(3, (i) => rect(x + 2, 166 + i * 2, 15, 1, night));
  }
  g +=
    rect(61, 138, 31, 34, night, 2) +
    rect(63, 139, 27, 2, 'url(#copper)') +
    repeat(2, (i) =>
      at(
        63 + i * 14,
        142,
        rect(0, 0, 13, 28, steel, 0.6) +
          rect(1.4, 1, 10.2, 18, 'url(#sky)', 0.5) +
          path('M3 13L9 4', 'none', '#ffffff42', 1.3) +
          rect(1.5, 21, 10, 5, night, 0.5) +
          rect(i ? 1 : 10, 14, 1.8, 6, brassLight, 1),
      ),
    ) +
    rect(89, 148, 7, 11, night, 1) +
    lampOf(data, 'admin', 92.5, 151.5, 2) +
    rect(90.5, 156, 4, 0.9, steelLight) +
    rect(58, 170, 37, 4, steelLight, 1) +
    rect(56, 172, 41, 2, steel);
  return g + rect(30, 106, 94, 68, 'transparent', 3, 'class="hit"');
}

export function roof(data: TowerData) {
  let s = Object.entries(CLOUDS)
    .map(([agent, { name, mark, x, y, delay }]) => agentCloud(name, mark, x, y, delay) + beam(agent, x, y))
    .join('');
  s += at(0, -rigHeight, gantry(data));
  s += [24, 336].map((x) => rect(x - 2.4, ROOF - rigHeight, 4.8, rigHeight, '#4c5270')).join('');
  s += `<g id="leads">${powerLines(data)}</g>`;
  s += path('M24 161H336M24 166H336', 'none', steel, 1) + repeat(26, (i) => rect(24 + i * 12, 161, 1, 14, steel));
  s += `<g ${openable('admin', labelOf(data, 'admin'))}>${gatehouse(data)}</g>`;
  s += `<g ${openable('connections', labelOf(data, 'connections'))}>${transformerHouse(data)}</g>`;
  // The shared MCP dish pivots at the bearing above the lattice mast.
  let c =
    oval(292, 174, 26, 2, '#0005') +
    path('M274 174L292 140L310 174M280 162H304M285 153H299M280 162L303 174M304 162L281 174', 'none', night, 3) +
    path('M274 174L292 140L310 174M280 162H304M285 153H299M280 162L303 174M304 162L281 174', 'none', steelLight, 1.5) +
    rect(269, 171, 46, 3, 'url(#copper)', 1);
  const bowl =
    path('M-36 -30Q-30 -3 0 0Q30 -3 36 -30Z', 'url(#dishMetal)', night, 1.6) +
    path('M-33 -26Q-26 -12 -16 -9M33 -26Q26 -12 16 -9', 'none', steelLight, 1.3) +
    oval(0, -30, 36, 7, 'url(#copper)', 'stroke="#25283f" stroke-width="1.5"') +
    oval(0, -30, 34, 5.6, 'url(#shell)', 'stroke="#dfae71" stroke-width="1.6"') +
    path('M-25 -28L0 -47L25 -28M0 -47V-28', 'none', steelLight, 1.7) +
    rect(-4, -50, 8, 7, night, 2) +
    rect(-3, -48, 6, 3, 'url(#copper)', 1) +
    lampOf(data, 'agents', 0, -50, 2.4) +
    repeat(2, (i) => at(0, -50, cls('wave', path('M-8 -5Q0 -13 8 -5', 'none', '#fff3d4', 1.2), `animation-delay:-${i * 1.1}s`))) +
    txt(0, -8.7, 'MCP', night, 13, 'middle', 900) +
    txt(0, -9.6, 'MCP', '#ffe0a4', 13, 'middle', 900);
  c += at(292, 150, cls('dish', bowl)) + dot(292, 150, 5, night) + dot(292, 150, 3, brassLight) + dot(292, 150, 1.4, steel);
  s += `<g pointer-events="none" class="agent-dish">${c}</g>`;
  const antennaHit = rect(245, 88, 97, 87, 'transparent', 3, 'class="hit"');
  s += `<g ${openable('agents', labelOf(data, 'agents'))}>${antennaHit}</g>`;
  s += rect(16, ROOF - 2, 328, 10, '#4a4f68', 2) + rect(16, ROOF - 2, 328, 2, '#7a809c') + repeat(20, (i) => dot(24 + i * 16.4, ROOF + 4, 0.8, '#ffffff33'));
  return s + dexGuard();
}
