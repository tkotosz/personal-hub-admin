import { describe, expect, it } from 'vitest';
import { base64url, keyBytes } from './notifications.ts';

describe('the push keys', () => {
  it('reads a VAPID public key (base64url, no padding) as its bytes', () => {
    const bytes = keyBytes('BAEC_-8');
    expect(Array.from(bytes)).toEqual([4, 1, 2, 255, 239]);
  });

  it('writes a subscription key as base64url without padding, and reads it back', () => {
    const raw = new Uint8Array([4, 250, 251, 252, 253, 254, 255, 0, 62, 63]);
    const text = base64url(raw.buffer);
    expect(text).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(Array.from(keyBytes(text))).toEqual(Array.from(raw));
  });

  it('gives an empty text for a missing key', () => {
    expect(base64url(null)).toBe('');
  });
});
