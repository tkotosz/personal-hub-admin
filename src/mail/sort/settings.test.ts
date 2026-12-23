import assert from 'node:assert/strict';
import { test } from 'vitest';
import { defaultSwipes, emptyFilters, newPile, readPile, swipeOf, unreadPile } from './pile.ts';
import { defaultSettings, restoreSettings, withCurrentLabels } from './settings.ts';

const later = { id: 'Label_1', name: 'Later' };
const bills = { id: 'Label_2', name: 'Bills' };
const addLabel = (label: typeof later) => ({ id: 'addLabel' as const, label });
const removeLabel = (label: typeof later) => ({ id: 'removeLabel' as const, label });

test('missing or broken settings fall back to the default piles, Unread and Read', () => {
  assert.deepEqual(restoreSettings(null), defaultSettings);
  assert.deepEqual(restoreSettings('nonsense'), defaultSettings);
  assert.deepEqual(restoreSettings({ piles: [{ name: 'No id' }, { id: 'x', name: '  ' }] }).piles, defaultSettings.piles);
  assert.deepEqual(
    defaultSettings.piles.map(pile => pile.name),
    ['Unread', 'Read'],
  );
  assert.deepEqual(unreadPile.swipes.right, swipeOf('markRead', 'archive'), 'right marks read and archives');
  assert.deepEqual(unreadPile.swipes.down, swipeOf('markRead'));
  assert.deepEqual(readPile.filters, { ...emptyFilters, read: 'read', where: 'inbox' }, 'Read is read inbox mail');
  assert.deepEqual(readPile.swipes.right, swipeOf('archive'), 'read mail needs no marking read');
  assert.deepEqual(readPile.swipes.down, swipeOf('skip'));
  for (const direction of ['right', 'left', 'up', 'down'] as const) {
    assert.deepEqual(newPile('p1', 'Later').swipes[direction], swipeOf('skip'), 'a new pile changes nothing until set up');
  }
});

test('a saved pile keeps its filters and swipes; anything invalid falls back', () => {
  const restored = restoreSettings({
    piles: [
      {
        id: 'p1',
        name: ' Accounting ',
        filters: {
          read: 'any',
          where: 'nowhere',
          hasLabels: [later, later, { id: '' }],
          lacksLabels: 'x',
          search: ' older_than:30d ',
        },
        swipes: {
          right: { actions: [removeLabel(later)] },
          left: { actions: [addLabel(later), addLabel(bills)] },
          up: { actions: [{ id: 'addLabel' }] },
          down: { actions: [{ id: 'unsubscribe' }] },
        },
      },
      { id: 'p1', name: 'Same id again' },
    ],
  });
  assert.equal(restored.piles.length, 1, 'ids are unique');
  assert.deepEqual(restored.piles[0], {
    id: 'p1',
    name: 'Accounting',
    filters: { ...emptyFilters, where: 'inbox', hasLabels: [later], search: 'older_than:30d' },
    swipes: {
      right: { actions: [removeLabel(later)], allFromSender: false, name: '' },
      left: { actions: [addLabel(later), addLabel(bills)], allFromSender: false, name: '' },
      up: defaultSwipes.up,
      down: defaultSwipes.down,
    },
  });
});

test('a swipe of several actions is restored; each counts once, Read or Skip stand alone, and an unknown action is dropped', () => {
  const restore = (saved: unknown) =>
    restoreSettings({ piles: [{ id: 'p', name: 'P', swipes: { right: saved } }] }).piles[0]!.swipes.right;
  assert.deepEqual(
    restore({
      actions: [{ id: 'markRead' }, addLabel(later), addLabel(later), { id: 'addLabel' }, { id: 'archive' }, { id: 'nope' }],
    }),
    { actions: [{ id: 'markRead' }, addLabel(later), { id: 'archive' }], allFromSender: false, name: '' },
  );
  assert.deepEqual(restore({ actions: [{ id: 'archive' }, { id: 'skip' }] }), swipeOf('skip'));
  assert.deepEqual(restore({ actions: [{ id: 'star' }, { id: 'important' }] }), swipeOf('star', 'important'));
  assert.deepEqual(restore({ actions: [{ id: 'reply' }] }), defaultSwipes.right, 'a swipe of only an unknown action falls back');
  assert.deepEqual(restore({ actions: [] }), defaultSwipes.right, 'a swipe with no action falls back');
  assert.deepEqual(restore({ actions: [{ id: 'unsubscribe' }] }), defaultSwipes.right, 'unsubscribe is not a swipe');
});

