import { exampleEvent, type HubEvent, type TowerData } from './data.ts';
import { $, set } from './dom.ts';
import { sayIn } from './entries.ts';
import { clockFace, lampFix, person, terminal, wire } from './figures.ts';
import { CORE_TOP, directLead, localLeads, type Point } from './layout.ts';
import { at, brassLight, cls, coral, dot, escaped, gold, ivory, lilac, night, paper, path, rect, repeat, steel, steelLight, teal, txt } from './svg.ts';
import { lampOf } from './room.ts';
import { lastRun, type Rules } from './parts.ts';
import type { Action, Run } from './runs.ts';
import type { Tower } from './tower.ts';

export function dispenser() {
  const terminals = (
    [
      [68, 124],
      [82, 119],
      [68, 152],
    ] as Point[]
  )
    .map(([x, y]) => dot(x, y, 3.2, night) + dot(x, y, 2, brassLight) + dot(x, y, 1, steel))
    .join('');
  return (
    wire(localLeads.clock) +
    wire(localLeads.manual) +
    rect(64, 119, 36, 49, night, 5) +
    rect(66, 121, 32, 8, steel, 2) +
    rect(65, 127, 34, 3, 'url(#copper)', 1) +
    rect(69, 130, 26, 29, '#183344', 4) +
    rect(70, 131, 24, 27, 'url(#glass)', 3) +
    rect(72, 133, 2, 19, '#e3feff55', 1) +
    rect(89, 135, 2, 10, '#e3feff33', 1) +
    repeat(2, (i) => rect(65 + i * 31, 131, 3, 28, 'url(#copper)', 1)) +
    rect(64, 159, 36, 9, steel, 2) +
    rect(70, 159, 24, 10, night) +
    rect(69, 161, 13, 5, 'url(#copper)', 1, 'id="hatch-left"') +
    rect(82, 161, 13, 5, 'url(#copper)', 1, 'id="hatch-right"') +
    rect(74, 122, 16, 3, night, 1) +
    rect(76, 123, 12, 1, teal, 0.5, 'id="charge-bar"') +
    terminals +
    dot(82, 145, 23, 'url(#sphereGlow)', 'id="chamber-light" opacity=".22"') +
    '<g id="local-pulse" opacity="0">' +
    dot(0, 0, 6, '#fff9', 'opacity=".36"') +
    dot(0, 0, 3, lilac) +
    dot(0, 0, 1.3, ivory) +
    '</g>'
  );
}

// The output chamber lifts a stamped capsule off the belt and resolves it
// into a signal at one of two terminals.
export function receiver() {
  const jack = (x: number, y: number, color: string) => dot(x, y, 3.2, night) + dot(x, y, 2, color) + dot(x, y, 0.9, night);
  return (
    wire(directLead) +
    terminal(directLead.at(-1)!) +
    rect(267, 143, 36, 53, night, 5) +
    rect(269, 145, 32, 8, steel, 2) +
    rect(268, 151, 34, 3, 'url(#copper)', 1) +
    rect(272, 154, 26, 28, '#183344', 4) +
    rect(273, 155, 24, 26, 'url(#glass)', 3) +
    rect(275, 157, 2, 18, '#e3feff55', 1) +
    rect(292, 159, 2, 10, '#e3feff33', 1) +
    repeat(2, (i) => rect(268 + i * 31, 155, 3, 27, 'url(#copper)', 1)) +
    rect(268, 182, 34, 3, 'url(#copper)', 1) +
    rect(267, 185, 36, 11, steel, 2) +
    rect(267, 182, 31, 14, night, 2) +
    rect(273, 194, 24, 2, 'url(#copper)', 1, 'id="lift"') +
    rect(279, 146, 16, 3, night, 1) +
    rect(281, 147, 12, 1, steelLight, 0.5, 'id="output-bar"') +
    jack(274, 145, gold) +
    jack(301, 167, teal) +
    dot(285, 167, 24, 'url(#sphereGlow)', 'id="output-light" opacity=".22"') +
    path('M312 174L316 178L320 174', 'none', teal, 1.8)
  );
}

