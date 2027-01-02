import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';

const src = fileURLToPath(new URL('../', import.meta.url));

/** Every file of the app the guests' page brings along, without what is only a type. */
function broughtBy(file: string, seen = new Set<string>()): Set<string> {
  if (seen.has(file)) return seen;
  seen.add(file);
  const text = readFileSync(file, 'utf8');
  const later = [...text.matchAll(/\bimport\('(\.[^']+)'\)/g)].map(([, from]) => from);
  for (const from of [...[...text.matchAll(/^(import|export) (?!type )(?:[^;']*? from )?'(\.[^']+)';/gm)].map(([, , one]) => one), ...later]) {
    const next = join(dirname(file), from);
    if (existsSync(next)) broughtBy(next, seen);
  }
  return seen;
}

it('gives guests of a shared trip nothing of the owner: no switches, no questions to the hub', () => {
  const files = [...broughtBy(join(src, 'guest/main.tsx'))].map((file) => relative(src, file)).sort();
  expect(files).toEqual([
    'guest/GuestPlanPage.tsx', 'guest/copy.ts', 'guest/main.tsx', 'ideas/gpx.ts', 'plans/color.ts', 'plans/loss.ts', 'plans/road/opening.ts', 'plans/road/words.ts', 'plans/shape.ts', 'plans/text.tsx',
    'plans/trip/DayStory.tsx', 'plans/trip/HeightsStrip.tsx', 'plans/trip/OnTrail.tsx', 'plans/trip/Overview.tsx', 'plans/trip/PlanView.tsx', 'plans/trip/Stage.tsx', 'plans/trip/along.ts', 'plans/trip/apart.ts',
    'plans/trip/drives.ts', 'plans/trip/files.ts', 'plans/trip/heights.ts', 'plans/trip/parts.tsx', 'plans/trip/plan.css', 'plans/trip/planMap.ts', 'plans/trip/signs.tsx', 'plans/trip/words.ts',
    'styles.css', 'trips/trip.css', 'ui/Link.tsx', 'ui/pictures.ts',
  ]);
  for (const file of files) expect(readFileSync(join(src, file), 'utf8'), file).not.toMatch(/graphql|\btoken\b/i);
  expect(readFileSync(join(src, 'styles.css'), 'utf8')).not.toMatch(/\.site-/);
});
