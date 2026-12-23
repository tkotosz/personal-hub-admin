import claude from './icons/claude.svg';
import gemini from './icons/gemini.svg';
import openai from './icons/openai.svg';
import { lodgeArt } from './activities.ts';
import { animeArt } from './anime.ts';
import { basementRoom } from './basement.ts';
import { billingArt } from './billing.ts';
import { brainArt } from './brain.ts';
import { cinemaArt } from './cinema.ts';
import { controlRoom } from './control-room.ts';
import type { RoomKey, TowerData } from './demo.ts';
import { terminal, wire } from './figures.ts';
import { gamingArt } from './gaming.ts';
import { inventoryArt } from './inventory.ts';
import { CEIL, CORE_IN, CORE_TOP, FLOORS, GROUND, H, MACHINES, PORTS, ROOF, skyHeight, WIRE_L, WIRE_R } from './layout.ts';
import { libraryArt } from './library.ts';
import { liftShaft, liftStructure } from './lifts.ts';
import { mailroomArt } from './mailroom.ts';
import { morningArt } from './morning.ts';
import { dispatchArt } from './notifier.ts';
import { roof } from './roof.ts';
import { type RoomArt, shell } from './room.ts';
import { dot, gold, grad, night, oval, path, rand, rect, repeat, W } from './svg.ts';
import { flightArt, syncPad } from './sync.ts';
import { workshopBoard } from './workshop.ts';

/** The marks on the clouds, by the name of their mask. */
const MARKS = { claude, openai, gemini };

/** What is inside each room that has walls of its own. */
const ART: Partial<Record<RoomKey, (data: TowerData) => RoomArt>> = {
  brain: brainArt,
  mail: () => mailroomArt,
  activities: () => lodgeArt,
  library: () => libraryArt,
  cinema: () => cinemaArt,
  gaming: () => gamingArt,
  anime: () => animeArt,
  bills: () => billingArt,
  inventory: () => inventoryArt,
  morning: () => morningArt,
};

