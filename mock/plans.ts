import { decoded } from '@tkotosz/adventure-kit/map';
import type { PlanDay, PlanDayInput, PlanDrive, PlanFile, PlanNight, PlanPoint, PlanRoute, PlanRouteInput, PlanSight, PlanTime, PlanTodo, PlanVersion, TripPlanChanges, TripPlanHead } from '../src/plans/api.ts';
import { encoded, type Place } from './polyline.ts';
import { sightPictures } from './thumbnails.ts';
import { lanternStage, trailsOf } from './trails.ts';
import { next, stateOf, tripMutations, tripsOf, winding, type Context, type NewTrip, type PlanForGuests, type Trip } from './trips.ts';

/**
 * What is planned for the made-up trips of 2027, in the invented world of Explore. The Lantern Coast is under way and has all a plan
 * can have: days whose versions go together (2 and 3), a ferry nobody confirmed with a way around, a road the tide closes and opens,
 * a train at the end of the ride, and a day without a line. Over Kettle Hill is two days on foot on the Lantern Way, with two cars and
 * where they drive, other dates, warnings, pages elsewhere, and sights on the way and off it; Past Owl Rock was one, done in a day. The others have a little, and To Tin Bridge and back has no plan.
 * Changes are kept per session; the session `trips-none` has no trips.
 */
type Day = Omit<PlanDay, 'number' | 'day'>;
type Plan = { head: TripPlanHead; days: Record<number, Day> };

const at = (hour: number, minute = 0) => hour * 60 + minute;

// ---- what is left out is null ----

const NO_HEAD: TripPlanHead = {
  summary: null, color: null, sleep: null, people: null, areDatesSettled: true, otherDates: [], daysOff: [], areDaysOffApproved: false, daysOffNote: null, workDays: [], todos: [], tickets: [],
  weather: [], trail: null, stages: [], leftBehind: [], files: [], isOnSite: false,
};
const NO_DAY: Day = {
  version: 0, kind: 'REST', title: null, brief: null, lead: null, label: null, timeZone: null, route: null, versions: [], chosen: 0, timesNote: null, night: null, notes: [], warnings: [], drives: [], links: [], otherWays: [], backup: null, sights: [],
};
const NO_ROUTE: PlanRoute = { distanceMeters: 0, climbMeters: 0, line: '', alongMeters: [], heights: [], unpaved: [], facts: [], towns: [], points: [], fileName: null, file: null };

const todo = (id: string, what: string, more: Partial<PlanTodo> = {}): PlanTodo => ({ id, what, note: null, due: null, dueText: null, isHard: false, phone: null, isDone: false, ...more });
const time = (when: number, what: string, more: Partial<PlanTime> = {}): PlanTime => ({
  at: when, kind: 'MOVING', what, note: null, stay: null, alongMeters: null, beThereBy: null, wayMinutes: null, leaveFrom: null, readyAt: null, isRestOfRide: false, arrivesAt: null, why: null, ifMissed: null,
  phone: null, source: null, doubt: null, opensAt: null, ...more,
});
const version = (name: string, times: PlanTime[], more: Partial<PlanVersion> = {}): PlanVersion => ({ name, times, endsThere: true, title: null, timesNote: null, route: null, night: null, goesWith: [], ...more });
const night = (name: string, more: Partial<PlanNight> = {}): PlanNight => ({ name, text: null, url: null, phone: null, season: null, isBooked: false, ...more });
const sight = (name: string, more: Partial<PlanSight> = {}): PlanSight => ({ name, where: null, text: null, url: null, latitude: null, longitude: null, alongMeters: null, offMeters: null, credit: null, picture: null, ...more });

// ---- ways ----

type Stop = [latitude: number, longitude: number];
type Leg = { to: Stop; sway?: number; isFerry?: true };
type Mark = [km: number, kind: PlanPoint['kind'], name: string, more?: Partial<PlanPoint>];
type Marks = { towns?: [km: number, name: string][]; points?: Mark[]; unpaved?: [number, number][]; facts?: [string, string][]; fileName?: string };
type Way = Marks & { from: Stop; legs: Leg[]; /** Heights, as far apart as their places here. */ ups: number[] };

const metersBetween = (a: Place, b: Place) => Math.hypot((b.latitude - a.latitude) * 111_195, (b.longitude - a.longitude) * 78_200);

/** A way through the stops, as long as its line is, and its climbing as its heights are. */
function way({ from, legs, ups, ...marks }: Way): PlanRoute {
  const places: Place[] = [];
  const along: number[] = [];
  let start = from;
  for (const { to, sway = 0.02, isFerry } of legs) {
    winding(start, to, sway).forEach((place, i) => {
      const before = places.at(-1);
      if (i === 0 && before !== undefined) return;
      along.push(before === undefined ? 0 : along.at(-1)! + (isFerry ? 0 : metersBetween(before, place)));
      places.push(place);
    });
    start = to;
  }
  const length = along.at(-1)!;
  const heights = along.map((meters) => {
    const share = (meters / length) * (ups.length - 1);
    const i = Math.min(ups.length - 2, Math.floor(share));
    const eased = (1 - Math.cos(Math.PI * (share - i))) / 2;
    return Math.round(ups[i] + (ups[i + 1] - ups[i]) * eased);
  });
  return routeOf(places, along, heights, marks);
}
/** A stage of the Lantern Way. */
function stageWay(number: number, marks: Marks = {}): PlanRoute {
  const { places, heights } = lanternStage(number);
  return routeOf(places, places.map((_, i) => i * 100), heights, marks);
}
function routeOf(places: Place[], along: number[], heights: number[], { towns = [], points = [], unpaved = [], facts = [], fileName }: Marks): PlanRoute {
  const pointAt = ([km, kind, name, more]: Mark): PlanPoint => {
    const { latitude, longitude } = places[along.findIndex((meters) => meters >= km * 1000)] ?? places.at(-1)!;
    return { alongMeters: Math.round(km * 1000), kind, name, latitude, longitude, offMeters: null, opening: null, note: null, url: null, ...more };
  };
  return {
    distanceMeters: Math.round(along.at(-1)!), climbMeters: heights.reduce((sum, height, i) => sum + Math.max(0, height - (heights[i - 1] ?? height)), 0),
    line: encoded(places), alongMeters: along.map(Math.round), heights, fileName: fileName ?? null, file: fileName === undefined ? null : { id: `gpx-${fileName}` },
    unpaved: unpaved.map(([a, b]) => ({ fromMeters: a * 1000, toMeters: b * 1000 })), facts: facts.map(([name, value]) => ({ name, value })),
    towns: towns.map(([km, name]) => ({ alongMeters: Math.round(km * 1000), name })), points: points.map(pointAt),
  };
}

