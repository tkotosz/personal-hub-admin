import { count, hoursMinutes, km, sportName, when } from '@tkotosz/adventure-kit/words';
import { sayIn } from './entries.ts';
import { counted, facts, reading, row, rows } from './reading.ts';
import type { RoomDefinition, RoomDrive } from './room.ts';
import { event, link } from './routes.ts';
import { $, set } from './dom.ts';
import { lampFix } from './figures.ts';
import { at, brassLight, coral, dot, gold, ivory, night, oval, path, rect, repeat, steelLight, teal, txt } from './svg.ts';
import type { Tower } from './tower.ts';

type Kit = 'bike' | 'hike' | 'ski' | 'run' | 'swim';
/** What the screen shows behind the track: the hills, a lake, a pool, or how hard it was. */
type Ground = 'land' | 'lake' | 'pool' | 'power';
/** Distances in km and durations in minutes. */
type Outing = { name: string; km: number; min: number; kit: Kit; ground: Ground; track?: string; climb?: number; watts?: number };

type Point = { latitude: number | null; longitude: number | null; power: number | null };
type Activity = {
  id: string;
  name: string;
  sport: string;
  startedAt: string;
  durationSeconds: number;
  distanceMeters: number;
  elevationGainMeters: number | null;
};
type Log = { total: number; latest: Activity[]; points: Point[] };

/** The equipment for a sport as Garmin calls it, and where it is done. Somebody walks for a sport the lodge has nothing for. */
export function sceneOf(sport: string): { kit: Kit; ground: Ground } {
  const kit: Kit = /swim/.test(sport)
    ? 'swim'
    : /cycl|bik|ride|bmx/.test(sport)
      ? 'bike'
      : /ski|snowboard/.test(sport)
        ? 'ski'
        : /run|treadmill/.test(sport)
          ? 'run'
          : 'hike';
  if (kit === 'swim') return { kit, ground: /open_water/.test(sport) ? 'lake' : 'pool' };
  return { kit, ground: /indoor|virtual|treadmill/.test(sport) ? 'power' : 'land' };
}
const numbers = (list: (number | null)[]) => list.filter((n) => n !== null);

/** The track as a line on the screen, 122 by 66, north up. Undefined when it was not recorded. */
export function trackOf(points: Point[]): string | undefined {
  const places = points.flatMap(({ latitude, longitude }) => (latitude === null || longitude === null ? [] : [[longitude, latitude]]));
  if (places.length < 2) return undefined;
  const narrow = Math.cos((places[0][1] * Math.PI) / 180);
  const xs = places.map(([x]) => x * narrow),
    ys = places.map(([, y]) => -y);
  const [left, right, top, bottom] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const scale = Math.min(102 / (right - left || 1e-9), 48 / (bottom - top || 1e-9));
  const place = (_: unknown, i: number) =>
    `${(61 + (xs[i] - (left + right) / 2) * scale).toFixed(1)} ${(33 + (ys[i] - (top + bottom) / 2) * scale).toFixed(1)}`;
  return 'M' + places.map(place).join('L');
}
/** How hard it was, from left to right. */
function powerOf(points: Point[]): string | undefined {
  const watts = numbers(points.map(({ power }) => power));
  if (watts.length < 2) return undefined;
  const top = Math.max(...watts, 1);
  return 'M' + watts.map((w, i) => `${(6 + (110 * i) / (watts.length - 1)).toFixed(1)} ${(58 - (44 * w) / top).toFixed(1)}`).join('L');
}
export function outingOf({ latest: [activity], points }: Log): Outing | null {
  if (activity === undefined) return null;
  const { kit, ground } = sceneOf(activity.sport);
  const watts = numbers(points.map(({ power }) => power));
  return {
    name: activity.name,
    km: activity.distanceMeters / 1000,
    min: activity.durationSeconds / 60,
    kit,
    ground,
    climb: activity.elevationGainMeters ?? undefined,
    watts: ground === 'power' && watts.length > 0 ? Math.round(watts.reduce((a, b) => a + b, 0) / watts.length) : undefined,
    track: ground === 'power' ? powerOf(points) : ground === 'pool' ? undefined : trackOf(points),
  };
}

