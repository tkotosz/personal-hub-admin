import { expect, it } from 'vitest';
import { keepChoices, keptChoices, layersOf, switched } from './layers.ts';

const on = (view: Parameters<typeof layersOf>[0], choices = {}) => layersOf(view, choices).filter((l) => l.isOn).map((l) => l.id);

it('shows everything on Everything, and what goes well with the other views', () => {
  expect(on('all')).toEqual(['places', 'routes', 'summits', 'visit']);
  expect(on('summits')).toEqual(['routes']);
  expect(on('places')).toEqual([]);
});

it('does not offer the layer a view is about', () => {
  expect(layersOf('routes', {}).map((l) => l.id)).toEqual(['places', 'summits', 'visit']);
});

it('keeps what was chosen for each view apart', () => {
  const choices = switched(switched({}, 'all', 'routes', false), 'places', 'visit', true);
  expect(on('all', choices)).toEqual(['places', 'summits', 'visit']);
  expect(on('places', choices)).toEqual(['visit']);
  expect(on('summits', choices)).toEqual(['routes']);
});

it('reads back what it kept, and nothing from what is broken', () => {
  const kept = new Map<string, string>();
  const storage = { getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => void kept.set(key, value) };
  expect(keptChoices(storage)).toEqual({});
  keepChoices(storage, { 'all.routes': false });
  expect(keptChoices(storage)).toEqual({ 'all.routes': false });
  for (const broken of ['{', 'null', '{"all.routes":"no"}']) expect(keptChoices({ getItem: () => broken })).toEqual({});
});