const [STATION, WHISTLE, COPPERTON, QUINCE, HARBOR, LANDING, DUNES, CAUSEWAY, MARMALADE]: Stop[] = [[45.02, 5.02], [45.1, 5.2], [45.32, 5.62], [45.38, 5.75], [45.5, 5.98], [45.56, 6.06], [45.62, 6.14], [45.56, 6.28], [45.42, 6.5]];
const TO_COPPERTON: Leg = { to: COPPERTON, sway: 0.03 };
const TO_ISLAND: Leg[] = [{ to: HARBOR }, { to: LANDING, sway: 0.005, isFerry: true }, { to: DUNES, sway: 0.01 }];
const BAKERY_HOURS = 'Mo-Fr 06:00-18:00; Sa 06:00-12:00';

// ---- The Lantern Coast ----

const COAST: Plan = {
  head: {
    ...NO_HEAD, summary: 'From the old mill to the island with the lanterns, and home by train.', color: '#45c4e6', sleep: 'Tent, one night in a room', people: 'With Robin, who has the stove.',
    daysOff: [1, 2, 3, 4], areDaysOffApproved: true, daysOffNote: 'The office is closed on Thursday anyway: ask whether it counts.',
    todos: [
      todo('ferry-call', 'Ask whether the 11:30 boat goes', { note: 'The times are from [an old timetable](https://boats.example.com/lantern). **Without it day 3 is another one.**', due: '2027-05-05', isHard: true, phone: '+33 1 99 00 12 34' }),
      todo('stove', 'Buy a gas canister', { due: '2027-05-07', dueText: 'Before the island' }),
      todo('tickets-home', 'Book the train home with two bikes', { note: 'Bike places open three months before.', due: '2027-02-09', isHard: true, isDone: true }),
      todo('room', 'Book the room for the last night', { due: '2027-03-15', dueText: 'After 15 March', isDone: true }),
    ],
    tickets: [
      { what: 'Train to Umbrella Row, 2 persons and 2 bikes', note: 'Coach 7, places 41 and 42.', state: '**Paid**' },
      { what: 'Ferry to Lantern Island', note: 'Only on board, in cash.', state: 'Not needed before' },
      { what: 'Train home', note: null, state: 'Paid, [in the app](https://trains.example.com/tickets)' },
    ],
    weather: [{ place: 'Copperton', heightMeters: 380, dayAndNight: '18 / 7 °C', coldestNight: '1 °C', dryDays: '19 of 31' }, { place: 'Lantern Island', heightMeters: 5, dayAndNight: '17 / 11 °C', coldestNight: null, dryDays: '22 of 31' }],
    leftBehind: ['A list of campsites that are closed in May', 'The number of the bike shop in Dovetail'],
    files: [{ name: 'The coast, all six days', note: 'The whole trip in one line.', file: { id: 'gpx-lantern-coast.gpx' } }, { name: 'Train to Umbrella Row.pdf', note: 'Both [tickets](https://trains.example.com/tickets).', file: { id: 'ticket' } }],
  },
  days: {
    1: {
      ...NO_DAY, version: 1, kind: 'TRAVEL', title: 'By train to Umbrella Row', brief: 'The change in Tin Bridge is short', lead: 'Two trains, then a flat hour along the canal.',
      route: way({ from: STATION, legs: [{ to: WHISTLE, sway: 0.01 }], ups: [205, 212, 208], towns: [[0, 'Umbrella Row'], [19, 'Lower Whistle']], points: [[9, 'SHOP', 'The Last Shop before Whistle', { opening: 'Mo-Sa 08:00-20:00; Su 09:00-13:00' }]], fileName: 'lantern-1.gpx' }),
      versions: [
        version('The plan', [
          time(at(8, 30), 'Leave home'),
          time(at(9, 22), 'Train to Tin Bridge', { kind: 'FIXED', note: 'Platform 3, the bikes go into the **last** coach.', beThereBy: at(9, 7), wayMinutes: 20, leaveFrom: 0, arrivesAt: at(13, 4), why: 'Loading two bikes takes its time.', ifMissed: 'The next one is at 11:22 and has no bike places.' }),
          time(at(13, 15), 'Train to Umbrella Row', { kind: 'FIXED', note: 'The lift is at the far end.', beThereBy: at(13, 12), wayMinutes: 6, readyAt: at(13, 4), arrivesAt: at(15, 40), ifMissed: 'One every two hours.', phone: '+33 1 99 00 56 78' }),
          time(at(16), 'Start along the canal', { alongMeters: 0 }),
          time(at(17, 15), 'At the campsite', { alongMeters: 19_000 }),
        ]),
      ],
      night: night('Camping of the Two Herons', { text: 'Behind the lock. The [reception](https://herons.example.com/camping) closes at **19:00**.', url: 'https://herons.example.com', phone: '+33 1 99 00 22 11', season: 'April to October', isBooked: true }),
      notes: [{ what: 'Food', note: 'The shop on the way is the last one before tomorrow noon.' }],
    },
    2: {
      ...NO_DAY, version: 3, kind: 'RIDE', title: 'Lower Whistle to Copperton', brief: 'Sleep in Copperton, or ride on?', lead: 'Gravel in the morning, the **long hill** after noon.', label: 'Stage 1 of the Copper Kettle Road',
      route: way({
        from: WHISTLE, legs: [TO_COPPERTON], ups: [210, 260, 230, 480, 420, 690, 380], unpaved: [[6, 13], [21, 22.5]], facts: [['Unpaved', '8.5 km'], ['Steepest', '11%']], fileName: 'lantern-2.gpx',
        towns: [[0, 'Lower Whistle'], [11, 'Upper Whistle'], [24, 'Three Geese'], [50, 'Copperton']],
        points: [[3, 'WATER', 'Tap at the lock'], [11.5, 'BAKERY', 'The Six O’Clock Bakery', { opening: BAKERY_HOURS, note: 'Worth it.' }], [24, 'SHOP', 'Goose & Sons', { opening: 'Mo-Sa 07:30-19:00' }], [30, 'WATER', 'Spring below the chapel', { offMeters: 120, note: 'Dry in late summer.' }],
          [33, 'SIGHT', 'Chapel of the Umbrella', { url: 'https://chapel.example.com' }], [43, 'WARNING', 'Loose stones on the way down', { note: 'The first two bends.' }], [49.5, 'BIKE', 'Spoke & Kettle', { opening: 'Tu-Sa 09:00-12:00,14:00-18:00', offMeters: 300 }]],
      }),
      versions: [
        version('Sleep in Copperton', [time(at(8), 'Leave', { alongMeters: 0 }), time(at(12), 'Over the top by noon', { kind: 'AIM', note: 'It gets hot, and the hill has no shade.', alongMeters: 42_000 }), time(at(12, 45), 'Lunch in Copperton', { stay: '1.5 h', alongMeters: 50_000 }), time(at(14, 30), 'At the campsite', { alongMeters: 50_500 })], { goesWith: [{ day: 3, version: 0 }] }),
        version('Ride on to Quince Point', [time(at(7, 30), 'Leave', { alongMeters: 0 }), time(at(12), 'Lunch in Copperton', { stay: '1 h', alongMeters: 50_000 }), time(at(16), 'At the hut', { alongMeters: 66_000 })], {
          title: 'Lower Whistle to Quince Point', timesNote: 'Only with fresh legs: **16 km more**, and tomorrow starts late.', goesWith: [{ day: 3, version: 1 }],
          route: way({ from: WHISTLE, legs: [TO_COPPERTON, { to: QUINCE, sway: 0.01 }], ups: [210, 260, 230, 480, 420, 690, 380, 510, 420], unpaved: [[6, 13], [21, 22.5]], towns: [[0, 'Lower Whistle'], [24, 'Three Geese'], [50, 'Copperton'], [66, 'Quince Point']], points: [[11.5, 'BAKERY', 'The Six O’Clock Bakery', { opening: BAKERY_HOURS }], [51, 'WATER', 'Fountain on the square'], [66, 'SHELTER', 'Hut at Quince Point']], fileName: 'lantern-2-quince.gpx' }),
          night: night('Hut at Quince Point', { text: 'Open to all, six places, no water.' }),
        }),
      ],
      timesNote: 'With a break every [twenty kilometers](https://rides.example.com/breaks).',
      night: night('Copperton Camping', { text: 'Next to the pool, which is **free** for guests.', url: 'https://copperton.example.com', phone: '+33 1 99 00 33 22', season: 'late March to 1 November' }),
      notes: [{ what: 'The long hill', note: '5 km at 7%. [Pictures](https://hills.example.com/long) make it look worse.' }],
      otherWays: [{ name: 'By the road', when: 'When the gravel is wet', minutes: 190, route: way({ from: WHISTLE, legs: [{ to: COPPERTON, sway: -0.02 }], ups: [210, 300, 250, 560, 380], facts: [['Traffic', 'Trucks until 9:00']], fileName: 'lantern-2-road.gpx' }) }],
      sights: [sight('Chapel of the Umbrella', { where: 'km 33, beside the way', text: 'Every pilgrim left an [umbrella](https://chapel.example.com/umbrellas).', url: 'https://chapel.example.com', latitude: 45.25, longitude: 5.5 })],
    },
    3: {
      ...NO_DAY, version: 2, kind: 'RIDE', title: 'Over Fog Pass to the island', brief: 'The boat at 11:30', lead: 'Everything hangs on the **boat**.',
      route: way({
        from: COPPERTON, legs: TO_ISLAND, ups: [380, 420, 612, 300, 40, 5, 30, 8], unpaved: [[44, 50]], facts: [['Ferry', '45 min']], fileName: 'lantern-3.gpx', towns: [[0, 'Copperton'], [39.5, 'Harbor of Lanterns'], [53, 'The Dunes']],
        points: [[1, 'BAKERY', 'Copper Crumb', { opening: BAKERY_HOURS }], [15, 'TUNNEL', 'Fog Tunnel', { note: '400 m, no light.' }], [22, 'WATER', 'Trough at the last farm'], [39, 'SHOP', 'Harbor Store', { opening: 'Mo-Su 07:00-21:00' }], [39.9, 'FERRY', 'Ferry to Lantern Island', { url: 'https://boats.example.com' }], [44, 'SWIM', 'Bell Beach'], [53, 'CAMP', 'Camping in the Dunes']],
      }),
      versions: [
        version('From Copperton', [
          time(at(7, 30), 'Leave', { alongMeters: 0 }),
          time(at(9), 'Over Fog Pass', { kind: 'AIM', alongMeters: 15_000 }),
          time(at(10, 15), 'Breakfast at the harbor', { stay: '45 min', alongMeters: 39_500 }),
          time(at(11, 30), 'Boat to Lantern Island', { kind: 'FIXED', note: 'The [small one](https://boats.example.com/small), at the end of the pier.', alongMeters: 39_900, beThereBy: at(11, 10), wayMinutes: 160, leaveFrom: 0, arrivesAt: at(12, 15), why: 'It takes six bikes, the first ones there.', ifMissed: 'Perhaps one at 15:00: call first.', phone: '+33 1 99 00 12 34', source: 'A timetable of 2024', doubt: 'Another page knows only one boat a day.' }),
          time(at(13), 'Lunch and a swim', { stay: '2 h', alongMeters: 44_000 }),
          time(at(15, 45), 'At the campsite', { alongMeters: 53_000 }),
        ], { goesWith: [{ day: 2, version: 0 }] }),
        version('From Quince Point', [
          time(at(8, 30), 'Leave', { alongMeters: 0 }),
          time(at(11, 30), 'Boat to Lantern Island', { kind: 'FIXED', alongMeters: 29_600, beThereBy: at(11, 10), wayMinutes: 120, leaveFrom: 0, arrivesAt: at(12, 15), ifMissed: 'Perhaps one at 15:00: call first.', phone: '+33 1 99 00 12 34', source: 'A timetable of 2024' }),
          time(at(14), 'At the campsite', { alongMeters: 42_700 }),
        ], {
          title: 'Quince Point to the island', goesWith: [{ day: 2, version: 1 }],
          route: way({ from: QUINCE, legs: TO_ISLAND, ups: [420, 300, 40, 5, 30, 8], towns: [[0, 'Quince Point'], [29.5, 'Harbor of Lanterns'], [42.7, 'The Dunes']], points: [[29, 'SHOP', 'Harbor Store', { opening: 'Mo-Su 07:00-21:00' }], [29.6, 'FERRY', 'Ferry to Lantern Island']], fileName: 'lantern-3-quince.gpx' }),
        }),
      ],
      night: night('Camping in the Dunes', { text: 'No booking, pitch where it is flat.', url: 'https://dunes.example.com', phone: '+33 1 99 00 44 55', season: 'May to September' }),
      warnings: [{ what: 'No light in Fog Tunnel', note: '400 m in the dark: the lamp goes on **before** it.' }, { what: 'No water on the island before the campsite', note: null }],
      backup: {
        title: 'No boat: around over the causeway', text: 'The ferry at **Anchor Green** goes all day, and the causeway is open in the evening.',
        steps: [{ what: 'Ride to Anchor Green', note: 'Along the [coast road](https://coast.example.com).', length: '14 km' }, { what: 'Ferry over the river', note: null, length: '10 min' }, { what: 'Ride to the causeway and over it', note: 'Walk the last planks.', length: '19 km' }],
        legs: [
          { minutes: 55, rideMeters: 14_000, to: 'Anchor Green', ferry: null, everyMinutes: null, departures: [] },
          { minutes: 10, rideMeters: null, to: null, ferry: 'Anchor Green', everyMinutes: 30, departures: [] },
          { minutes: 45, rideMeters: 12_000, to: 'Paper Mill', ferry: null, everyMinutes: null, departures: [] },
          { minutes: 15, rideMeters: null, to: null, ferry: 'Paper Mill', everyMinutes: null, departures: [at(12), at(14), at(16, 30), at(18)] },
          { minutes: 30, rideMeters: 7_000, to: 'the campsite', ferry: null, everyMinutes: null, departures: [] },
        ],
        note: 'With lunch on the way it is a long day.', tooLate: 'After 18:00 sleep in Harbor of Lanterns and take the boat tomorrow.',
      },
    },
    4: {
      ...NO_DAY, version: 1, kind: 'HIKE', title: 'Around the island on foot', brief: 'No line yet', lead: 'The path is marked with lanterns.', route: { ...NO_ROUTE, distanceMeters: 14_500, climbMeters: 240, facts: [{ name: 'Marked', value: 'with lanterns' }] },
      night: night('Camping in the Dunes', { text: 'The second night.' }),
      notes: [{ what: 'Low water', note: 'The arch can be reached on foot from **10:00 to 13:00**.' }, { what: 'Shoes', note: null }],
      sights: [
        sight('The old lighthouse', { where: 'At the north end', text: '**211 steps**, and a keeper who tells all about them.', url: 'https://lighthouse.example.com', latitude: 45.66, longitude: 6.12, credit: 'Drawn for the mock, [no rights kept](https://example.com/license)', picture: sightPictures.lighthouse }),
        sight('Whistling Arch', { where: 'An hour from the tent', text: 'It whistles when the wind is from the west.', latitude: 45.64, longitude: 6.17, credit: 'Drawn for the mock', picture: sightPictures.arch }),
        sight('The Soup House', { text: 'Soup, and nothing else.' }),
      ],
    },
    5: {
      ...NO_DAY, version: 4, kind: 'RIDE', title: 'Over the causeway to Marmalade', brief: 'Over before 9:10, or after 12:05', lead: 'The tide says when.',
      route: way({
        from: DUNES, legs: [{ to: CAUSEWAY, sway: 0.01 }, { to: MARMALADE }], ups: [8, 4, 2, 180, 90, 320, 150], fileName: 'lantern-5.gpx', towns: [[0, 'The Dunes'], [20, 'Paper Mill'], [42, 'Marmalade']],
        points: [[11, 'WARNING', 'The causeway', { note: 'Under water for three hours.' }], [20, 'BAKERY', 'Mill Bakery', { opening: 'We-Mo 07:00-13:00' }], [24, 'STAMP', 'Stamp at the mill'], [29, 'SWIM', 'Goose Lake', { offMeters: 800 }], [35, 'WATER', 'Cemetery of Dovetail']],
      }),
      versions: [
        version('Before the tide', [
          time(at(7, 45), 'Leave', { alongMeters: 0 }),
          time(at(9, 10), 'The tide closes the causeway', { kind: 'CLOSES', alongMeters: 11_000, beThereBy: at(8, 50), wayMinutes: 45, leaveFrom: 0, why: 'Ten minutes to cross, and it comes fast.', ifMissed: 'Coffee until 12:05.', source: 'The tide table of the harbor' }),
          time(at(10), 'Breakfast in Paper Mill', { stay: '1 h', alongMeters: 20_000 }),
          time(at(18, 20), 'Train to the city', { kind: 'FIXED', note: 'From platform 1.', beThereBy: at(18, 5), isRestOfRide: true, arrivesAt: at(21, 10), alongMeters: 42_000, ifMissed: 'One more at 20:20.' }),
          time(at(21, 30), 'At the room'),
        ]),
        version('A slow morning', [
          time(at(12, 5), 'The causeway opens', { kind: 'OPENS', opensAt: at(12, 5), alongMeters: 11_000, wayMinutes: 45, readyAt: at(11), doubt: 'With wind from the west it is later.' }),
          time(at(13), 'Lunch in Paper Mill', { alongMeters: 20_000 }),
          time(at(20, 20), 'The last train to the city', { kind: 'FIXED', beThereBy: at(20, 5), isRestOfRide: true, arrivesAt: at(23, 15), alongMeters: 42_000, ifMissed: 'Sleep in Marmalade.' }),
          time(at(24, 30), 'Perhaps at the room', { note: 'The last tram is gone: walk.' }),
        ], { timesNote: 'Late in bed, and up early tomorrow.' }),
      ],
      night: night('Room above the Market Hall', { text: 'The key is in the box, the code comes [by mail](https://rooms.example.com/hall).', url: 'https://rooms.example.com', isBooked: true }),
      sights: [sight('The Market Hall', { where: 'Below the room', text: 'Open until noon on Saturday.', credit: 'Drawn for the mock', picture: sightPictures.hall })],
    },
    6: {
      ...NO_DAY, version: 1, kind: 'TRAVEL', title: 'Home', timeZone: 'Europe/London', brief: 'The clocks are an hour behind',
      versions: [version('The plan', [time(at(8, 15), 'Leave the room'), time(at(9, 1), 'Train home', { kind: 'FIXED', beThereBy: at(8, 46), wayMinutes: 15, leaveFrom: 0, arrivesAt: at(14, 30), why: 'The gate closes early.' })], { endsThere: false })],
    },
  },
};