const lodgeReading = (() => {
  /** A track never changes: it is only asked for once. */
  let track: { id: string; points: Point[] } | null = null;
  return reading<Log>({
    needs: ['activities', 'activity', 'activityTotals'],
    async load(ask) {
      const { activities, totals } = await ask<{ activities: { nodes: Activity[] }; totals: { count: number }[] }>(
        `query BaseActivities { activities(first: 5) { nodes { id name sport startedAt durationSeconds distanceMeters elevationGainMeters } }
          totals: activityTotals(groupBy: ALL) { count } }`,
      );
      const last = activities.nodes[0];
      if (last !== undefined && track?.id !== last.id) {
        const { activity } = await ask<{ activity: { track: { points: Point[] } | null } | null }>(
          'query BaseTrack($id: ID!) { activity(id: $id) { track(maxPoints: 240) { points { latitude longitude power } } } }',
          { id: last.id },
        );
        track = { id: last.id, points: activity?.track?.points ?? [] };
      }
      return { total: totals[0]?.count ?? 0, latest: activities.nodes, points: last === undefined ? [] : track!.points };
    },
    sign: ({ total }) => counted(total, 'activity', 'activities'),
    details({ latest }) {
      const [last, ...before] = latest;
      if (last === undefined) return '<p>None yet.</p>';
      const line = (a: Activity) =>
        [sportName(a.sport), a.distanceMeters > 0 ? km(a.distanceMeters) : '', hoursMinutes(a.durationSeconds), when(a.startedAt)].filter(Boolean).join(' · ');
      const page = ({ id }: Activity) => `/activities?activity=${id}`;
      return (
        rows('The last one', [row(page(last), last.name, `${sportName(last.sport)} · ${when(last.startedAt)}`)]) +
        facts([
          ...(last.distanceMeters > 0 ? [[km(last.distanceMeters), 'Distance'] as [string, string]] : []),
          [hoursMinutes(last.durationSeconds), 'Time'],
          ...(last.elevationGainMeters ? [[`${count(last.elevationGainMeters)} m`, 'Ascent'] as [string, string]] : []),
        ]) +
        rows(
          'Before that',
          before.map((activity) => row(page(activity), activity.name, line(activity))),
        )
      );
    },
  });
})();

// Invented ones, to see the lodge's other equipment.
export const outings: Record<string, Outing> = {
  cycling: {
    name: 'Cycling',
    km: 42.1,
    min: 116,
    climb: 384,
    kit: 'bike',
    ground: 'land',
    track: 'M13 54L24 45L21 38L37 29L45 33L50 25L60 23L68 15L86 21L96 16L109 26L101 33L87 34L75 46L61 43L46 55L29 52L19 58',
  },
  hiking: {
    name: 'Hiking',
    km: 13.6,
    min: 232,
    climb: 862,
    kit: 'hike',
    ground: 'land',
    track: 'M19 54L27 44L33 47L41 40L38 35L51 34L45 29L60 29L54 25L70 20L65 17L80 12L90 15',
  },
  skiing: {
    name: 'Skiing',
    km: 24.8,
    min: 184,
    climb: 1420,
    kit: 'ski',
    ground: 'land',
    track: 'M83 11Q94 14 84 19T80 26T68 32T67 39T52 45L43 43Q38 49 26 54',
  },
  running: {
    name: 'Running',
    km: 8.4,
    min: 46,
    climb: 65,
    kit: 'run',
    ground: 'land',
    track: 'M13 51Q22 45 26 36L39 30L49 32L59 22L83 27L92 35L69 43L54 41L36 54L20 55',
  },
  swimming: { name: 'Pool swim', km: 1.5, min: 36, kit: 'swim', ground: 'pool' },
  openwater: { name: 'Open-water swim', km: 2.2, min: 49, kit: 'swim', ground: 'lake', track: 'M31 49L52 23L90 23L96 37L66 48L36 51' },
  indoor: {
    name: 'Indoor cycling',
    km: 21.3,
    min: 52,
    watts: 187,
    kit: 'bike',
    ground: 'power',
    track: 'M6 57L14 50L17 54L24 43L28 40L31 48L35 25L43 22L46 44L50 42L53 17L61 20L65 43L71 44L76 15L84 17L88 43L92 39L98 19L104 21L110 48L118 53',
  },
};

export function alpineWindow() {
  const mountain = (x: number, y: number, color: string) =>
    at(x, y, path('M-29 31L0 0L29 31Z', color) + path('M-11 12L0 0L13 14L4 10L0 14L-4 8Z', '#fff2dc') + path('M0 0L29 31H6Z', '#1c355339'));
  return (
    rect(-3, -3, 81, 52, '#311f22', 2) +
    rect(0, 0, 75, 46, 'url(#sky)') +
    '<svg width="75" height="46" overflow="hidden">' +
    dot(59, 10, 5, '#ffdf9a') +
    mountain(12, 13, '#8f88a3') +
    mountain(36, 5, '#79829b') +
    mountain(62, 16, '#57657e') +
    path('M0 30Q17 41 36 34T75 28V46H0Z', '#385856') +
    repeat(18, (i) =>
      at(i * 4.5, 47, `<g transform="scale(${0.55 + ((i * 7) % 11) / 14})">` + path('M0 -16L-4 -8H-2L-6 0H6L2 -8H4Z', i % 2 ? '#1a3942' : '#23494a') + '</g>'),
    ) +
    '</svg>' +
    repeat(2, (i) => rect(23 + i * 27, 0, 2, 46, '#503235')) +
    rect(-4, 46, 83, 3, 'url(#copper)', 1)
  );
}

