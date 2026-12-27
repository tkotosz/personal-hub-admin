import { describe, expect, it } from 'vitest';
import { canBePage } from './api.ts';

describe('shares', () => {
  it('offers a page for HTML only, not for the other types a browser runs', () => {
    expect(canBePage('text/html')).toBe(true);
    expect(canBePage('text/html; charset=utf-8')).toBe(true);
    for (const other of ['image/svg+xml', 'application/xhtml+xml', 'text/xml', 'application/xml', 'text/plain', 'text/htmlx']) expect(canBePage(other)).toBe(false);
  });
});