test('the dedicated filters are restored when valid, and left empty otherwise', () => {
  const restore = (filters: unknown) => restoreSettings({ piles: [{ id: 'p', name: 'P', filters }] }).piles[0]!.filters;
  assert.deepEqual(
    restore({ category: 'updates', olderThan: { count: 6, unit: 'm' }, from: ' bank ', hasAttachment: true, noLabels: true }),
    {
      ...emptyFilters,
      read: 'unread',
      where: 'inbox',
      category: 'updates',
      olderThan: { count: 6, unit: 'm' },
      from: 'bank',
      hasAttachment: true,
      noLabels: true,
    },
  );
  const broken = restore({ category: 'spam', olderThan: { count: 0.5, unit: 'w' }, from: 3, hasAttachment: 'yes' });
  assert.deepEqual(broken, { ...emptyFilters, read: 'unread', where: 'inbox' });
  assert.equal(restore({ olderThan: { count: 2, unit: 'w' } }).olderThan, null);
});

test('labels take their current names from Gmail, and a deleted one drops out', () => {
  const pile = {
    ...newPile('p1', 'Accounting'),
    filters: { ...newPile('p1', 'x').filters, hasLabels: [later], lacksLabels: [bills] },
    swipes: {
      ...defaultSwipes,
      right: { actions: [removeLabel(later)], allFromSender: false, name: '' },
      left: { actions: [addLabel(later), addLabel(bills), { id: 'archive' as const }], allFromSender: false, name: '' },
    },
  };
  const renamed = withCurrentLabels({ ...defaultSettings, piles: [pile] }, [{ id: 'Label_1', name: 'Todo accounting' }]);
  const updated = renamed.piles[0]!;
  assert.deepEqual(updated.filters.hasLabels, [{ id: 'Label_1', name: 'Todo accounting' }]);
  assert.deepEqual(updated.filters.lacksLabels, []);
  const renamedLabel = { id: 'Label_1', name: 'Todo accounting' };
  assert.deepEqual(updated.swipes.right, { actions: [removeLabel(renamedLabel)], allFromSender: false, name: '' });
  assert.deepEqual(
    updated.swipes.left,
    { actions: [addLabel(renamedLabel), { id: 'archive' }], allFromSender: false, name: '' },
    'the deleted label leaves the swipe',
  );

  const gone = withCurrentLabels({ ...defaultSettings, piles: [pile] }, []).piles[0]!;
  assert.deepEqual(gone.swipes.right, swipeOf('skip'), 'a swipe left with no action skips');
  assert.deepEqual(gone.swipes.left, swipeOf('archive'));
});

test('a swipe can cover all from the sender, where its action allows', () => {
  const restored = restoreSettings({
    piles: [
      {
        id: 'p',
        name: 'P',
        swipes: { right: { actions: [{ id: 'archive' }], allFromSender: true }, up: { actions: [{ id: 'read' }], allFromSender: true } },
      },
    ],
  }).piles[0]!;
  assert.equal(restored.swipes.right.allFromSender, true);
  assert.equal(restored.swipes.up.allFromSender, false, 'reading is about one conversation');
  assert.equal(restored.swipes.left.allFromSender, false);
});

test("a swipe's name is kept, trimmed and limited, and survives a label rename", () => {
  const restore = (name: unknown) =>
    restoreSettings({ piles: [{ id: 'p', name: 'P', swipes: { left: { actions: [{ id: 'archive' }], name } } }] }).piles[0]!;
  assert.equal(restore('  File invoice ').swipes.left.name, 'File invoice');
  assert.equal(restore('x'.repeat(50)).swipes.left.name.length, 30);
  assert.equal(restore(42).swipes.left.name, '');
  const named = restore('Filed');
  const renamed = withCurrentLabels({ ...defaultSettings, piles: [named] }, []);
  assert.equal(renamed.piles[0]!.swipes.left.name, 'Filed');
});
