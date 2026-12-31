import { describe, expect, it } from 'vitest';
import { bookmarked, contextMemory, filePath, happenedText, listLine, memoryId, memoryPath, numbered, propertyFacts, referenceView, relation, reminderContext, siteOf } from './memories.ts';

it("keeps the slash of a memory's id in its address, as search writes it", () => {
  expect(memoryPath('owner/m1')).toBe('/brain/memories/owner/m1');
  expect(memoryId('/brain/memories/owner/m1')).toBe('owner/m1');
  expect(memoryId('/brain/memories/owner%2Fm1')).toBe('owner/m1');
});

it('reads the memory a reminder is about from its context', () => {
  for (const id of ['owner/m1', 'claude/m1', 'chatgpt/m1', 'gemini/m1', 'muse/m1']) expect(contextMemory(reminderContext(id))).toBe(id);
  for (const other of [undefined, null, 5, '', 'bills:1', 'brain:', 'brain:owner/', 'brain:owner/a/b', 'brain:someone/m1']) expect(contextMemory(other)).toBeNull();
});

it("keeps a file in the memory's own folder, whatever its name", () => {
  const memory = { id: 'owner/m1', kind: 'CONTRACT' } as const;
  expect(filePath(memory, 'policy.pdf')).toBe('brain/contract/m1/policy.pdf');
  expect(filePath(memory, '../a/b\\c')).toBe('brain/contract/m1/-a-b-c');
  expect(filePath(memory, '..')).toBe('brain/contract/m1/file');
});

it('numbers a name already taken, before its ending', () => {
  expect(numbered('brain/note/m1/scan.pdf', 1)).toBe('brain/note/m1/scan.pdf');
  expect(numbered('brain/note/m1/scan.pdf', 2)).toBe('brain/note/m1/scan (2).pdf');
  expect(numbered('brain/v1.2/m1/scan', 3)).toBe('brain/v1.2/m1/scan (3)');
  expect(numbered('brain/note/m1/.scan', 2)).toBe('brain/note/m1/.scan (2)');
});

describe('a reference', () => {
  const view = (address: string, smallCopy: unknown, goneAt: string | null = null) => referenceView({ address, smallCopy, goneAt, brokenAt: null });

  it('opens a file in its folder', () =>
    expect(view('hub://files/f1', { name: 'a.pdf', path: 'brain/note/m1/a.pdf' })).toEqual({ title: 'a.pdf', sub: 'file', to: '/browse?path=brain%2Fnote%2Fm1&file=f1', outside: false }));

  it.each([
    ['hub://activities/a1', {}, '/activities?activity=a1'],
    ['hub://mail/m1', {}, '/mail?message=m1'],
    ['hub://inventory/i1', { type: 'item' }, '/inventory?item=i1'],
    ['hub://inventory/p1', { type: 'purchase' }, '/inventory?purchase=p1'],
    ['hub://elsewhere/x1', {}, null],
  ])('%s opens at its service', (address, copy, to) => expect(view(address, copy).to).toBe(to));

  it('opens a web address outside, and nothing else', () => {
    expect(view('https://example.com/a', { title: 'A page' })).toEqual({ title: 'A page', sub: 'example.com', to: 'https://example.com/a', outside: true });
    expect(view('javascript:alert(1)', {}).to).toBeNull();
  });

  it('leads nowhere when its record is gone', () =>
    expect(view('hub://mail/m1', { subject: 'Hello' }, '2031-01-01T00:00:00Z')).toEqual({ title: 'Hello', sub: 'mail · gone', to: null, outside: false }));
});

it('says what a linked memory is to this one, from either end', () => {
  expect(relation({ type: 'REPLACED_BY', outgoing: true, status: 'CONFIRMED' })).toBe('replaced by');
  expect(relation({ type: 'REPLACED_BY', outgoing: false, status: 'CONFIRMED' })).toBe('replaces');
  expect(relation({ type: 'ABOUT', outgoing: true, status: 'PROPOSED' })).toBe('about (proposed)');
  expect(relation({ type: 'NEW_KIND', outgoing: true, status: 'CONFIRMED' })).toBe('new_kind');
});

it('writes properties in words and leaves out the empty ones', () => {
  expect(propertyFacts({ birth_year: 1990, labels: ['A', 'B'], paper_only: true, to: [], number: null, shape: { a: 1 } })).toEqual([
    ['Birth year', '1990'], ['Labels', 'A, B'], ['Paper only', 'yes'], ['Shape', '{"a":1}'],
  ]);
  expect(propertyFacts(null)).toEqual([]);
});

it('says when it happened, the hour only when there is one', () => {
  const at = (...parts: [number, number, number, number?, number?, number?]) => new Date(...parts).toISOString();
  expect(happenedText(null, null)).toBeNull();
  expect(happenedText(at(2031, 4, 1), null)).toBe('1 May 2031');
  expect(happenedText(at(2031, 4, 1), at(2031, 4, 1, 23, 59, 59))).toBe('1 May 2031');
  expect(happenedText(at(2031, 4, 1), at(2031, 4, 9))).toBe('1 May 2031 – 9 May 2031');
  expect(happenedText(at(2031, 4, 1, 10, 30), null)).toBe('1 May 2031, 10:30');
  expect(happenedText(null, at(2031, 4, 1))).toBe('until 1 May 2031');
  expect(happenedText('2031-05-01T00:00:00.000Z', '2032-05-01T00:00:00.000Z')).toBe('1 May 2031 – 1 May 2032');
});

it('tells the memories of a kind apart', () => {
  const listed = { id: 'owner/m1', title: 'M', happenedFrom: null, linkCount: 0 };
  expect(listLine({ ...listed, kind: 'PERSON', properties: { birthday: '03-15' } })).toBe('born 15 March');
  expect(listLine({ ...listed, kind: 'CONTRACT', properties: { number: 'EX-1' }, happenedFrom: new Date(2031, 4, 1).toISOString() })).toBe('EX-1 · 1 May 2031');
  expect(listLine({ ...listed, kind: 'CONTRACT', properties: { number: 'EX-1' } }, true)).toBe('contract · EX-1');
  expect(listLine({ ...listed, kind: 'NOTE', properties: null }, true)).toBe('note');
  expect(listLine({ ...listed, kind: 'NOTE', properties: null })).toBe('note');
  expect(listLine({ ...listed, kind: 'NOTE', properties: null, linkCount: 1 })).toBe('note · 1 link');
  expect(listLine({ ...listed, kind: 'NOTE', properties: null, linkCount: 3 })).toBe('note · 3 links');
  expect(listLine({ ...listed, kind: 'BOOKMARK', properties: { site: 'example.com' } })).toBe('example.com');
});

it('knows the page a bookmark is of', () => {
  const reference = (address: string) => ({ id: address, address, smallCopy: {}, goneAt: null, brokenAt: null });
  const references = [reference('hub://files/f1'), reference('https://www.example.com/a')];
  expect(bookmarked({ kind: 'BOOKMARK', references })).toBe('https://www.example.com/a');
  expect(bookmarked({ kind: 'BOOKMARK', references: [] })).toBeNull();
  expect(bookmarked({ kind: 'NOTE', references })).toBeNull();
  expect(siteOf('https://www.example.com/a')).toBe('example.com');
});
