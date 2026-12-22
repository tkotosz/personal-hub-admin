import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { APPS } from './services.ts';

describe('Apps', () => {
  it('has a tile for every page the shell routes to', () => {
    const shell = readFileSync(new URL('./shell/Shell.tsx', import.meta.url), 'utf8');
    const routes = new Set([...shell.matchAll(/if \(path === '(\/[a-z/]*)'/g)].map((m) => m[1]));
    expect(routes).toContain('/coupons');
    expect(routes).toContain('/brain/memories');
    // Home, Apps itself and Search have their own tabs
    for (const tab of ['/', '/apps', '/search']) routes.delete(tab);
    const tiles = APPS.map((p) => p.path);
    expect([...routes].filter((r) => !tiles.includes(r))).toEqual([]);
    expect(new Set(tiles).size).toBe(tiles.length);
  });
});