export function lodgeFootwear() {
  const bike = path('M0 -1V-5L2 -4L3 -5L6 -3Q9 -3 9 -1Z', ivory) + path('M4 -4L3 -2M6 -3L5 -2', 'none', coral, 1);
  const hike = path('M0 -1V-8H4L5 -4L8 -3V-1Z', '#c47b3d') + rect(0, -8, 4, 2, '#f2cd84') + path('M2 -5H5M3 -3H6', 'none', night, 0.9);
  const ski = path('M0 -1V-11H5V-5L8 -3V-1Z', iceBlue) + rect(0, -11, 5, 2, night) + path('M1 -8H5M1 -5H5', 'none', '#285176', 1.3) + rect(5, -3, 3, 2, ivory);
  const run = path('M0 -1V-6L2 -5L4 -6L6 -3L9 -2V-1Z', gold) + path('M0 -2H9', 'none', ivory, 1.3);
  return Object.entries({ bike, hike, run, ski })
    .map(([kit, shoe], i) =>
      at(
        250 + i * 12.5,
        141,
        '<g transform="scale(.78 1)">' + oval(7, 0, 8, 1, night) + repeat(2, (j) => at(j * 6, j - 1, shoe + rect(-0.4, -1.3, 9, 1.5, night, 0.5))) + '</g>',
        `data-kit="${kit}"`,
      ),
    )
    .join('');
}

export const cyclingBlack = '#101116',
  runningYellow = '#ffda40',
  skiBlue = '#3294f6';

export function lodgeRack() {
  const jersey =
    path('M-4 0L-8 2L-10 7L-6 9L-5 7V15H5V7L6 9L10 7L8 2L4 0Q0 5 -4 0Z', cyclingBlack) + rect(-5, 9, 10, 2, ivory) + path('M0 2V14', 'none', '#575e6b', 0.8);
  const bibs = path('M-4 0V6M4 0V6', 'none', night, 2) + path('M-5 5H5L6 13H1L0 9L-1 13H-6Z', night) + path('M-6 11H-1M1 11H6', 'none', coral, 1);
  const helmet =
    path('M-5 0L0 4L4 0', 'none', night, 1) + path('M-7 0Q-7 -8 2 -6Q6 -5 8 0Z', cyclingBlack) + path('M-4 -4L-2 -2M0 -5L3 -2', 'none', steelLight, 1.4);
  const pack =
    rect(-7, 0, 14, 19, '#466c59', 4) + rect(-6, 4, 12, 5, '#7da373', 1) + rect(-5, 12, 10, 5, '#93a374', 1) + path('M-5 1V9M5 1V9', 'none', gold, 1.1);
  const swim =
    rect(-6, 0, 12, 19, '#6dc8dc', 1) +
    rect(-6, 15, 12, 2, ivory) +
    path('M-7 3H7', 'none', night, 2) +
    repeat(2, (i) => oval(-3.4 + i * 6.8, 3, 2.8, 2, '#2d4d74', 'stroke="#d6f5ff"'));
  const tee =
    path('M0 -3V0L-8 4H8L0 0', 'none', brassLight, 1.2) +
    path('M-3 0L-8 2L-10 6L-6 8L-5 6V14H5V6L6 8L10 6L8 2L3 0Q0 5 -3 0Z', runningYellow) +
    rect(-5, 7, 10, 1.6, '#ffffff88');
  const skis =
    repeat(2, (i) =>
      at(69 + i * 5, 73, rect(-2, -64, 4, 64, skiBlue, 2) + rect(-2, -57, 4, 3, ivory) + rect(-2, -32, 4, 10, night, 1) + rect(-2, -29, 4, 2, steelLight)),
    ) +
    repeat(2, (i) =>
      at(59 + i * 4, 73, path('M0 -46V0M-1.6 -4H1.6', 'none', brassLight, 1.2) + rect(-1.4, -49, 2.8, 8, night, 1) + rect(-1.4, -48, 2.8, 2, gold)),
    );
  const kit = (name: string, art: string) => `<g data-kit="${name}">${art}</g>`;
  return (
    rect(0, 0, 77, 54, '#352328', 2) +
    repeat(4, (i) => rect(2 + i * 18.6, 2, 17, 50, '#583931', 1)) +
    rect(-2, -2, 81, 4, 'url(#copper)', 1) +
    rect(0, 50, 77, 4, 'url(#copper)') +
    [
      [12, 6],
      [32, 6],
      [48, 6],
      [38, 31],
      [61, 22],
      [71, 7],
    ]
      .map(([x, y]) => dot(x, y, 2, night) + dot(x, y - 0.5, 1.5, gold))
      .join('') +
    kit('bike', path('M12 5V8L4 12H20L12 8', 'none', brassLight, 1.2) + at(12, 9, jersey) + at(12, 24, bibs) + at(12, 45, helmet)) +
    kit('hike', at(32, 8, pack)) +
    kit('swim', at(48, 8, swim)) +
    kit('run', at(38, 34, tee)) +
    kit('ski', skis)
  );
}

