import { describe, expect, it } from 'vitest';
import { firstName, mindLabel, mindOf } from './makers.ts';

describe('whose memory it is', () => {
  it("is the mind its id starts with; one this app does not know keeps its own name", () => {
    expect(['owner/m1', 'claude/m1', 'chatgpt/m1', 'gemini/m1', 'muse/m1'].map(mindOf)).toEqual(['OWNER', 'CLAUDE', 'CHATGPT', 'GEMINI', 'MUSE']);
    expect(mindOf('someone/m1')).toBe('SOMEONE');
  });

  it("is said by name, the owner's from the login", () => {
    expect(mindLabel('OWNER', 'Robin')).toBe('Robin');
    expect(mindLabel('CHATGPT', 'Robin')).toBe('ChatGPT');
    expect(mindLabel('SOMEONE', 'Robin')).toBe('someone');
  });

  it("takes the owner's first name, and does without one", () => {
    expect(firstName('Robin Field')).toBe('Robin');
    expect(firstName(' ')).toBe('You');
    expect(firstName(undefined)).toBe('You');
  });
});