export function workshopArt() {
  let s = rect(4, 95, 312, 17, 'url(#shadeTop)') + lampFix(294, 233, 96);
  // WHEN: three different ways a capsule can enter the line.
  s +=
    dispenser() +
    rect(19, 143, 34, 41, '#583d39', 3) +
    rect(23, 146, 26, 34, night, 2) +
    at(36, 151, cls('pendulum', rect(-0.7, 0, 1.4, 19, brassLight) + dot(0, 19, 4, 'url(#copper)'))) +
    dot(36, 141, 19, 'url(#copper)') +
    clockFace(36, 141, 14) +
    rect(17, 214, 36, 19, steel, 2) +
    rect(23, 211, 24, 4, night, 1) +
    rect(26, 205, 18, 8, 'url(#copper)', 3, 'id="manual-key"') +
    txt(35, 226, 'RUN', ivory, 6, 'middle', 800);

  // IF: punched rule cards rotate behind the moving lens.
  const cards = repeat(
    6,
    (i) =>
      `<g transform="rotate(${i * 60})">` +
      rect(-5, -17, 10, 12, paper, 1) +
      rect(-4, -16, 8, 2, '#b36741') +
      repeat(4, (j) => dot(-2 + (j % 2) * 4, -12 + Math.floor(j / 2) * 3, 0.85, night)) +
      '</g>',
  );
  s +=
    dot(160, 143, 52, 'url(#plasmaGlow)', 'class="drive-glow"') +
    gear(124, 143, 12) +
    gear(196, 143, 12) +
    gear(160, 143, 18) +
    at(160, 143, cls('carousel', cards)) +
    dot(160, 143, 5, brassLight) +
    dot(160, 143, 2, night) +
    rect(154, 145, 12, 17, steel, 2) +
    rect(157, 146, 6, 24, steelLight, 1, 'id="piston"');

  // Two belt sections separated by a hinged trapdoor.
  const belt = (x: number, n: number) =>
    rect(x, 196, n * 10, 10, night, 5) +
    repeat(n, (i) => at(x + 5 + i * 10, 201, cls('roller', dot(0, 0, 3.3, steelLight) + rect(-2.7, -0.7, 5.4, 1.4, night)))) +
    rect(x + 4, 195, n * 10 - 8, 1.5, brassLight);
  s +=
    repeat(5, (i) => rect(71 + i * 50, 206, 4, 27, steel)) +
    path('M139 197L150 231H170L181 197Z', night, steelLight, 1.5) +
    rect(146, 228, 28, 5, steel, 1) +
    path('M155 218l5 4 5 -4', 'none', steelLight, 2) +
    belt(61, 8) +
    belt(179, 11) +
    at(140, 196, cls('trap', rect(0, 0, 40, 6, steel, 1) + rect(0, 0, 40, 1.5, brassLight) + dot(1, 3, 2, night)));

  // THEN: telescoping gripper, receiver and holding rack.
  s +=
    receiver() +
    rect(218, 124, 49, 6, steel, 1) +
    rect(220, 125, 45, 1.5, steelLight) +
    rect(226, 130, 16, 12, 'url(#copper)', 2) +
    rect(231, 136, 6, 34, steelLight, 1, 'id="gripper-rod"') +
    at(
      234,
      171,
      cls('gripper', rect(-10, -5, 20, 7, steel, 1) + path('M-8 0L-13 6L-11 11M8 0L13 6L11 11', 'none', gold, 2.4) + rect(-6, -3, 12, 4, coral, 1)),
    ) +
    rect(198, 209, 59, 24, night, 2) +
    rect(200, 225, 55, 3, 'url(#copper)') +
    repeat(3, (i) => rect(202 + i * 18, 212, 15, 12, '#31334b', 2)) +
    path('M206 215V221M211 215V221', 'none', brassLight, 1.6) +
    '<g id="parked-capsule" opacity="0">' +
    rect(-11, -7, 22, 14, night, 7) +
    rect(-10, -6, 20, 12, teal, 6, 'id="parked-color"') +
    path('M-2 -3V3M2 -3V3', 'none', night, 1.8, 'id="pause-mark"') +
    path('M-4 0H4M1 -3L4 0L1 3', 'none', night, 2, 'id="resume-mark"') +
    '</g>' +
    rect(202, 229, 50, 1.5, gold, 0.5, 'id="delay-meter" opacity="0"') +
    rect(281, 132, 16, 10, '#6e3946', 4, 'id="beacon"') +
    rect(278, 141, 22, 3, 'url(#copper)', 1) +
    dot(289, 136, 21, 'url(#light)', 'class="alarm-glow"') +
    at(299, 233, cls('technician', person({ shirt: teal, hat: true, flip: true })));

  // The core signal becomes a capsule, then a stamped action.
  s +=
    '<g id="capsule" opacity="0">' +
    rect(-11, -7, 22, 14, night, 7) +
    rect(-10, -6, 20, 12, teal, 6, 'id="payload"') +
    rect(-6, -4, 12, 1.6, '#fff9', 1) +
    path('M0 -5V5', 'none', night, 1.6, 'id="seam"') +
    path('M-4 0H4M1 -3L4 0L1 3', 'none', night, 2, 'id="stamp"') +
    '</g>';
  s += at(
    160,
    170,
    cls(
      'lens-carriage',
      dot(0, 0, 15, '#5de6d622', 'stroke="#15192b" stroke-width="5"') +
        dot(0, 0, 15, 'none', 'stroke="#e0b574" stroke-width="2.7"') +
        path('M-10 -4Q-8 -10 -2 -11', 'none', '#dffffbcc', 2) +
        rect(-12, -1, 24, 2, '#81fff4', 1, 'id="scanline" opacity="0"') +
        dot(0, -15, 3.3, night) +
        dot(0, -15, 2, steelLight, 'id="decision"'),
    ),
  );
  // The workshop floor meets the lift landing at y=233.
  return s + rect(3, 233, 314, 3.5, steel) + rect(3, 233, 314, 1, steelLight);
}

