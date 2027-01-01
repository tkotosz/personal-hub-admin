import { afterEach, expect, it, vi } from 'vitest';
import { keeperOf, type Kept } from './keeping.ts';

afterEach(() => vi.unstubAllGlobals());

it('keeps everything in the address where a page may keep nothing, also words with a ~', () => {
  const location = { hash: '#day/3' };
  vi.stubGlobal('localStorage', undefined);
  vi.stubGlobal('location', location);
  vi.stubGlobal('history', { state: null, replaceState: (_: unknown, _title: string, hash: string) => void (location.hash = hash) });
  const keeper = keeperOf('made');
  expect(keeper.read()).toEqual({ days: {}, packed: [] });
  const kept: Kept = { days: { '2031-06-01': { late: 30 } }, packed: ['Cash (~200)', 'Lamp ~'] };
  keeper.write(kept);
  expect([keeper.read(), location.hash.startsWith('#day/3~')]).toEqual([kept, true]);
});