export const iceBlue = '#88deff';
export function lodgeMap(a: Outing) {
  let s = rect(0, 0, 122, 66, '#234659');
  if (a.ground === 'pool') {
    s +=
      rect(7, 8, 108, 50, '#2d92ad', 2) +
      repeat(6, (i) => path(`M8 ${8 + i * 10}h106`, 'none', ivory, 1.6, 'stroke-dasharray="4 2"')) +
      repeat(5, (i) => path(`M16 ${13 + i * 10}h90m-89 -2v4m88 -4v4`, 'none', '#185875', 1));
  } else if (a.ground === 'power') {
    s +=
      repeat(6, (i) => rect(0, 6 + i * 10, 122, 0.5, '#b2f6ff33')) +
      repeat(12, (i) => rect(6 + i * 10, 0, 0.4, 66, '#b2f6ff33')) +
      (a.track ? path(a.track + 'V66H6Z', '#4dbeaa55') + txt(7, 12, 'POWER', iceBlue, 6, 'start', 700) : '');
  } else {
    s +=
      rect(0, 0, 122, 66, '#305d51') +
      path('M0 0H122V36Q108 27 94 37T66 34T40 42T0 33Z', '#457662') +
      [
        [13, 13],
        [89, 10],
        [66, 67],
      ]
        .map(([x, y]) =>
          at(
            x,
            y,
            repeat(
              6,
              (i) =>
                `<g transform="scale(${0.25 + i * 0.21})">` +
                path('M-34 0C-33 -15 -19 -12 -9 -20S15 -18 21 -10S38 10 20 13S4 24 -13 16S-34 9 -34 0Z', 'none', '#d6e5ac55', 0.7) +
                '</g>',
            ),
          ),
        )
        .join('') +
      (a.ground === 'lake'
        ? path('M13 66L19 42L48 15L80 8L112 16L122 49L88 62Z', '#317eaa', '#82c8cf', 1.3)
        : path('M18 -3Q48 9 31 24T41 39Q65 32 73 48T112 69', 'none', '#62b4c7', 3)) +
      repeat(a.ground === 'lake' ? 1 : 3, (i) => at(12 + i * 48, 15 + (i % 2) * 34, path('M-4 2L0 -4L4 2Z', '#e0e5c7')));
    s += at(112, 10, path('M-3 5L0 -5L3 5L0 2Z', ivory) + path('M0 -5L3 5L0 2Z', coral));
  }
  if (a.track)
    s +=
      path(a.track, 'none', night, 3.5, 'opacity=".36"') +
      path(a.track, 'none', '#ffcf65', 2, 'id="activity-track" pathLength="1" stroke-dasharray="1"') +
      dot(0, 0, 2.1, teal, 'id="activity-start" stroke="#fff" stroke-width=".8"');
  return (
    '<svg x="99" y="31" width="122" height="66" overflow="hidden">' + s + dot(0, 0, 3, coral, 'id="activity-pin" stroke="#fff" stroke-width="1.2"') + '</svg>'
  );
}

export function lodgeBike() {
  return (
    [19, 47]
      .map((x, i) =>
        at(
          x,
          0,
          dot(0, 0, 8.4, 'none', 'stroke="#181929" stroke-width="2.5"') +
            `<g id="bike-wheel-${i}">` +
            repeat(6, (j) => `<path d="M0 -8V8" transform="rotate(${j * 30})" stroke="#adc1cb" stroke-width=".6"/>`) +
            '</g>',
        ),
      )
      .join('') +
    path('M19 0L30 0L41 -12H25ZM30 0L24 -15M47 0L40 -16', 'none', '#4dde79', 2) +
    path('M21 -15H28M38 -16H44V-13', 'none', night, 2) +
    dot(30, 0, 2.4, steelLight)
  );
}

export function sportPlatform() {
  return (
    `<defs>
    <linearGradient id="liftField" x2="0" y2="1">
      <stop stop-color="#57bfff" stop-opacity="0"/>
      <stop offset=".7" stop-color="#43acff" stop-opacity=".16"/>
      <stop offset="1" stop-color="#7ce7ff" stop-opacity=".48"/>
    </linearGradient>
    <radialGradient id="platformGlow">
      <stop stop-color="#83f5ff" stop-opacity=".7"/>
      <stop offset="1" stop-color="#368bff" stop-opacity="0"/>
    </radialGradient>
  </defs>` +
    oval(49, 141, 39, 2, night) +
    path('M12 141L17 135H81L86 141Z', 'url(#socketSteel)', night, 1) +
    rect(17, 135, 64, 3, night, 1.5) +
    rect(20, 135, 58, 1.5, '#a8f6ff', 0.75) +
    repeat(2, (i) => rect(17 + i * 58, 139, 6, 1, iceBlue, 0.5)) +
    path('M12 104H86L78 135H20Z', 'url(#liftField)') +
    oval(49, 134, 37, 8, 'url(#platformGlow)') +
    repeat(2, (i) => oval(32 + i * 34, 134, 11, 1.5, '#acffff88'))
  );
}

