import { describe, expect, it } from 'vitest';
import { base64url, deliveryText, emailProblemText, keyBytes } from './notifications.ts';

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

describe('email', () => {
  it('says what to do without an address or a Gmail connection', () => {
    expect(emailProblemText(null, null)).toBe('No address: notifications are not emailed.');
    expect(emailProblemText('NOT_GRANTED', 'owner@example.org')).toContain('Connections screen');
    expect(emailProblemText(null, 'owner@example.org')).toBeNull();
    expect(emailProblemText('SOMETHING', 'owner@example.org')).toBe('Email cannot go now: SOMETHING.');
  });

  it('shows an email delivery as email, a push by its device', () => {
    const at = '2026-12-15T08:00:00.000Z';
    expect(deliveryText({ channel: 'EMAIL', device: null, status: 'FAILED', at, error: 'Email unavailable: not_granted' })).toBe(
      'email: failed (Email unavailable: not_granted)',
    );
    expect(deliveryText({ channel: 'PUSH', device: { id: 'd1', name: 'Phone' }, status: 'SENT', at, error: null })).toBe('Phone: sent');
    expect(deliveryText({ channel: 'PUSH', device: null, status: 'GONE', at, error: null })).toBe('removed device: gone');
  });
});
