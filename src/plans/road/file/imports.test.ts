import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';

const plans = fileURLToPath(new URL('../../', import.meta.url));

/** Every file of the app the script of the file brings along, without what is only a type. */
function broughtBy(file: string, seen = new Set<string>()): Set<string> {
  if (seen.has(file)) return seen;
  seen.add(file);
  for (const [, , from] of readFileSync(file, 'utf8').matchAll(/^(import|export) (?!type )(?:[^;']*? from )?'(\.[^'?]+)(?:\?inline)?';/gm)) {
    const next = join(dirname(file), from);
    if (existsSync(next)) broughtBy(next, seen);
  }
  return seen;
}

it('the file to take along has only what works without the hub', () => {
  const files = [...broughtBy(join(plans, 'road/file/main.tsx'))].map((file) => relative(plans, file)).sort();
  expect(files).toEqual([
    'color.ts', 'loss.ts', 'road/DrawnLine.tsx', 'road/Heights.tsx', 'road/RoadView.tsx', 'road/card.ts', 'road/choices.ts', 'road/file/DayPage.tsx', 'road/file/FilePages.tsx', 'road/file/Overview.tsx', 'road/file/file.css', 'road/file/main.tsx',
    'road/file/makeFile.ts', 'road/keeping.ts', 'road/moment.ts', 'road/opening.ts', 'road/parts.tsx', 'road/places.ts', 'road/road.css', 'road/signs.tsx', 'road/times.ts', 'road/way.ts', 'road/words.ts', 'text.tsx', 'year/holidays.ts',
  ]);
});
