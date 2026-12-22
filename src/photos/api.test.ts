import { describe, expect, it } from 'vitest';
import { monthRange } from './api.ts';

describe('monthRange', () => {
  it('ends where the next month starts, over the end of a year too', () => {
    expect(monthRange('2026-07')).toEqual({ from: '2026-07-01T00:00:00.000Z', to: '2026-08-01T00:00:00.000Z' });
    expect(monthRange('2025-12')).toEqual({ from: '2025-12-01T00:00:00.000Z', to: '2026-01-01T00:00:00.000Z' });
  });
});
