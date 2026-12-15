import { describe, expect, it } from 'vitest';
import { mailState, size } from './mail.ts';

const now = new Date('2026-12-15T08:00:00Z');

describe('mailState', () => {
  it('is fine with a watch that has not ended and no problem', () => {
    expect(mailState({ problem: null, watchExpiresAt: '2026-12-22T08:00:00.000Z' }, now)).toEqual({
      ok: true,
      text: 'Gmail announces new mail to the hub.',
    });
  });

  it('says what to do about a missing or failing connection', () => {
    expect(mailState({ problem: 'NOT_GRANTED', watchExpiresAt: null }, now).text).toContain('Connections screen');
    expect(mailState({ problem: 'FAILING', watchExpiresAt: null }, now).text).toContain('connect it again');
  });

  it('is not fine without a watch, or with one that ended', () => {
    expect(mailState({ problem: null, watchExpiresAt: null }, now).ok).toBe(false);
    expect(mailState({ problem: null, watchExpiresAt: '2026-12-15T07:59:59.000Z' }, now).ok).toBe(false);
  });

  it('shows a problem it does not know as it is', () => {
    expect(mailState({ problem: 'SOMETHING_NEW', watchExpiresAt: null }, now)).toEqual({
      ok: false,
      text: 'The last try failed: SOMETHING_NEW.',
    });
  });
});

describe('size', () => {
  it('is in B, kB or MB', () => {
    expect(size(999)).toBe('999 B');
    expect(size(48_213)).toBe('48 kB');
    expect(size(2_450_000)).toBe('2.5 MB');
  });
});
