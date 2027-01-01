import { describe, expect, it } from 'vitest';
import { breadcrumbs, childPath, cleanPath, directoryOf, encodePath, formatSize, numbered, previewKind } from './api.ts';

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
  it('numbers a name already taken, before its ending', () => {
    expect(numbered('brain/note/m1/scan.pdf', 1)).toBe('brain/note/m1/scan.pdf');
    expect(numbered('brain/note/m1/scan.pdf', 2)).toBe('brain/note/m1/scan (2).pdf');
    expect(numbered('brain/v1.2/m1/scan', 3)).toBe('brain/v1.2/m1/scan (3)');
    expect(numbered('brain/note/m1/.scan', 2)).toBe('brain/note/m1/.scan (2)');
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
