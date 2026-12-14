import { describe, expect, it } from 'vitest';
import { sharedNote, sharedUrl } from './shared.ts';

describe('what was shared', () => {
  it('takes the address from url, or from the text (Chrome on Android puts it there)', () => {
    expect(sharedUrl({ url: 'https://a.example/x', text: '' })).toBe('https://a.example/x');
    expect(sharedUrl({ url: '', text: 'Soča valley https://ride-notes.example/soca' })).toBe('https://ride-notes.example/soca');
    expect(sharedUrl({ url: '', text: 'just words' })).toBeNull();
  });

  it('keeps the rest of the text as a note, not the title again', () => {
    expect(sharedNote({ url: '', text: 'Soča valley https://ride-notes.example/soca', title: 'Soča valley' })).toBe('');
    expect(sharedNote({ url: '', text: 'Bring the passport', title: '' })).toBe('Bring the passport');
  });
});
