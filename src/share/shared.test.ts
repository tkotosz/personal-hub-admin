import { describe, expect, it } from 'vitest';
import { noteFor, noteWith, pageAddress, sharedNote, sharedTitle, sharedUrl } from './shared.ts';

describe('what was shared', () => {
  it('takes the address from url, or from the text (Chrome on Android puts it there)', () => {
    expect(sharedUrl({ url: 'https://a.example/x', text: '' })).toBe('https://a.example/x');
    expect(sharedUrl({ url: '', text: 'Mátra hills https://ride-notes.example/matra' })).toBe('https://ride-notes.example/matra');
    expect(sharedUrl({ url: '', text: 'just words' })).toBeNull();
  });

  it('keeps the rest of the text as a note, not the title again', () => {
    expect(sharedNote({ url: '', text: 'Mátra hills https://ride-notes.example/matra', title: 'Mátra hills' })).toBe('');
    expect(sharedNote({ url: '', text: 'Bring the passport', title: '' })).toBe('Bring the passport');
  });
});

describe('the address a page is kept under', () => {
  it('is the same however the page was shared', () => {
    expect(pageAddress('https://Example.com')).toBe('https://example.com/');
    expect(pageAddress('https://example.com/a?id=7&utm_source=app&utm_medium=share&fbclid=x')).toBe('https://example.com/a?id=7');
    expect(pageAddress('https://example.com/a#:~:text=a%20line')).toBe('https://example.com/a');
    expect(pageAddress('https://youtu.be/abc?si=who')).toBe('https://youtu.be/abc');
  });

  it('keeps what may tell pages apart', () => {
    expect(pageAddress('https://example.com/a?si=7#part')).toBe('https://example.com/a?si=7#part');
    expect(pageAddress('https://example.com/a?q=a%20b')).toBe('https://example.com/a?q=a%20b');
    expect(pageAddress('https://')).toBeNull();
  });
});

describe('the note it becomes', () => {
  const shared = { title: '', text: '', url: '', files: [] };

  it('is named by its title, its address, its first file or its first line', () => {
    const file = { key: 'k', name: 'scan.pdf', type: 'application/pdf', size: 1 };
    expect(sharedTitle({ ...shared, title: ' A page ', url: 'https://example.com/a' })).toBe('A page');
    expect(sharedTitle({ ...shared, url: 'https://example.com/a/' })).toBe('example.com/a');
    expect(sharedTitle({ ...shared, files: [file] })).toBe('scan.pdf');
    expect(sharedTitle({ ...shared, text: 'Bring the passport\nand the tickets' })).toBe('Bring the passport');
    expect(sharedTitle({ ...shared, text: 'x'.repeat(200) })).toHaveLength(80);
  });

  it('holds the words, then the address', () => {
    expect(noteWith(' Worth reading ', 'https://example.com/a')).toBe('Worth reading\nhttps://example.com/a');
    expect(noteWith('', 'https://example.com/a')).toBe('https://example.com/a');
    expect(noteWith('See https://example.com/a', 'https://example.com/a')).toBe('See https://example.com/a');
    expect(noteWith(' ', null)).toBe('');
  });

  it('says its title when it is added to another memory', () => {
    expect(noteFor({ title: 'A page' }, 'https://example.com/a')).toBe('A page\nhttps://example.com/a');
    expect(noteFor({ title: 'A page' }, 'A page I liked')).toBe('A page I liked');
    expect(noteFor({ title: '' }, ' ')).toBe('');
  });
});
