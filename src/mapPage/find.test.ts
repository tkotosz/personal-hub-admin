import { expect, it } from 'vitest';
import { find } from './find.ts';

const named = (name: string) => ({ id: name, name }) as never;
const known = {
  countries: [],
  towns: [{ ...(named('Old Millford') as object), visited: true } as never, { ...(named('Míll') as object), visited: true } as never, { ...(named('Millpond') as object), visited: false } as never],
  summits: [named('Millstone Saddle'), named('Kettle Hill')],
  spots: undefined,
  activities: Array.from({ length: 20 }, (_, i) => named(`Mill loop ${i}`)),
};

it('finds by a part of the name, accents or not, the beginnings first, only towns that were visited', () => {
  const found = find(known, ' mill ');
  expect(found?.towns.map((t) => t.name)).toEqual(['Míll', 'Old Millford']);
  expect(found?.summits.map((s) => s.name)).toEqual(['Millstone Saddle']);
  expect(found?.spots).toEqual([]);
  expect(found?.activities).toHaveLength(8);
});

it('waits for two letters', () => {
  expect(find(known, 'm')).toBeNull();
});