/** The whole tower as one SVG. */
export function draw(data: TowerData): string {
  let s = `<svg id="svg" viewBox="-25 ${-skyHeight} ${W + 50} ${H + skyHeight}" xmlns="http://www.w3.org/2000/svg" shape-rendering="geometricPrecision">`;
  s += `<defs>
    ${Object.entries(MARKS)
      .map(
        ([mark, image]) => `<mask id="${mark}-mask" mask-type="alpha" maskUnits="userSpaceOnUse" x="-12" y="-12" width="24" height="24">
      <image href="${image}" x="-10" y="-10" width="20" height="20"/>
    </mask>`,
      )
      .join('')}
    ${grad('cloudPearl', 'var(--cloud-top)', 'var(--cloud-mid)', 'var(--cloud-edge)')}
    ${grad('dishMetal', '#79869c', '#505e74', '#354155', '#20273d')}
    <linearGradient id="dexSteel" x2="1" y2=".22">
      <stop stop-color="#214267"/><stop offset=".18" stop-color="#459cd3"/>
      <stop offset=".36" stop-color="#86caed"/><stop offset=".56" stop-color="#449fd8"/>
      <stop offset=".88" stop-color="#23547f"/><stop offset="1" stop-color="#589bd1"/>
    </linearGradient>
    <linearGradient id="dexJoint" x2="1" y2="0">
      <stop stop-color="#142539"/><stop offset=".36" stop-color="#899fb6"/><stop offset="1" stop-color="#1b2c47"/>
    </linearGradient>
    ${grad('lodgeWindow', '#ffe9aa', '#e9a268', '#895050')}
    ${grad('socketSteel', '#d2d7e8', '#8791aa', '#47516c', '#252a40')}
    ${grad('copper', '#ffe4a3', '#c18a54', '#714549')}
    <linearGradient id="liftColumn">
      <stop stop-color="#161b30"/><stop offset=".22" stop-color="#777e98"/>
      <stop offset=".6" stop-color="#464e6a"/><stop offset="1" stop-color="#25293d"/>
    </linearGradient>
    <linearGradient id="liftDoor">
      <stop stop-color="#343c55"/><stop offset=".65" stop-color="#69718a"/>
      <stop offset="1" stop-color="#485068"/>
    </linearGradient>
    ${grad('liftGlass', '#867566', '#43465f', '#20273e')}
    ${grad('glass', '#ffffff60', '#ffffff00', '#f7e8ff20')}
    ${grad('workshop', '#1b1f31', '#393044', '#242337')}
    ${grad('shell', '#303651', '#141a31')}
    ${grad('sky', '#8ecdf0', '#cfeaff')}
    ${grad('frame', '#ba976e', '#534862', '#292940')}
    ${grad('wall', '#4a5170', '#3a405b')}
    ${grad('pink', '#ffc6ae', '#ff869a', '#ba4778')}
    ${grad('lilacb', '#e5ddff', '#a99be0', '#6a5cb0')}
    ${grad('gemini-liquid', '#ff9fb488', '#c2416ecc')}
    ${grad('azure', '#d9f3ff', '#76b3ff', '#4266dc')}
    ${grad('owner-liquid', '#8fcfff99', '#283e96dd')}
    <radialGradient id="azureGlow"><stop stop-color="#6fbaff"/><stop offset="1" stop-color="#497eff" stop-opacity="0"/></radialGradient>
    ${grad('mint', '#caffef', '#68dac8', '#299392')}
    ${grad('chatgpt-liquid', '#85efdf88', '#10666dcc')}
    <radialGradient id="violetGlow"><stop stop-color="#ae7aff"/><stop offset="1" stop-color="#835df2" stop-opacity="0"/></radialGradient>
    ${grad('claude-liquid', '#bfb4f088', '#4a3c8fcc')}
    ${grad('cone', '#ffe9b05a', '#ffe9b000')}
    ${grad('shadeTop', '#00000040', '#00000000')}
    ${grad('earth', '#3b2a2a', '#21181c')}
    <pattern id="boardPixels" patternUnits="userSpaceOnUse" width="2" height="2">
      <circle cx="1" cy="1" r=".45" fill="#ffb951" opacity=".15"/>
    </pattern>
    <pattern id="hazard" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="3" height="6" fill="#ffc46b"/><rect x="3" width="3" height="6" fill="#1d1a22"/></pattern>
    ${grad('plasma', '#ffd08a', '#ff8a4c', '#ff5a5f')}
    <linearGradient id="beam" x2="1" y2="0"><stop stop-color="#53d5c6" stop-opacity=".2"/><stop offset=".5" stop-color="#f2fffd"/><stop offset="1" stop-color="#53d5c6" stop-opacity=".2"/></linearGradient>
    <radialGradient id="plasmaGlow"><stop stop-color="#ffb070" stop-opacity=".55"/><stop offset="1" stop-color="#ff6f5a" stop-opacity="0"/></radialGradient>
    <radialGradient id="sphereGlow"><stop stop-color="#7ff0e0" stop-opacity=".5"/><stop offset="1" stop-color="#53d5c6" stop-opacity="0"/></radialGradient>
    <radialGradient id="light"><stop stop-color="#ffac84"/><stop offset=".3" stop-color="#fa6587" stop-opacity=".55"/><stop offset="1" stop-color="#fd4277" stop-opacity="0"/></radialGradient>
    <radialGradient id="scorch"><stop stop-color="#07040a"/><stop offset=".58" stop-color="#100812"/><stop offset="1" stop-color="#20161c" stop-opacity="0"/></radialGradient>
    <radialGradient id="sunHalo">
      <stop stop-color="#fff28a"/><stop offset=".48" stop-color="#ff951f" stop-opacity=".85"/>
      <stop offset=".71" stop-color="#ff5221" stop-opacity=".32"/><stop offset="1" stop-color="#ff4422" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="coreSphere" cx=".5" cy=".5" r=".5" fx=".31" fy=".26">
      <stop stop-color="#fffdd8"/><stop offset=".24" stop-color="#fff291"/>
      <stop offset=".54" stop-color="#ffad25"/><stop offset=".79" stop-color="#ff5625"/>
      <stop offset=".92" stop-color="#d03227"/><stop offset="1" stop-color="#ffb541"/>
    </radialGradient>
    <!-- The shallow arc is only 3 units wide. Give the blur room beyond its stroke. -->
    <filter id="arcGlow" filterUnits="userSpaceOnUse" x="-14" y="-28" width="32" height="56">
      <feGaussianBlur stdDeviation="2.6"/>
    </filter>
    <filter id="neonGlow" x="-30%" y="-60%" width="160%" height="220%"><feGaussianBlur stdDeviation="2.2" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
  </defs>`;
  // Earth
  s +=
    rect(-25, GROUND, W + 50, H - GROUND, 'url(#earth)') +
    rect(-25, GROUND, W + 50, 3, '#4d6b43') +
    repeat(60, () => rect(rand(W), GROUND - 2, 1, 2 + rand(3), '#5e8452'));
  s += repeat(34, () => oval(rand(W), GROUND + 12 + rand(H - GROUND - 12), 1.4 + rand(3), 1 + rand(2), '#4a3636'));
  // The tower's body, the wires behind the rooms, the rooms
  s += rect(16, ROOF, 328, GROUND - ROOF + 2, '#20243a', 2);
  s += liftStructure(0) + liftStructure(1);
  s += towerWires();
  s += roof(data);
  for (const [y, h, rooms] of FLOORS) {
    if (y === CORE_TOP) s += controlRoom(data, y, h);
    else for (const [key, box] of rooms) s += shell(data, key, box.x, y, box.w, h, ART[key]!(data));
    s += slab(y + h);
  }
  s += basementRoom(data);
  s += `<g pointer-events="none">${roomWires()}${distribution()}</g>`;
  s += '<g id="packets" pointer-events="none"></g>';
  s += liftShaft(0) + liftShaft(1) + dispatchArt(data) + syncPad() + flightArt();
  // Suspend the board in front of the routes and their moving pulses.
  s += '<g id="trace" pointer-events="none"></g>' + workshopBoard(data) + '</svg>';
  return s;
}
export const slab = (y: number) =>
  rect(16, y, 328, 8, '#4a4f68', 1) + rect(16, y, 328, 1.5, '#7a809c') + repeat(14, (i) => dot(28 + i * 22.6, y + 4.6, 0.8, '#ffffff33'));