export function lodgeArt(w: number, h: number, F: number) {
  const plank = '#825039';
  let s =
    repeat(14, (i) => rect(3, 16 + i * 9, 314, 8.6, i % 2 ? plank : '#754835')) +
    repeat(4, (i) => rect([4, 88, 227, 312][i], 16, 4, F - 16, '#492e2b')) +
    path('M6 49L36 18H65L90 44M229 45L258 18H280L314 47', 'none', '#452e2c', 4) +
    rect(3, 15, 314, 5, '#39252a') +
    rect(3, F - 5, 314, 5, '#452c27') +
    at(12, 29, alpineWindow()) +
    lampFix(47, F, 16) +
    lampFix(269, F, 16) +
    sportPlatform() +
    '<g id="sport-stage"></g>' +
    rect(94, 24, 132, 100, 'url(#copper)', 3) +
    rect(96, 26, 128, 96, night, 2) +
    rect(99, 99, 122, 20, '#243148', 1) +
    rect(100, 126, 120, 12, '#291f25', 2) +
    txt(160, 134.5, '', ivory, 7.5, 'middle', 700, 'id="activity-name" letter-spacing=".7" data-fit="112" data-size="7.5"') +
    '<g id="lodge-display"></g>' +
    at(233, 50, lodgeRack(), 'id="lodge-gear"') +
    rect(245, 126, 4, 16, '#492c28') +
    rect(300, 126, 4, 16, '#492c28') +
    rect(240, 123, 69, 5, 'url(#copper)', 1) +
    rect(253, 129, 43, 9, '#542d22', 1) +
    dot(275, 133, 1, brassLight) +
    lodgeFootwear();
  // Trophy shelf
  s +=
    rect(241, 40, 58, 3, 'url(#copper)', 1) +
    repeat(3, (i) =>
      at(
        251 + i * 18,
        39,
        path('M-4 -9H-6Q-6 -4 0 -4Q6 -4 6 -9H4', 'none', brassLight, 1) +
          path('M-4 -11H4Q4 -4 1 -4V-1H4V0H-4V-1H-1V-4Q-4 -4 -4 -11Z', [steelLight, gold, '#d98251'][i]),
      ),
    );
  return s;
}

export function lodgeResident(kit: Kit) {
  const skin = '#e39a68',
    jersey = { bike: cyclingBlack, hike: '#78b18d', run: runningYellow, ski: '#74c9ee', swim: '#579dda' }[kit];
  const headgear = {
    bike: path('M-6 -1Q-5 -9 5 -5L7 -1Z', cyclingBlack) + path('M-3 -4H2', 'none', steelLight, 1.3),
    hike: path('M-5 -1L-3 -6H4L5 -1Z', '#ad7839') + rect(-7, -3.3, 15, 1.8, gold, 1),
    run: rect(-5, -4, 10, 2, coral, 1),
    ski: rect(-5, -6, 10, 6, iceBlue, 2) + rect(-5.5, -3, 11, 4, night, 1) + rect(0, -2.5, 5, 3, gold, 1),
    swim: path('M-5 1Q-6 -7 0 -6Q6 -6 5 -1Z', teal) + rect(-5, -2, 10, 1, night) + oval(3, -1, 2.4, 1.7, '#355279', 'stroke="#d9ffff" stroke-width=".6"'),
  };
  return (
    rect(-6, -19, 12, 16, jersey, 3) +
    rect(-6, -6, 12, 5, night, 1) +
    rect(-6, -12, 12, 2, '#ffffff77') +
    (kit === 'hike' ? rect(-11, -20, 7, 18, '#455745', 2) + rect(-12, -19, 9, 4, '#9fbb74', 1) : '') +
    at(
      1,
      -23,
      dot(0, 0, 5, skin) +
        path('M-5 1Q-6 -7 2 -5L5 -3H-1L-3 2Z', '#382736') +
        dot(3, -0.6, 0.7, night) +
        path('M2 2Q3 3 4 2', 'none', '#814d3a', 0.6) +
        headgear[kit],
    )
  );
}