// ---- by car to Kettle Hill and home ----

const placeOn = (stage: number, km: number) => lanternStage(stage).places[km * 10];
const HOME = { name: 'Home', latitude: 44.9, longitude: 5.1 };
const CHURCH = { name: 'Copperton, behind the church', ...placeOn(5, 20) };
const MILL_PARKING = { name: 'Quince, the old mill', ...placeOn(4, 0) };
/** The roads only sway. */
const roadsOf = (stops: Place[]) => encoded(stops.slice(1).flatMap((stop, i) => winding([stops[i].latitude, stops[i].longitude], [stop.latitude, stop.longitude], 0.03)));
const TO_THE_START: PlanDrive = { name: 'To the start', stops: [{ ...HOME, what: null }, { ...CHURCH, what: 'leave the first car' }, { ...MILL_PARKING, what: 'park the second one' }], minutes: 115, distanceMeters: 131_000, line: roadsOf([HOME, CHURCH, MILL_PARKING]) };
/** Nobody looked up the roads. */
const BACK_HOME: PlanDrive = { name: 'The way home', stops: [{ ...CHURCH, what: null }, { ...MILL_PARKING, what: 'fetch the second car' }, { ...HOME, what: null }], minutes: null, distanceMeters: null, line: '' };

// ---- the others ----

