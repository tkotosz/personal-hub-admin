import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';

const src = fileURLToPath(new URL('../', import.meta.url));

/** Every file of the app the guests' page brings along, without what is only a type. */
function broughtBy(file: string, seen = new Set<string>()): Set<string> {
  if (seen.has(file)) return seen;
  seen.add(file);
  for (const [, , from] of readFileSync(file, 'utf8').matchAll(/^(import|export) (?!type )(?:[^;']*? from )?'(\.[^']+)';/gm)) {
    const next = join(dirname(file), from);
    if (existsSync(next)) broughtBy(next, seen);
  }
  return seen;
}

it('gives guests of a shared trip nothing of the owner: no switches, no questions to the hub', () => {
  const files = [...broughtBy(join(src, 'guest/main.tsx'))].map((file) => relative(src, file)).sort();
  expect(files).toEqual(['guest/copy.ts', 'guest/main.tsx', 'styles.css', 'trips/trip.css', 'ui/pictures.ts']);
  expect(readFileSync(join(src, 'styles.css'), 'utf8')).not.toMatch(/\.site-/);
});