export function workshopBoard(data: TowerData) {
  const message = data.automationsDown ? 'Offline' : escaped(data.rooms.automations.sign);
  const brackets = [77, 243]
    .map((x) => rect(x - 2, 94, 4, 8, 'url(#liftColumn)') + rect(x - 5, 93, 10, 2.5, 'url(#socketSteel)', 0.7) + rect(x - 3, 98, 6, 2, 'url(#copper)', 0.6))
    .join('');
  const frame =
    rect(55, 99, 210, 19, '#101222', 2.5) +
    rect(56, 99, 208, 18, 'url(#socketSteel)', 2) +
    rect(57, 100, 206, 16, '#2d3042', 1.5) +
    rect(60, 101, 200, 14, '#0d1018', 1) +
    rect(60, 101, 200, 14, 'url(#boardPixels)', 1) +
    [58.5, 261.5].map((x) => dot(x, 103, 0.65, steelLight) + dot(x, 113, 0.65, steelLight)).join('');
  const lettering =
    txt(160, 111.7, message, data.automationsDown ? coral : gold, 10.4, 'middle', 700, 'id="rule-status" data-fit="184" data-size="10.4"') +
    lampOf(data, 'automations', 254, 108.2, 2.2);
  return at(20, CORE_TOP, brackets + frame + lettering, 'id="workshop-board" pointer-events="none"');
}

export function gear(x: number, y: number, teeth: number) {
  const r = teeth * 1.2;
  const wheel =
    repeat(teeth, (i) => `<g transform="rotate(${(i * 360) / teeth})">${rect(-1.9, -r - 1.8, 3.8, 4.5, brassLight, 0.6)}</g>`) +
    dot(0, 0, r - 1, 'url(#copper)') +
    dot(0, 0, r - 5, night) +
    repeat(6, (i) => `<g transform="rotate(${i * 60})">${rect(-1.7, -r + 4, 3.4, r - 4, brassLight, 1)}</g>`) +
    dot(0, 0, 5, 'url(#copper)') +
    dot(0, 0, 2, night);
  return at(x, y, cls(teeth === 18 ? 'drive-wheel' : 'idler', teeth === 18 ? wheel : '<g transform="rotate(15)">' + wheel + '</g>'));
}