const PLANS: Record<string, Plan> = {
  'lantern-coast': COAST,
  geese: {
    head: { ...NO_HEAD, summary: 'The first weekend with the tent.', color: '#fb923c', sleep: 'Tent', daysOff: [1], areDaysOffApproved: true, trail: { id: 'goose', name: 'The Goose Round' }, stages: [4, 5], todos: [todo('geese-train', 'Look up the train on Friday', { due: '2027-03-30', isDone: true })] },
    days: {
      1: { ...NO_DAY, version: 1, kind: 'TRAVEL', title: 'Train after work', night: night('Camping at the Mill') },
      2: { ...NO_DAY, version: 1, kind: 'RIDE', title: 'To the Three Geese', label: 'Stage 4', route: way({ from: COPPERTON, legs: [{ to: HARBOR, sway: 0.03 }], ups: [210, 420, 130, 300, 40], towns: [[0, 'Copperton'], [36, 'Harbor of Lanterns']] }), night: night('Harbor Camping', { isBooked: true }) },
      3: { ...NO_DAY, version: 1, kind: 'RIDE', title: 'Home along the coast', label: 'Stage 5', route: way({ from: HARBOR, legs: [{ to: [45.36, 6.32], sway: 0.03 }], ups: [40, 210, 60, 240, 15] }) },
    },
  },
  quince: {
    head: {
      ...NO_HEAD, summary: 'On foot from the spring to the last mill, with two days of work in the middle.', color: '#62d96f', sleep: 'Huts', people: 'Alone', daysOff: [3, 4, 5], daysOffNote: 'Three in the first week of August, when everybody asks.', workDays: [6, 7], isOnSite: true,
      todos: [
        todo('quince-off', 'Ask for 2 to 4 August off', { due: '2027-05-15', dueText: 'By the middle of May', isHard: true }),
        todo('quince-hut', 'Book the hut at the spring', { note: 'Opens its [list](https://huts.example.com/spring) at noon.', due: '2027-06-01', phone: '+33 1 99 00 66 77' }),
        todo('quince-desk', 'Ask for a desk in Fernhollow'),
      ],
    },
    days: {
      1: { ...NO_DAY, version: 1, kind: 'TRAVEL', title: 'To the spring', brief: 'The last bus is at 17:10' },
      2: { ...NO_DAY, version: 1, kind: 'HIKE', title: 'From the spring to Quince', route: way({ from: MARMALADE, legs: [{ to: [45.36, 6.36], sway: 0.01 }], ups: [900, 1240, 760, 820, 540] }), night: night('The Quince Hut', { season: 'June to September' }) },
      3: { ...NO_DAY, version: 1, kind: 'HIKE', title: 'Through the gorge', route: way({ from: [45.36, 6.36], legs: [{ to: [45.3, 6.2], sway: 0.01 }], ups: [540, 700, 420, 460] }) },
      5: { ...NO_DAY, version: 1, kind: 'REST', title: 'A day in Fernhollow' },
      6: { ...NO_DAY, version: 1, kind: 'WORK', title: 'Work from Fernhollow' },
      7: { ...NO_DAY, version: 1, kind: 'WORK', title: 'Work from Fernhollow' },
    },
  },
  'kettle-hill': {
    head: {
      ...NO_HEAD, summary: 'Two days on foot over the highest place of the trail.', color: '#a48bff', sleep: 'Hut', people: 'With Robin, in two cars', trail: { id: 'lantern', name: 'The Lantern Way' }, stages: [4, 5],
      otherDates: [{ from: '2027-09-04', to: '2027-09-05', note: 'Two weeks later, if it rains.' }],
    },
    days: {
      1: {
        ...NO_DAY, version: 1, kind: 'HIKE', title: 'Quince to Kettle Hill', label: 'Stage 4', brief: 'The first car stays in Copperton', lead: 'Along the river until lunch, then **up, and up**.',
        route: stageWay(4, {
          fileName: 'kettle-1.gpx',
          towns: [[0, 'Quince']], facts: [['Highest', '1 300 m']],
          points: [
            [0, 'PARKING', 'Parking at the old mill', { note: 'Free, ten places.' }], [5.4, 'WATER', 'Spring at the ford'], [9.2, 'VIEW', 'Lookout over the Quince'], [10, 'FOOD', 'The Goose Inn', { opening: 'We-Su 11:00-18:00', note: 'Soup all day.' }],
            [16.8, 'STAMP', 'Stamp at the Fog Hut'], [16.9, 'SHELTER', 'Fog Hut', { note: 'Three walls and a bench.' }], [23.2, 'VIEW', 'Edge of Kettle Hill', { offMeters: 80 }],
          ],
        }),
        versions: [
          version('The plan', [
            time(at(6, 45), 'Leave home in both cars'),
            time(at(8), 'Leave the first car in Copperton', { note: 'Behind the church.', stay: '10 min' }),
            time(at(8, 40), 'Park the second car in Quince'),
            time(at(8, 50), 'Start walking', { alongMeters: 0 }),
            time(at(12), 'Lunch at the Goose Inn', { stay: '1 h', alongMeters: 10_000 }),
            time(at(17, 45), 'At the hut', { alongMeters: 24_000 }),
            time(at(18, 45), 'Supper in the hut', { kind: 'FIXED', beThereBy: at(18, 30), isRestOfRide: true, alongMeters: 24_000, why: 'The kitchen closes.', ifMissed: 'Bread from the backpack.' }),
          ]),
        ],
        night: night('Hut on Kettle Hill', { text: 'Two beds under the roof.', url: 'https://huts.example.com/kettle-hill', phone: '+33 1 99 00 77 88', season: 'May to October', isBooked: true }),
        warnings: [
          { what: 'No water after the ford', note: 'Fill all bottles at kilometer 5: the next tap is **in the hut**.' },
          { what: 'Hunters are out on Saturdays', note: 'Stay on the trail and wear something bright. Their [days](https://hunters.example.com/days) hang at the inn, too.' },
          { what: 'The shop in Quince is closed until Monday', note: null },
        ],
        drives: [TO_THE_START],
        links: [{ name: 'Stage 4 on the page of the Lantern Way', url: 'https://lanterns.example.com/stages/4', note: 'With what is closed at the moment.' }, { name: 'Webcam on Kettle Hill', url: 'https://webcam.example.com/kettle-hill', note: null }],
        sights: [
          sight('The Museum of Kettles', { where: 'In Copperton, near the church', text: 'Four hundred kettles, and **one** that sings. Open until noon.', url: 'https://kettles.example.com', latitude: 45.379, longitude: 6.196, credit: 'Drawn for the mock', picture: sightPictures.hall }),
          sight('Lookout over the Quince', { text: 'The river makes three bends at once here. Best [before ten](https://lookouts.example.com/quince).', url: 'https://lookouts.example.com', credit: 'Drawn for the mock', picture: sightPictures.arch }),
          sight('The Humming Stone', { where: 'A path to the left, behind the third gate', text: 'Put an ear to it.', url: 'https://stones.example.com/humming', ...placeOn(4, 13.4), alongMeters: 13_400, offMeters: 250 }),
          sight('The Sea of Fog', { text: 'On most mornings the valley is full to the brim.', url: 'https://fog.example.com', ...placeOn(4, 23.2), credit: 'Drawn for the mock', picture: sightPictures.lighthouse }),
        ],
        notes: [{ what: 'Two cars', note: 'The first waits at the end, the second brings us to the start. **Both keys** go along.' }],
      },
      2: {
        ...NO_DAY, version: 1, kind: 'HIKE', title: 'Kettle Hill to Copperton', label: 'Stage 5',
        route: stageWay(5, {
          towns: [[20, 'Copperton']],
          points: [[0.3, 'VIEW', 'The last lantern'], [7.9, 'FOOD', 'Cheese at the Shepherd’s', { opening: 'Mo-Su 09:00-17:00' }], [12, 'WATER', 'Well of the Two Brothers'], [13.5, 'SHELTER', 'Hunters’ roof'], [20, 'PARKING', 'Behind the church', { note: 'The first car.' }]],
        }),
        drives: [BACK_HOME],
        versions: [version('The plan', [time(at(8), 'Leave the hut', { alongMeters: 0 }), time(at(10, 30), 'Cheese at the Shepherd’s', { stay: '30 min', alongMeters: 7_900 }), time(at(14), 'At the first car', { alongMeters: 20_000 }), time(at(14, 40), 'Fetch the second car in Quince'), time(at(16, 30), 'Home')], { endsThere: false })],
      },
    },
  },
  'owl-rock': {
    head: { ...NO_HEAD, summary: 'The first long walk of the year.', color: '#62d96f', sleep: 'Room', trail: { id: 'lantern', name: 'The Lantern Way' }, stages: [2, 3] },
    days: {
      1: { ...NO_DAY, version: 1, kind: 'HIKE', title: 'Three Geese to Fernhollow', label: 'Stage 2', route: stageWay(2), night: night('Room above the bakery') },
      2: { ...NO_DAY, version: 1, kind: 'HIKE', title: 'Fernhollow to Quince', label: 'Stage 3', route: stageWay(3) },
    },
  },
  marmalade: { head: { ...NO_HEAD, summary: 'Seven mills, if the autumn is dry.', areDatesSettled: false, otherDates: [{ from: '2027-10-22', to: '2027-10-25', note: 'Two weeks later, when it rains.' }], daysOff: [1, 4], todos: [todo('marmalade-dates', 'Decide on the weekend', { due: '2027-08-31' })] }, days: {} },
  fog: { head: { ...NO_HEAD, summary: 'Two huts, a stove and no plans.', color: '#c5a8ff', sleep: 'Rooms', people: 'With Robin and Alex', daysOff: [1, 2, 3] }, days: { 3: { ...NO_DAY, version: 1, kind: 'HIKE', title: 'Up Kettle Hill for the last light' } } },
};
const ALLOWANCES: Record<number, number> = { 2027: 25 };