function activityDrive(tower: Tower): RoomDrive {
  const display = $('#lodge-display'),
    stage = $('#sport-stage');
  /** Before anything is known: somebody on a bike, and an empty screen. */
  const nothing: Outing = { name: '', km: 0, min: 0, kit: 'bike', ground: 'land' };
  /** An invented one goes on for this many seconds, then the last real one is back. */
  const VISIT = 30;
  let shown = nothing,
    latest = nothing,
    latestId: string | undefined,
    visiting = false,
    animate: (t: number) => void;
  let time = 0,
    length = 0,
    track: SVGPathElement | null,
    pin: Element,
    stats: NodeListOf<Element>;
  function show(a: Outing, replay: boolean) {
    shown = a;
    const { kit } = a;
    time = replay && !tower.reduced ? 0 : 5.5;
    sayIn($<SVGTextElement>('#activity-name'), a.name.toUpperCase());
    for (const gear of document.querySelectorAll<SVGElement>('#room-activities [data-kit]')) {
      set(gear, 'visibility', gear.dataset.kit === kit ? 'hidden' : 'visible');
    }
    animate = platformAnimation(stage, kit);
    display.innerHTML =
      lodgeMap(a) +
      (
        [
          ['DISTANCE', 118],
          ['TIME', 159],
          [kit === 'swim' ? 'PACE / 100 m' : a.ground === 'power' ? (a.watts ? 'POWER' : 'SPEED') : 'ASCENT', 201],
        ] as [string, number][]
      )
        .map(([label, x]) => txt(x, 106, label, '#a3c6d1', 5.5, 'middle', 700) + txt(x, 116, '', ivory, 8, 'middle', 700, 'class="activity-stat"'))
        .join('');
    track = document.querySelector<SVGPathElement>('#activity-track');
    if (track) {
      length = track.getTotalLength();
      const p = track.getPointAtLength(0);
      set($('#activity-start'), 'transform', `translate(${p.x} ${p.y})`);
    }
    pin = $('#activity-pin');
    stats = display.querySelectorAll('.activity-stat');
    render();
  }
  function drawProgress(a: Outing, f: number) {
    const clock = (n: number) => Math.floor(n / 60) + ':' + String(Math.round(n) % 60).padStart(2, '0');
    const last =
      a.kit === 'swim'
        ? a.km > 0 && clock((a.min * 6) / a.km)
        : a.ground === 'power'
          ? a.watts
            ? a.watts + ' W'
            : a.km > 0 && ((a.km / a.min) * 60).toFixed(1) + ' km/h'
          : a.climb !== undefined && Math.round(a.climb * f) + ' m';
    const values = [a.km > 0 ? (a.km * f).toFixed(1) + ' km' : '–', a.min > 0 ? clock(Math.round(a.min * f)) : '–', last || '–'];
    stats.forEach((v, i) => {
      if (v.textContent !== values[i]) v.textContent = values[i];
    });
    if (track) {
      set(track, 'stroke-dashoffset', 1 - f);
      const p = track.getPointAtLength(length * f);
      set(pin, 'transform', `translate(${p.x} ${p.y})`);
    } else {
      // Up and down the pool. Without a track there is nothing to follow anywhere else.
      const lap = f * 6;
      set(pin, 'opacity', a.ground === 'pool' ? 1 : 0);
      set(pin, 'transform', `translate(${11 + 100 * (1 - Math.abs((lap % 2) - 1))} 33)`);
    }
  }
  function render() {
    drawProgress(shown, Math.min(1, time / 5.5));
    animate(time);
  }
  function tick(dt: number) {
    if (!tower.reduced) {
      const tracing = time < 5.5;
      time += dt / 1000;
      if (tracing) render();
      else animate(time);
    }
    if (visiting && time > VISIT) {
      visiting = false;
      show(latest, false);
    }
  }
  /** The last activity has changed, or is known now. */
  function learn(log: Log) {
    const id = log.latest[0]?.id;
    latest = outingOf(log) ?? nothing;
    const isNew = id !== latestId;
    latestId = id;
    if (isNew && !visiting) show(latest, true);
  }
  function replay(next: string) {
    tower.show(null);
    $('#room-activities').scrollIntoView({ block: 'center' });
    visiting = next !== 'latest';
    if (visiting) $('#event').textContent = 'Simulated · ' + outings[next].name;
    show(visiting ? outings[next] : latest, true);
  }
  show(nothing, false);
  return {
    tick,
    learn,
    replays: () => ({
      choices: {
        ...(latestId === undefined ? {} : { latest: 'The last one again' }),
        ...Object.fromEntries(Object.entries(outings).map(([id, { name }]) => [id, name])),
      },
    }),
    replay,
  };
}

/** The moving parts of whoever is on the platform. */
type Athlete = {
  stage: Element;
  body: Element;
  prop: Element;
  water: Element;
  surface: Element;
  wheels: NodeListOf<Element>;
  arms: HTMLCollection;
  legs: HTMLCollection;
  shoes: HTMLCollection;
  skis: HTMLCollection;
  spray: HTMLCollection;
};
// Every replay occupies the same stage. Only this group moves with the field.
export function platformAnimation(stage: Element, kit: Kit) {
  const bike = kit === 'bike',
    swim = kit === 'swim',
    ski = kit === 'ski',
    hike = kit === 'hike';
  const legColor = swim ? '#e39a68' : ski ? '#182b4b' : '#263044';
  const armColor = ski ? iceBlue : hike ? '#78b18d' : '#e39a68';
  const two = (color: string, width: number) => repeat(2, () => path('', 'none', color, width));
  const poles = () => repeat(2, () => path('', 'none', night, 1.35) + dot(0, 0, 1.3, brassLight));
  const skis = repeat(2, () => path('M-22 0H18Q22 0 24 -3', 'none', skiBlue, 2.4));
  const spray = repeat(12, (i) => dot(0, 0, 0.45 + (i % 4) * 0.24, i % 2 ? ivory : iceBlue));
  const prop = bike ? path('M-5 0H5', 'none', steelLight, 1.25) + dot(0, 0, 1.3, ivory) : ski || hike ? poles() : '';
  stage.innerHTML =
    (bike ? at(0, 132, lodgeBike()) : swim ? '' : movingSurface(kit)) +
    '<g id="sport-skis">' +
    (ski ? skis : '') +
    '</g>' +
    '<g id="sport-legs">' +
    two(legColor, swim ? 3.5 : 3.9) +
    '</g>' +
    '<g id="sport-shoes">' +
    two(swim ? '#edac77' : hike ? '#c48944' : ivory, 2.7) +
    '</g>' +
    '<g id="athlete-body">' +
    lodgeResident(kit) +
    '</g>' +
    '<g id="sport-arms">' +
    two(armColor, ski ? 3.8 : 2.8) +
    '</g>' +
    '<g id="athlete-prop">' +
    prop +
    '</g>' +
    (swim ? path('', '#1d9cdb99', '#8eeafa', 1.3, 'id="waterline"') : '') +
    '<g id="sport-spray">' +
    (ski || swim ? spray : '') +
    '</g>';
  const parts: Athlete = {
    stage,
    body: $('#athlete-body'),
    prop: $('#athlete-prop'),
    arms: $('#sport-arms').children,
    legs: $('#sport-legs').children,
    shoes: $('#sport-shoes').children,
    skis: $('#sport-skis').children,
    spray: $('#sport-spray').children,
    water: $('#waterline'),
    surface: $('#sport-surface'),
    wheels: stage.querySelectorAll('[id^="bike-wheel-"]'),
  };
  if (bike) return (t: number) => pedal(parts, t);
  if (swim) return (t: number) => swimStroke(parts, t);
  return (t: number) => {
    const ground = 125 + 1.15 * Math.sin(t * 1.9);
    set(parts.stage, 'transform', `translate(49 ${ground})`);
    if (ski) carve(parts, t);
    else stride(parts, t, hike);
  };
}