export function towerWires() {
  let s = wire(PORTS.connections.slice(0, 3));
  for (const x of [WIRE_L, WIRE_R])
    s += wire([
      [x, ROOF + 4],
      [x, CEIL],
    ]);
  const elsewhere: RoomKey[] = [...MACHINES, 'journal', 'admin', 'agents', 'core', 'connections', 'automations'];
  for (const key of Object.keys(PORTS) as RoomKey[]) {
    if (elsewhere.includes(key)) continue;
    const branch = PORTS[key].slice(0, 2);
    s += wire(branch) + terminal(branch[1]);
  }
  return s;
}
// Gold lines show access to credentials. The grey wires carry broker events.
export const consumers = ['mail', 'activities', 'sync', 'notifier', 'files'] as const;
export function distribution() {
  let s = '';
  for (const key of consumers) {
    const [x, y] = PORTS[key][0];
    const side = x < 180 ? 4 : 356;
    const [pinX, pinY] = key === 'files' ? [x + 6, y] : key === 'sync' || key === 'notifier' ? [side, y] : [x, y - 6];
    const d = key === 'files' ? `M180 168V180H4V${CEIL - 6}H${pinX}V${pinY}` : `M180 168V180H${side}V${pinY}H${pinX}`;
    s +=
      `<g id="feed-${key}">` +
      path(d, 'none', '#281f31', 4) +
      path(d, 'none', '#e4a95c', 1.8) +
      dot(pinX, pinY, 3, night) +
      dot(pinX, pinY, 1.8, gold) +
      '</g>';
  }
  return s;
}

export function roomWires() {
  let s =
    wire([
      [WIRE_L, CEIL],
      [WIRE_R, CEIL],
    ]) + wire(PORTS.journal.slice(0, 2));
  for (const x of [WIRE_L, WIRE_R]) {
    s += terminal([x, CORE_IN]);
  }
  for (const key of MACHINES) {
    const [pin, junction] = PORTS[key];
    s += wire([junction, pin]) + terminal(junction) + terminal(pin);
  }
  return s;
}