// ---- answers ----

const kept = new Map<string, Record<string, Plan>>();
const plansOf = (session: string) => kept.get(session) ?? PLANS;
const keep = (session: string, id: string, plan: Plan) => void kept.set(session, { ...plansOf(session), [id]: plan });
const allowances = new Map<string, number>();

const countOf = ({ from, to }: Trip) => (Date.parse(to) - Date.parse(from)) / 86_400_000 + 1;
/** A trip that got shorter keeps what was said of the days it lost, and does not show it. */
function headFor(trip: Trip, head: TripPlanHead) {
  const has = (number: number) => number <= countOf(trip);
  return { ...head, daysOff: head.daysOff.filter(has), workDays: head.workDays.filter(has) };
}
/** At most 25 points of a line. */
function outlineOf(line: string): string {
  const points = decoded(line).map(([longitude, latitude]) => ({ latitude, longitude }));
  const step = Math.ceil(points.length / 24);
  return encoded(points.filter((_, i) => i % step === 0 || i === points.length - 1));
}

/** Its numbers are always those of the plan, also once it is over: what was done is the trip's own to say. */
function yearTrip(session: string, trip: Trip) {
  const { id, name, from, to } = trip;
  const plan = plansOf(session)[id];
  const planned = Object.entries(plan?.days ?? {}).filter(([number]) => Number(number) <= countOf(trip)).map(([, day]) => ({ kind: day.kind, route: day.versions[day.chosen]?.route ?? day.route }));
  const routes = planned.flatMap(({ route }) => route ?? []);
  const sum = (numbers: number[]) => numbers.reduce((all, number) => all + number, 0);
  return {
    id, name, from, to, state: stateOf(trip), plan: plan === undefined ? null : headFor(trip, plan.head), rideDayCount: planned.filter(({ kind }) => kind === 'RIDE').length,
    distanceMeters: sum(routes.map((r) => r.distanceMeters)), climbMeters: sum(routes.map((r) => r.climbMeters)), outline: routes.flatMap((r) => (r.line === '' ? [] : outlineOf(r.line))),
  };
}