export function transformPart(el: Element, x: number, y: number, angle = 0) {
  set(el, 'transform', `translate(${x} ${y}) rotate(${angle})`);
}
export function limb(el: Element, x: number, y: number, kx: number, ky: number, fx: number, fy: number) {
  set(el, 'd', `M${x} ${y}L${kx} ${ky}L${fx} ${fy}`);
}
// Solve two equal segments with a forward-bending knee.
export function bendLeg(el: Element, x: number, y: number, fx: number, fy: number, len: number) {
  const dx = fx - x,
    dy = fy - y,
    d = Math.hypot(dx, dy);
  const bend = Math.sqrt(Math.max(0, len * len - (d * d) / 4));
  limb(el, x, y, x + dx / 2 + (dy * bend) / d, y + dy / 2 - (dx * bend) / d, fx, fy);
}

export function pedal(p: Athlete, t: number) {
  const phase = t * 6.4,
    height = 114 + 1.6 * Math.sin(t * 1.9);
  set(p.stage, 'transform', `translate(49 ${height}) scale(1.16) translate(-33 -132)`);
  transformPart(p.body, 25, 117, 36);
  for (let i = 0; i < 2; i++) {
    const side = i ? 1 : -1;
    const fx = 30 + side * Math.cos(phase) * 5,
      fy = 131 + side * Math.sin(phase) * 5;
    bendLeg(p.legs[i], 25, 117, fx, fy, 11);
    set(p.shoes[i], 'd', `M${fx - 1} ${fy}h4`);
    set(p.wheels[i], 'transform', `rotate(${phase * 95})`);
  }
  limb(p.arms[0], 34.4, 104, 36.4, 111, 43, 115);
  set(p.arms[1], 'd', 'M31.4 104L40 115');
  transformPart(p.prop, 30, 132, (phase * 180) / Math.PI);
}

// A repeating strip of terrain projects just above the platform.
export function movingSurface(kit: Kit) {
  const tile =
    kit === 'run'
      ? rect(0, 0, 32, 5, '#b85045') + path('M0 3H32M8 .5H17', 'none', '#ffebc5', 0.8)
      : kit === 'ski'
        ? path('M0 0Q7 -2 17 0T32 0V5H0Z', '#e2f6ff') + path('M2 3H17M21 2H27', 'none', '#90cde5', 1)
        : path('M0 0L6 -1L10 0L19 -1L26 0H32V5H0Z', '#895c43') +
          path('M0 0L7 -1L12 0L20 -1L25 0H32', 'none', '#b9ca82', 1.6) +
          path('M2 4L5 1L9 4ZM19 3L22 1H24L25 4Z', '#c99e73') +
          path('M26 0l-2 -3M27 0l1 -4', 'none', '#9fbe73', 1.1);
  return (
    '<svg x="-34" y="-6" width="68" height="12" viewBox="-34 -6 68 12" overflow="hidden">' +
    '<g id="sport-surface">' +
    repeat(4, (i) => at(-34 + i * 32, 0, tile)) +
    '</g></svg>'
  );
}

export function pole(p: Athlete, i: number, hx: number, hy: number, tipX: number, tipY: number) {
  const shaft = p.prop.children[2 * i];
  set(shaft, 'd', `M${hx} ${hy - 2}L${tipX} ${tipY}`);
  transformPart(p.prop.children[2 * i + 1], tipX, tipY - 1);
}

