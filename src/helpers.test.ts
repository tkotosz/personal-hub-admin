// Unit tests of the screens' pure helpers.
import { describe, expect, it } from 'vitest';
import { duration, km } from './activities.ts';
import { breadcrumbs, childPath, cleanPath, directoryOf, encodePath, formatSize, previewKind } from './files.ts';
import { status, type Greeting } from './greetings.ts';

describe('files', () => {
  it('encodes each path segment and keeps the slashes', () => {
    expect(encodePath('wornways/videos/a b#1.mp4')).toBe('wornways/videos/a%20b%231.mp4');
  });
  it('formats sizes', () => {
    expect(formatSize(512)).toBe('512 B');
    expect(formatSize(3165708)).toBe('3.0 MB');
    expect(formatSize(250 * 1024 * 1024)).toBe('250 MB');
  });
  it('knows what the page can show', () => {
    expect(previewKind('video/mp4')).toBe('video');
    expect(previewKind('image/png')).toBe('image');
    expect(previewKind('audio/ogg')).toBe('audio');
    expect(previewKind('application/zip')).toBeNull();
  });
  it('walks a path as breadcrumbs', () => {
    expect(breadcrumbs('photos/2026/june')).toEqual([
      { name: 'photos', path: 'photos' },
      { name: '2026', path: 'photos/2026' },
      { name: 'june', path: 'photos/2026/june' },
    ]);
    expect(breadcrumbs('')).toEqual([]);
  });
  it('finds the directory of a file', () => {
    expect(directoryOf('photos/2026/a.jpg')).toBe('photos/2026');
  });
  it('cleans typed paths and makes a new folder below the current one', () => {
    expect(cleanPath(' /photos//2026/ ')).toBe('photos/2026');
    expect(childPath(null, 'documents')).toBe('documents');
    expect(childPath('photos', ' 2026/june/ ')).toBe('photos/2026/june');
  });
});

describe('activities', () => {
  it('shows distances and durations in the screen units', () => {
    expect(km(42300)).toBe('42.3 km');
    expect(duration(3912)).toBe('1:05:12');
  });
});

describe('greetings', () => {
  const greeting = (publishedAt: string | null, updatedAt: string): Greeting =>
    ({ id: "1", message: "Hi", createdAt: "2026-01-01T00:00:00Z", updatedAt, publishedAt, deletedAt: null });
  it('tells draft, published and changed apart', () => {
    expect(status(greeting(null, '2026-01-01T00:00:00Z'))).toBe('draft');
    expect(status(greeting('2026-01-02T00:00:00Z', '2026-01-02T00:00:00Z'))).toBe('published');
    expect(status(greeting('2026-01-02T00:00:00Z', '2026-01-03T00:00:00Z'))).toBe('changed');
  });
});