function shown(session: string, trip: Trip) {
  const plan = plansOf(session)[trip.id] ?? { head: NO_HEAD, days: {} };
  const days = Array.from({ length: countOf(trip) }, (_, i) => ({ ...(plan.days[i + 1] ?? NO_DAY), number: i + 1, day: next(trip.from, i) }));
  return { trip: yearTrip(session, trip), timeZone: trip.timeZone, head: headFor(trip, plan.head), days };
}

const yearOf = (session: string, year: number) => ({
  year, daysOffAllowance: allowances.get(`${session} ${year}`) ?? ALLOWANCES[year] ?? null,
  trips: tripsOf(session).filter(({ from, to }) => Number(from.slice(0, 4)) <= year && year <= Number(to.slice(0, 4))).sort((a, b) => a.from.localeCompare(b.from)).map((trip) => yearTrip(session, trip)),
});

export const planQueries = {
  tripYear: (_: unknown, { year }: { year: number }, { session }: Context) => yearOf(session, year),
  tripPlan: (_: unknown, { id }: { id: string }, { session }: Context) => {
    const trip = tripsOf(session).find((t) => t.id === id);
    return trip === undefined ? null : shown(session, trip);
  },
};
/** The trips planned on a trail, the first one first. */
const onTrail = (session: string, trailId: string) => tripsOf(session).filter(({ id }) => plansOf(session)[id]?.head.trail?.id === trailId).sort((a, b) => a.from.localeCompare(b.from));
/** What of a trail and of the list is known by the plans. */
export const planTypes = {
  Adventure: { isPlanned: ({ id }: { id: string }, _arguments: unknown, { session }: Context) => id in plansOf(session) },
  Trail: {
    planned: ({ id }: { id: string }, _arguments: unknown, { session }: Context) =>
      onTrail(session, id).filter((trip) => stateOf(trip) !== 'FINISHED').map((trip) => ({ tripId: trip.id, name: trip.name, from: trip.from, to: trip.to, stages: plansOf(session)[trip.id].head.stages })),
    outings: ({ id, outings }: { id: string; outings: { day: string }[] }, _arguments: unknown, { session }: Context) =>
      outings.map((outing) => ({ ...outing, tripId: onTrail(session, id).find(({ from, to }) => from <= outing.day && outing.day <= to)?.id ?? null })),
  },
};

