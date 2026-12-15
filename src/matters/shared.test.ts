import { describe, expect, it } from 'vitest';
import { sharedNote, sharedUrl } from './shared.ts';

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
