import { describe, expect, it } from 'vitest';
import { add, canAdd, defaultLayout, deviceKind, fromDocument, move, preferencesKey, remove, setOption, toDocument, unusedOptions, type Layout } from './layout.ts';

const due = { id: 'matters.due', options: [{ key: 'today' }, { key: 'week' }] };
const open = { id: 'matters.open' };
const known = (id: string) => [due, open].find((w) => w.id === id);
const layout: Layout = [
  { widget: 'matters.due', option: 'today' },
  { widget: 'matters.open', option: null },
  { widget: 'files.inbox', option: null },
];

describe('the layout operations', () => {
  it('adds a widget at the end with its first option', () => {
    expect(add([], due)).toEqual([{ widget: 'matters.due', option: 'today' }]);
    expect(add([], open)).toEqual([{ widget: 'matters.open', option: null }]);
  });

  it('adds a widget with an option again, with an option not on Home yet', () => {
    expect(add(layout, due).at(-1)).toEqual({ widget: 'matters.due', option: 'week' });
    expect(unusedOptions(layout, due)).toEqual(['week']);
  });

  it('does not add a widget without options twice, nor one whose options are all used', () => {
    expect(canAdd(layout, open)).toBe(false);
    expect(add(layout, open)).toBe(layout);
    const both = add(layout, due);
    expect(canAdd(both, due)).toBe(false);
    expect(add(both, due)).toBe(both);
  });

  it('removes the widget at a place', () => {
    expect(remove(layout, 1).map((p) => p.widget)).toEqual(['matters.due', 'files.inbox']);
  });

  it('moves a widget forwards and backwards', () => {
    expect(move(layout, 0, 2).map((p) => p.widget)).toEqual(['matters.open', 'files.inbox', 'matters.due']);
    expect(move(layout, 2, 0).map((p) => p.widget)).toEqual(['files.inbox', 'matters.due', 'matters.open']);
    expect(move(layout, 1, 1)).toBe(layout);
    expect(move(layout, 0, 9)).toBe(layout);
  });

  it('changes an option and leaves the layout it came from as it was', () => {
    expect(setOption(layout, 0, 'week')[0]).toEqual({ widget: 'matters.due', option: 'week' });
    expect(layout[0].option).toBe('today');
  });
});

describe('layouts per kind of screen', () => {
  it('chooses the phone layout under 700 px', () => {
    expect(deviceKind(390)).toBe('phone');
    expect(deviceKind(699)).toBe('phone');
    expect(deviceKind(700)).toBe('wide');
    expect(preferencesKey('phone')).toBe('dashboard.phone');
  });

  it('has a default for each kind, a fresh copy every time', () => {
    expect(defaultLayout('phone').length).toBeGreaterThan(0);
    expect(defaultLayout('wide')).not.toEqual(defaultLayout('phone'));
    const a = defaultLayout('phone');
    a.pop();
    expect(defaultLayout('phone').length).toBe(a.length + 1);
  });
});

describe('a saved layout document', () => {
  it('round-trips', () => {
    const kept = layout.slice(0, 2);
    expect(fromDocument(toDocument(kept), known)).toEqual(kept);
  });

  it('drops widgets the app does not know and mends unknown options', () => {
    const document = {
      widgets: [{ widget: 'gone.widget', option: null }, { widget: 'matters.due', option: 'year' }, { widget: 'matters.open', option: 'x' }, 'nonsense'],
    };
    expect(fromDocument(document, known)).toEqual([
      { widget: 'matters.due', option: 'today' },
      { widget: 'matters.open', option: null },
    ]);
  });

  it('is no layout when it has no widgets list', () => {
    expect(fromDocument(null, known)).toBeNull();
    expect(fromDocument({ widgets: 'no' }, known)).toBeNull();
  });
});