// ---- for guests ----

/** As the service `trips`: nothing that is only the owner's, and of the files those that are GPX. */
export const planForGuests: PlanForGuests = (session, trip, nameOf) => {
  const { trip: about, head, days } = shown(session, trip);
  const isDone = Object.values(trip.days).some(({ activities }) => activities.length > 0);
  if (about.plan === null || (about.state === 'FINISHED' && isDone)) return null;
  const files: string[] = [];
  const fileOf = ({ id }: { id: string }) => {
    files.push(nameOf(id));
    return { id: nameOf(id) };
  };
  const routeFor = <T extends PlanRoute | null>(route: T): T => route && { ...route, file: route.file && fileOf(route.file) };
  const { summary, color, sleep, people, areDatesSettled, tickets, weather, trail, stages, todos } = head;
  const content = {
    state: about.state, distanceMeters: about.distanceMeters, climbMeters: about.climbMeters, rideDayCount: about.rideDayCount, summary, color, sleep, people, areDatesSettled, tickets, weather, trail: trail?.name ?? null, stages,
    todos: todos.map(({ id: _id, ...one }) => one), files: head.files.filter(({ file }) => file.id.endsWith('.gpx')).map((one) => ({ ...one, file: fileOf(one.file) })),
    days: days.map(({ version: read, route, versions, otherWays, drives, sights, ...day }) => ({
      ...day, isPlanned: read > 0, route: routeFor(route), versions: versions.map((one) => ({ ...one, route: routeFor(one.route) })), otherWays: otherWays.map((one) => ({ ...one, route: routeFor(one.route) })),
      drives: drives.map(({ line: _line, ...drive }) => drive), sights: sights.map(({ picture: _picture, ...one }) => one),
    })),
  };
  return { content, files, sights: days.map(({ number, sights }) => ({ number, sights: sights.map(({ name, picture }) => ({ name, picture: picture ?? null })) })) };
};

// ---- changes ----

type Problem = { path: string[]; code: string; message: string };
const refused = (code: string, message: string, ...path: string[]): Problem => ({ path, code, message });

/** Puts what `to` makes of the plan in its place, unless there is a problem. `at`: where what was given stands in the arguments. */
function change({ session }: Context, at: string[], tripId: string, to: (plan: Plan, trip: Trip) => Plan | Problem) {
  const refuse = (problem: Problem) => ({ plan: null, userErrors: [{ ...problem, path: [...at, ...problem.path] }] });
  const trip = tripsOf(session).find((t) => t.id === tripId);
  if (trip === undefined) return refuse(refused('NOT_FOUND', 'There is no such trip.', 'tripId'));
  const changed = to(plansOf(session)[tripId] ?? { head: NO_HEAD, days: {} }, trip);
  if ('code' in changed) return refuse(changed);
  keep(session, tripId, changed);
  return { plan: shown(session, trip), userErrors: [] };
}
const INPUT = ['input'];
const noDay = (number: number, trip: Trip) => (number >= 1 && number <= countOf(trip) ? null : refused('NOT_FOUND', `The trip has the days 1 to ${countOf(trip)}.`, 'number'));
const noVersion = refused('NOT_FOUND', 'The day has no such version: they are counted from 0.', 'version');

