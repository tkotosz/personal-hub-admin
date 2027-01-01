import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';

const folder = fileURLToPath(new URL('./', import.meta.url));
const files = readdirSync(folder, { recursive: true, encoding: 'utf8' }).filter((file) => /\.tsx?$/.test(file) && !/\.test\./.test(file));
const importsOf = (file: string): string[] => [...readFileSync(join(folder, file), 'utf8').matchAll(/(?:from|import) '([^']+)'|import\('([^']+)'\)/g)].map((m) => m[1] ?? m[2]);

it('knows nothing of the app: only its own files and what it says it needs', () => {
  const imported = files.flatMap((file) => importsOf(file).map((name) => (name.startsWith('.') ? normalize(join(dirname(file), name)) : name)));
  expect(imported).toContain('map/types.ts');
  expect(imported.filter((name) => name.startsWith('..') || (!files.includes(name) && !/^(react|react-dom|maplibre-gl)(\/|$)/.test(name)))).toEqual([]);
});

it('brings MapLibre only with the engine', () => {
  const seen = new Set<string>();
  const follow = (file: string): void => {
    if (seen.has(file)) return;
    seen.add(file);
    const text = readFileSync(join(folder, file), 'utf8');
    for (const [, name] of text.matchAll(/^(?:import|export) (?!type )[^;]*?'([^']+)';/gm)) {
      expect(name.startsWith('maplibre-gl'), `${file} imports MapLibre at once`).toBe(false);
      if (name.startsWith('.')) follow(normalize(join(dirname(file), name)));
    }
  };
  for (const entry of ['words', 'ui', 'map', 'trip', 'trail', 'lakes']) follow(`${entry}/index.ts`);
  expect(seen).toContain('map/polyline.ts');
});