/** What the machine acts out: a rule's run, as it was or made up. */
type Job = {
  from: string | null;
  by: Run['by'];
  /** The rule's name, for a real run. */
  name: string | null;
  match: boolean;
  wait: boolean;
  fail: boolean;
  actions: Action[];
  simulated: boolean;
  text: string;
  followUp: boolean;
};
const NOTIFY: Action = { kind: 'notify' };
const ARCHIVE: Action = { kind: 'direct', tool: 'mail_archive', to: 'mail' };
function exampleJob({ from, kind, text, followUp = false }: HubEvent): Job {
  return {
    from,
    by: kind === 'clock' || kind === 'manual' ? kind : 'event',
    name: null,
    match: kind !== 'skip',
    wait: kind === 'wait',
    fail: kind === 'fail',
    actions: kind === 'multi' ? [ARCHIVE, NOTIFY] : [NOTIFY],
    simulated: true,
    text: kind === 'clock' ? 'Lunch reminder' : kind === 'manual' ? 'Manual test notification' : text,
    followUp,
  };
}
/** More actions than this are not told apart any more. */
const ACTIONS = 3;
function jobOf(run: Run, simulated = false): Job {
  const fail = run.result === 'failed';
  return {
    from: run.from,
    by: run.by,
    name: run.rule,
    match: run.result !== 'nothing',
    wait: run.waited && !fail && run.actions.length > 0,
    fail,
    actions: run.actions.length > 0 ? run.actions.slice(0, ACTIONS) : [NOTIFY],
    simulated,
    text: run.rule,
    followUp: false,
  };
}
/** Runs that wait for the machine; of more, the older ones without a failure are left out. */
const WAITING = 2;
/** A rule's notification waits for the machine to send it off, but not longer than this. */
const HELD = 20_000;
/** Its run is told a moment after it. */
const RUN_COMES = 6500;