export function stride(p: Athlete, t: number, hike: boolean) {
  const cycle = t * (hike ? 0.86 : 1.55),
    contact = hike ? 0.58 : 0.34,
    reach = hike ? 8 : 9;
  const bob = Math.cos(cycle * 4 * Math.PI);
  const hip = -20 + (hike ? 0.7 : 1.5) * bob;
  transformPart(p.body, 0, hip, hike ? 9 : 13);
  // Match a planted shoe's velocity to the ground during stance.
  transformPart(p.surface, -(((cycle * 2 * reach) / contact) % 32), 0);
  for (let i = 0; i < 2; i++) {
    const f = (cycle + i * 0.5) % 1,
      swing = Math.max(0, (f - contact) / (1 - contact));
    const dx = f < contact ? reach * (1 - (2 * f) / contact) : -reach * Math.cos(swing * Math.PI);
    const lift = Math.sin(swing * Math.PI);
    const fy = -1.5 - lift * (hike ? 5 : 11) * (1.25 - 0.65 * swing);
    bendLeg(p.legs[i], 0, hip, dx, fy, 11);
    set(p.shoes[i], 'd', `M${dx - 1} ${fy}l4 ${lift * 1.6}`);
    // Pair each arm with the opposite leg so the pole plants with that boot.
    const hand = 5 + dx * 0.84;
    if (hike) {
      limb(p.arms[i], 2, hip - 15, hand - 4, hip - 8, hand, hip - 10);
      pole(p, i, hand, hip - 10, dx - 2, -3 * lift);
    } else {
      limb(p.arms[i], 3, hip - 15, hand - 5, hip - 8, hand + 1, hip - 12 - dx * 0.32);
    }
  }
}

export function carve(p: Athlete, t: number) {
  const turn = Math.sin(t * 2.7),
    lean = Math.sin(t * 2.7 + 0.55);
  const x = turn * 7,
    y = -16 + Math.abs(turn) * 3;
  transformPart(p.surface, -((t * 65) % 32), 0);
  transformPart(p.body, x, y, 24 + lean * 14);
  for (let i = 0; i < 2; i++) {
    const side = i ? 1 : -1;
    const fx = x + 5 * side - lean * 5,
      fy = i ? 0 : -3;
    transformPart(p.skis[i], fx, fy, lean * 5);
    bendLeg(p.legs[i], x, y, fx, fy - 2, 10);
    set(p.shoes[i], 'd', `M${fx - 2} ${fy - 2}h6`);
    const hx = x + 7 + side * 9,
      hy = y - 6 + side * lean * 4;
    limb(p.arms[i], x + 6, y - 14, hx - 5, y - 9, hx, hy);
    pole(p, i, hx, hy, hx - 19, fy - 1);
  }
  for (let i = 0; i < p.spray.length; i++) {
    const u = (t * 2.5 + i * 0.381) % 1;
    const h = (4 + (i % 5) * 2) * Math.abs(turn);
    transformPart(p.spray[i], x - 9 - 18 * u, -1 - h * 4 * u * (1 - u));
    set(p.spray[i], 'opacity', (1 - u) * Math.abs(turn));
  }
}

export function swimStroke(p: Athlete, t: number) {
  const phase = t * 4.4,
    y = 109 + Math.sin(phase * 2);
  transformPart(p.stage, 49, y);
  transformPart(p.body, -8, 0, 86 + 4 * Math.sin(phase * 2));
  for (let i = 0; i < 2; i++) {
    const side = i ? 1 : -1,
      kick = side * Math.sin(phase * 3);
    limb(p.legs[i], -9, 1, -18, 2 + kick * 2, -28, 3 + kick * 4);
    set(p.shoes[i], 'd', `M-28 ${3 + kick * 4}l-4 ${-kick}`);
    // Bent elbow clears the water during recovery, then pulls down and back.
    const a = phase + i * Math.PI,
      recovery = Math.max(0, Math.sin(a));
    const handX = 8 - 18 * Math.cos(a),
      handY = -Math.sin(a) * 9;
    limb(p.arms[i], 8, 0, 8 - 9 * Math.cos(a) - 5 * recovery, handY * 0.6 - 9 * recovery, handX, handY);
  }
  let wave = 'M-36 1';
  for (let x = -36; x < 36; x += 9) wave += `q4.5 ${2.5 * Math.sin(t * 6 + x)} 9 0`;
  set(p.water, 'd', wave + 'L32 16Q0 21 -32 16Z');
  for (let i = 0; i < p.spray.length; i++) {
    const u = (t * 2 + i * 0.37) % 1;
    transformPart(p.spray[i], (i < 7 ? -23 : 28) - 8 * u, -(4 + (i % 4)) * 4 * u * (1 - u));
    set(p.spray[i], 'opacity', 1 - u);
  }
}

/** A lodge with whoever did the latest activity on the platform. */
export const activities: RoomDefinition = {
  key: 'activities',
  name: 'Activities',
  about: 'The lodge shows your last activity: its route, its numbers, and somebody doing the same on the platform.',
  page: '/activities',
  seed: 201015559,
  height: 148,
  wall: '#304959',
  color: gold,
  art: () => lodgeArt,
  usesKeys: true,
  routes: [event('activities', 'search', 'Search index update'), link('Planned', 'Linked memories', 'activities', 'brain')],
  reading: lodgeReading,
  drive: activityDrive,
};