/** What a GPX file in the hub's files stands for here; the file `damaged` is none. */
const DRAWN = way({ from: WHISTLE, legs: [{ to: [45.24, 5.3], sway: 0.05 }, TO_COPPERTON], ups: [210, 500, 240, 380], fileName: 'drawn.gpx' });
const routeFrom = ({ fileId, gpx, ...route }: PlanRouteInput, before: PlanRoute | null | undefined): PlanRoute => {
  const isNew = gpx !== undefined || (fileId !== undefined && fileId !== before?.file?.id);
  const stays = isNew ? DRAWN : (before ?? NO_ROUTE);
  const { line, alongMeters, heights } = route.line === undefined ? stays : route;
  return {
    ...route, distanceMeters: route.distanceMeters ?? stays.distanceMeters, climbMeters: route.climbMeters ?? stays.climbMeters, line: line!, alongMeters: alongMeters ?? [], heights: heights ?? [],
    fileName: route.fileName ?? stays.fileName, file: gpx !== undefined ? { id: `gpx-${route.fileName}` } : fileId !== undefined ? { id: fileId } : (before?.file ?? null),
  };
};
const named = <T extends { name: string }>(all: T[], name: string) => all.find((one) => one.name === name);
/** The day that was sent, with the lines and pictures it left out. */
const dayFrom = (day: PlanDayInput, before: Day): Day => ({
  ...NO_DAY, ...day, version: before.version + 1, route: day.route ? routeFrom(day.route, before.route) : null, night: day.night && night(day.night.name, day.night),
  versions: day.versions.map((one) => version(one.name, [], { ...one, times: one.times.map((t) => time(t.at, t.what, t)), route: one.route ? routeFrom(one.route, named(before.versions, one.name)?.route) : null })),
  otherWays: day.otherWays.map((other) => ({ ...other, route: routeFrom(other.route, named(before.otherWays, other.name)?.route) })),
  sights: day.sights.map((one) => sight(one.name, { ...one, picture: one.picture ?? named(before.sights, one.name)?.picture ?? null })),
});
type Input<T> = { input: T };
export const planMutations = {
  /** With ideas or dates that are only a possibility it is a plan from the start. */
  createTrip: (_: unknown, { input }: Input<NewTrip>, context: Context) => {
    const answer = tripMutations.createTrip(_, { input }, context);
    if (answer.trip !== null && (input.ideaIds.length > 0 || !input.areDatesSettled)) keep(context.session, answer.trip.id, { head: { ...NO_HEAD, areDatesSettled: input.areDatesSettled }, days: {} });
    return answer;
  },
  /** Days off were approved for the dates it had. */
  changeTrip: (_: unknown, { input }: Parameters<typeof tripMutations.changeTrip>[1], context: Context) => {
    const before = tripsOf(context.session).find(({ id }) => id === input.id);
    const answer = tripMutations.changeTrip(_, { input }, context);
    const plan = plansOf(context.session)[input.id];
    const hasOtherDates = answer.trip !== null && (answer.trip.from !== before?.from || answer.trip.to !== before.to);
    if (hasOtherDates && plan !== undefined && plan.head.daysOff.length > 0) keep(context.session, input.id, { ...plan, head: { ...plan.head, areDaysOffApproved: false } });
    return answer;
  },
  /** What is left out stays, and null is as if it was never said. */
  changeTripPlan: (_: unknown, { input: { tripId, todos, files, trailId, stages, ...changes } }: Input<TripPlanChanges & { tripId: string }>, context: Context) =>
    change(context, INPUT, tripId, ({ head, days }) => {
      const trail = trailId == null ? null : trailsOf(context.session).find((t) => t.id === trailId);
      if (trail === undefined) return refused('NOT_FOUND', 'There is no such trail.', 'trailId');
      const onTrail = trailId === undefined ? head.trail : trail && { id: trail.id, name: trail.name };
      // those it had were of the other trail
      const numbers = [...new Set(stages ?? (onTrail?.id === head.trail?.id ? head.stages : []))].sort((a, b) => a - b);
      if (onTrail === null && numbers.length > 0) return refused('NOT_FOUND', 'Only a trip on a trail is for stages.', 'stages');
      const given = Object.fromEntries(Object.entries(changes).map(([name, value]) => [name, value ?? NO_HEAD[name as keyof TripPlanHead]]));
      const ofPlan = files?.map(({ name, note, fileId, gpx }): PlanFile => ({ name, note, file: gpx === undefined && fileId === undefined ? named(head.files, name)!.file : { id: fileId ?? `gpx-${name}` } }));
      return {
        days,
        head: {
          ...head, ...given, trail: onTrail, stages: numbers, files: ofPlan ?? head.files,
          todos: todos?.map((one) => todo('', one.what, { ...one, id: one.id ?? crypto.randomUUID() })) ?? head.todos,
        },
      };
    }),
  saveTripPlanDay: (_: unknown, { input: { tripId, number, version: read, day } }: Input<{ tripId: string; number: number; version: number; day: PlanDayInput }>, context: Context) =>
    change(context, INPUT, tripId, ({ head, days }, trip) => {
      const before = days[number] ?? NO_DAY;
      const isWrong = noDay(number, trip) ?? (before.version === read ? null : refused('CHANGED', `The day was changed since it was read: it is version ${before.version} now.`, 'version'));
      if (isWrong !== null) return isWrong;
      const last = Math.max(0, day.versions.length - 1);
      if (day.chosen < 0 || day.chosen > last) return refused('INVALID', `This is a whole number from 0 to ${last}.`, 'day', 'chosen');
      return { head, days: { ...days, [number]: dayFrom(day, before) } };
    }),
  drawTripPlanDay: (_: unknown, { input: { tripId, number, version: of, fileId } }: Input<{ tripId: string; number: number; version?: number | null; fileId: string }>, context: Context) =>
    change(context, INPUT, tripId, ({ head, days }, trip) => {
      if (fileId === 'damaged') return refused('NO_GPX', 'This is no GPX file.', 'fileId');
      const before = days[number] ?? NO_DAY;
      const isWrong = noDay(number, trip) ?? (of == null || before.versions[of] !== undefined ? null : noVersion);
      if (isWrong !== null) return isWrong;
      const { distanceMeters, climbMeters, line, alongMeters, heights, fileName } = DRAWN;
      const drawn = (route: PlanRoute | null) => ({ ...(route ?? NO_ROUTE), distanceMeters, climbMeters, line, alongMeters, heights, fileName, file: { id: fileId } });
      const day = of == null ? { ...before, route: drawn(before.route) } : { ...before, versions: before.versions.map((one, i) => (i === of ? { ...one, route: drawn(one.route) } : one)) };
      return { head, days: { ...days, [number]: { ...day, kind: before.version === 0 ? 'RIDE' : before.kind, version: before.version + 1 } } };
    }),
  /** Each day it changes counts as changed. One that is not there is passed over. */
  choosePlanVersion: (_: unknown, { tripId, number, version: chosen }: { tripId: string; number: number; version: number }, context: Context) =>
    change(context, [], tripId, ({ head, days }, trip) => {
      const picked = days[number]?.versions[chosen];
      const isWrong = noDay(number, trip);
      if (isWrong !== null || picked === undefined) return isWrong ?? noVersion;
      const pairs = [{ day: number, version: chosen }, ...picked.goesWith].filter((pair) => days[pair.day]?.versions[pair.version] !== undefined);
      return { head, days: { ...days, ...Object.fromEntries(pairs.map((pair) => [pair.day, { ...days[pair.day], chosen: pair.version, version: days[pair.day].version + 1 }])) } };
    }),
  tickTripTodo: (_: unknown, { tripId, todoId, isDone }: { tripId: string; todoId: string; isDone: boolean }, context: Context) =>
    change(context, [], tripId, ({ head, days }) =>
      head.todos.some((one) => one.id === todoId) ? { days, head: { ...head, todos: head.todos.map((one) => (one.id === todoId ? { ...one, isDone } : one)) } } : refused('NOT_FOUND', 'The trip has no such to-do.', 'todoId')),
  setDaysOffAllowance: (_: unknown, { year, days }: { year: number; days: number }, { session }: Context) => {
    if (days < 0 || days > 366) return { year: null, userErrors: [refused('INVALID', 'This is a whole number from 0 to 366.', 'days')] };
    allowances.set(`${session} ${year}`, days);
    return { year: yearOf(session, year), userErrors: [] };
  },
};