export function workshopDrive(tower: Tower) {
  const room = $('#control-room');
  const queue: Job[] = [],
    parked: { job: Job; remaining: number; lift: number }[] = [];
  const held: { event: HubEvent; age: number }[] = [];
  let last: Run | null = null,
    idle = 0;
  const rack = $('#parked-capsule'),
    meter = $('#delay-meter');
  const status = $<SVGTextElement>('#rule-status');
  const capsule = $('#capsule');
  const light = $('#chamber-light'),
    charge = $('#charge-bar'),
    spark = $('#local-pulse');
  const leftDoor = $('#hatch-left'),
    rightDoor = $('#hatch-right');
  const rollers = room.querySelectorAll('.roller');
  const wheels = room.querySelectorAll('.drive-wheel,.carousel');
  const idlers = room.querySelectorAll('.idler');
  const clamp = (value: number) => Math.min(1, Math.max(0, value));
  const move = (el: Element, x: number, y: number) => set(el, 'transform', `translate(${x} ${y})`);
  let elapsed = 0,
    sent = 0;
  function showStatus(message: string) {
    if (status.textContent === message) return;
    idle = 0;
    sayIn(status, message);
    if (!tower.reduced) {
      status.getAnimations().forEach((animation) => animation.cancel());
      status.animate(
        [
          { opacity: 0.35, transform: 'translateY(1.5px)' },
          { opacity: 1, transform: 'translateY(0)' },
        ],
        { duration: 170, easing: 'ease-out' },
      );
    }
  }
  function grip(offset: number) {
    move($('.gripper'), 0, offset);
    set($('#gripper-rod'), 'height', 34 + offset);
  }
  function release(open: number, brightness: number) {
    move(leftDoor, -open * 11, 0);
    move(rightDoor, open * 11, 0);
    set(light, 'opacity', 0.22 + 0.78 * brightness);
    set(charge, 'height', 1 + brightness * 2);
  }
  const lift = $('#lift'),
    lamp = $('#output-light'),
    bar = $('#output-bar');
  function receive(progress: number, direct: boolean) {
    const travel = clamp(progress * 2),
      rise = clamp((progress - 0.5) * 4);
    const dissolve = clamp((progress - 0.75) * 4);
    const color = direct ? teal : gold;
    set(lamp, 'fill', direct ? 'url(#sphereGlow)' : 'url(#plasmaGlow)');
    set(lamp, 'opacity', 0.22 + 0.78 * rise);
    set(bar, 'fill', progress ? color : steelLight);
    move(lift, 0, tower.reduced ? 0 : -21 * rise * (1 - dissolve));
    return {
      x: 234 + 51 * travel + (direct ? 16 : -11) * dissolve,
      y: 188 - 21 * rise - (direct ? 0 : 22) * dissolve,
      size: 1 - 0.8 * dissolve,
    };
  }
  function reset(clearQueue = true) {
    if (clearQueue) {
      queue.length = parked.length = 0;
      set(rack, 'opacity', 0);
      set(meter, 'opacity', 0);
    }
    elapsed = sent = 0;
    release(0, 0);
    receive(0, true);
    set(spark, 'opacity', 0);
    room.classList.remove('running');
    set(capsule, 'opacity', 0);
    set($('#scanline'), 'opacity', 0);
    set($('#decision'), 'fill', steelLight);
    set($('#piston'), 'height', 24);
    $('.trap').removeAttribute('transform');
    $('.lens-carriage').removeAttribute('transform');
    $('#manual-key').removeAttribute('transform');
    grip(0);
    showStatus(tower.data.rooms.automations.sign || 'Automations');
  }
  const failure = (active: boolean) => room.classList.toggle('failed', active);
  function finish(message: string) {
    queue.shift();
    reset(false);
    showStatus(message);
  }
  /** Sends off what a rule does. A real notification is an event of its own, which has waited for this. */
  function dispatch(action: Action, job: Job) {
    if (action.kind === 'direct') {
      const text = action.tool.replaceAll('_', ' ');
      if (action.to === null || !tower.has(action.to)) return;
      const type = /archive/.test(action.tool) ? 'mail.archive' : 'automations.tool.called';
      tower.spawn({ type, from: 'automations', to: [action.to], direct: true, output: true, text, simulated: job.simulated, unwritten: !job.simulated });
    } else if (job.simulated) {
      tower.spawn({ type: 'automations.notification.requested', from: 'automations', to: ['notifier'], output: true, text: job.text, simulated: true });
    } else if (held.length > 0) letGo();
  }
  const letGo = () => tower.spawn({ ...held.shift()!.event, output: true });
  /** Keeps a rule's notification until the machine sends it off. */
  function hold(event: HubEvent) {
    held.push({ event, age: 0 });
  }
  function tickHeld(dt: number) {
    for (const item of held) item.age += dt;
    const busy = queue.length > 0 || parked.length > 0;
    if (held.length > 0 && held[0].age > (busy ? HELD : RUN_COMES)) letGo();
  }
  function enqueue(event: HubEvent) {
    // A real event that rules listen to shows up as a run, when one of them did something with it.
    if (!event.simulated || event.kind === undefined) return;
    queue.push(exampleJob(event));
    // In the delay demo a newsletter follows the bill through the same broker.
    if (event.followUp) tower.spawn(exampleEvent('skip'));
  }
  /** Acts out a rule that ran. */
  function act(run: Run, event: HubEvent) {
    if (run.result === 'failed') tower.record(event);
    if (run.result === 'running') return;
    if (run.result !== 'nothing' || last === null) last = run;
    queue.push(jobOf(run));
    while (queue.length > WAITING + 1) {
      const spare = queue.findIndex((job, i) => i > 0 && !job.fail);
      if (spare < 0) break;
      queue.splice(spare, 1);
    }
  }
  /** What the hub knows of the rules has changed. */
  function learn() {
    last ??= tower.data.known.automations ? lastRun(tower.data.known.automations as Rules) : null;
    if (queue.length === 0 && parked.length === 0) showStatus(tower.data.rooms.automations.sign || 'Automations');
  }
  function again(): boolean {
    if (last === null || tower.data.coreDown || tower.data.automationsDown) return false;
    reset();
    queue.push(jobOf(last, true));
    return true;
  }

  // The rack owns its own timer. Only the final lift shares the output lane.
  function tickRack(dt: number) {
    if (!parked.length) return;
    for (const item of parked) item.remaining = Math.max(0, item.remaining - dt);
    const item = parked[0];
    const outletBusy = queue.length && elapsed > 2200 && queue[0].match;
    if (!item.remaining && (item.lift || !outletBusy)) item.lift += dt;
    const rise = clamp(item.lift / 600);
    const send = clamp((item.lift - 600) / 1300);
    set(rack, 'opacity', 1);
    set(meter, 'opacity', 1);
    set(meter, 'width', (50 * item.remaining) / 6000);
    set($('#parked-color'), 'fill', send ? gold : (tower.colorOf(item.job.from ?? '') ?? teal));
    set($('#pause-mark'), 'opacity', send ? 0 : 1);
    set($('#resume-mark'), 'opacity', send ? 1 : 0);
    const output = send ? receive(send, false) : null;
    if (tower.reduced) move(rack, 234, 218);
    else if (output) set(rack, 'transform', `translate(${output.x} ${output.y}) scale(${output.size})`);
    else {
      move(rack, 234 + send * 51, 218 - rise * 30);
      if (item.lift) grip(36 * (1 - rise));
    }
    if (!queue.length) showStatus(item.lift ? 'Resuming · notify' : 'On hold · belt ready');
    if (send === 1) {
      parked.shift();
      set(rack, 'opacity', 0);
      set(meter, 'opacity', 0);
      receive(0, true);
      for (const action of item.job.actions) dispatch(action, item.job);
      if (!queue.length) showStatus('Delayed action sent');
    }
  }

  // When the simulation pauses both clocks stop together.
  function tick(dt: number) {
    tickRack(dt);
    tickHeld(dt);
    if (!queue.length) {
      // After a while the board says again what there is.
      idle += dt;
      if (idle > 5000 && !parked.length) showStatus(tower.data.rooms.automations.sign || 'Automations');
      return;
    }
    const job = queue[0];
    const { by, match, wait, fail, actions, name } = job;
    elapsed += dt;
    // A local trigger travels to the terminal first. Broker signals arrive
    // there via the main packet simulation, so they can start forming at once.
    const lead = localLeads[by];
    const travel = lead && !tower.reduced ? 550 : 0;
    if (lead && elapsed < travel) {
      const along = (elapsed / travel) * (lead.length - 1);
      const i = Math.floor(along),
        k = along - i;
      const [x, y] = lead[i],
        [u, v] = lead[i + 1];
      move(spark, x + (u - x) * k, y + (v - y) * k);
      set(spark, 'opacity', 1);
      if (by === 'manual') move($('#manual-key'), 0, 3 * Math.sin((Math.PI * elapsed) / travel));
      showStatus(name ?? (by === 'clock' ? 'Time due' : 'Manual request'));
      return;
    }
    set(spark, 'opacity', 0);
    $('#manual-key').removeAttribute('transform');
    const t = elapsed - travel - 480;
    const ramp = (start: number, length: number) => clamp((t - start) / length);
    const input = ramp(0, 480),
      belt = ramp(480, 1150),
      scan = ramp(1630, 1650);
    const lowered = Math.min(ramp(1630, 400), 1 - ramp(2820, 460));
    const turn = scan * scan * (3 - 2 * scan);
    const forming = ramp(-480, 400);
    if (t < 600) release(tower.reduced ? 0 : Math.min(ramp(-130, 180), 1 - ramp(350, 200)), 1 - ramp(0, 440));
    let x = 82 + 78 * belt;
    let y = 145 + 43 * input * input;
    let color = tower.colorOf(job.from ?? '') ?? gold,
      stamped = false,
      size = forming;
    room.classList.add('running');
    if (t < 1630) showStatus(name ?? (t < 0 ? 'Forming capsule' : by === 'clock' ? 'Time due' : by === 'manual' ? 'Manual request' : 'Event received'));
    else if (t < 3280) showStatus(t < 2820 ? 'Checking rules' : match ? 'Rule matched' : 'No match');
    if (!tower.reduced) {
      wheels.forEach((el) => set(el, 'transform', `rotate(${turn * 360})`));
      idlers.forEach((el) => set(el, 'transform', `rotate(${-turn * 540})`));
      move($('.lens-carriage'), 0, 18 * lowered);
      set($('#piston'), 'height', 24 + 18 * lowered);
      move($('#scanline'), 0, 10 * Math.sin(scan * 4 * Math.PI));
    }
    set($('#scanline'), 'opacity', lowered === 1 ? 1 : 0);
    set($('#decision'), 'fill', t < 2820 ? steelLight : match ? teal : brassLight);

    if (t >= 3280 && !match) {
      showStatus('No match · recycle');
      const drop = ramp(3480, 650);
      if (!tower.reduced) set($('.trap'), 'transform', `rotate(${71 * Math.sin(ramp(3280, 1100) * Math.PI)})`);
      y += drop * 39;
      size = 1 - drop;
      if (t >= 4380) {
        return finish('Nothing to do');
      }
    } else if (t >= 3280) {
      if (t < 4220) showStatus('Matched · sorting');
      x += 74 * ramp(3280, 940);
      if (wait && t >= 4220) {
        const lower = ramp(4220, 600);
        y += 30 * lower;
        if (!tower.reduced) grip(6 + 30 * lower);
        showStatus('Parking capsule');
        if (lower === 1) {
          parked.push({ job, remaining: 6000, lift: 0 });
          finish('On hold · belt ready');
          tickRack(0);
          return;
        }
      } else if (t >= 4220) {
        const index = Math.min(actions.length - 1, Math.floor((t - 4220) / 2100));
        const action = actions[index];
        const press = 4220 + index * 2100;
        if (!tower.reduced) grip(9 * Math.sin(ramp(press, 660) * Math.PI));
        const direct = action.kind === 'direct';
        if (fail && t >= press + 350) {
          failure(true);
          showStatus('Action failed');
          if (t >= press + 2700) {
            failure(false);
            return finish(name === null ? 'Failed · simulated' : `Failed · ${name}`);
          }
        } else {
          showStatus((actions.length > 1 ? `${index + 1}/${actions.length} · ` : '') + (direct ? action.tool.replaceAll('_', ' ') : 'Notify via broker'));
          stamped = t >= press + 330;
          if (stamped) color = direct ? teal : gold;
          if (t >= press + 600 && sent === index) {
            ({ x, y, size } = receive(ramp(press + 600, 1300), direct));
          }
          if (t >= press + 1900 && sent === index) {
            receive(0, true);
            dispatch(action, job);
            sent++;
            if (sent === actions.length) {
              return finish(actions.length > 1 ? `${actions.length} actions sent` : 'Action sent');
            }
          }
          if (sent > index) size = 0;
        }
      }
    }
    if (!tower.reduced) rollers.forEach((el) => set(el, 'transform', `rotate(${x * 12})`));
    set(capsule, 'opacity', size > 0 ? 1 : 0);
    if (tower.reduced) {
      x = t < 1630 ? 82 : t < 3280 || !match ? 160 : 234;
      y = t < 0 ? 145 : y > 210 ? 218 : 188;
    }
    set(capsule, 'transform', `translate(${x} ${y}) scale(${tower.reduced ? 1 : size})`);
    set($('#payload'), 'fill', color);
    set($('#stamp'), 'opacity', stamped ? 1 : 0);
    set($('#seam'), 'opacity', stamped ? 0 : 1);
  }
  return { enqueue, act, hold, isHolding: () => held.length > 0, learn, again, tick, reset };
}
