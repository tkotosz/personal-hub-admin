import { readdirSync, readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

it('knows nothing of the app: another site can take the map as it is', () => {
  const folder = new URL('./', import.meta.url);
  const imported = readdirSync(folder)
    .filter((file) => !file.endsWith('.test.ts'))
    .flatMap((file) => [...readFileSync(new URL(file, folder), 'utf8').matchAll(/(?:from|import) '([^']+)'/g)].map((m) => m[1]));
  expect(imported).toContain('./types.ts');
  expect(imported.filter((name) => !name.startsWith('./') && !/^maplibre-gl(\/|$)/.test(name))).toEqual([]);
});
