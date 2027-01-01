import { expect, it } from 'vitest';
import { day, planOf } from '../made.ts';
import { fileName, takeAlongFile, type TakenAlong } from './makeFile.ts';

const SCRIPTS = /<script(?: type="application\/json" id="plan")?>([\s\S]*?)<\/script>/g;

it('whatever is written in the plan stays data, and comes out as it was', () => {
  const plan = planOf('</script><script>alert(1)</script> <!-- $& $1', [day(1, { title: '<img src=x onerror=alert(1)> \u2028 “é” &lt;' })]);
  const file = takeAlongFile(plan, 'run()', '2031-05-30');
  const [data, code, ...more] = [...file.matchAll(SCRIPTS)].map(([, inside]) => inside);
  expect([code, more]).toEqual(['run()', []]);
  expect(data).not.toContain('<');
  expect(JSON.parse(data) as TakenAlong).toEqual({ plan, savedOn: '2031-05-30' });
});

it('the script can not end its element either, and means the same', () => {
  const script = 'globalThis.made = ["<script></script>", "<!-- $& -->", 1 < 2]';
  const file = takeAlongFile(planOf('A trip', [day(1)]), script, '2031-05-30');
  const code = [...file.matchAll(SCRIPTS)][1][1];
  new Function(code)();
  expect((globalThis as unknown as { made: unknown }).made).toEqual(['<script></script>', '<!-- $& -->', true]);
});

it('asks for nothing from anywhere', () => {
  const file = takeAlongFile(planOf('A trip', [day(1)]), '', '2031-05-30');
  expect(file).toContain("default-src 'none'");
  expect(file).not.toMatch(/(src|href)="(?!data:,)/);
});

it('is named after the trip', () => expect([fileName('The Lantern Coast'), fileName('Árvíztűrő / Tour #2'), fileName('…')]).toEqual(['the-lantern-coast.html', 'arvizturo-tour-2.html', 'trip.html']));
