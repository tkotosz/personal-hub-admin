import { describe, expect, it } from 'vitest';
import { adminRoute, byMeaningOnly } from './api.ts';

describe('search', () => {
  it("opens a link in the contract's short form at the screen's own address", () => {
    expect(adminRoute('/activities/01a2-x')).toBe('/activities?activity=01a2-x');
    expect(adminRoute('/videos/v1')).toBe('/videos?video=v1');
    expect(adminRoute('/media/m1')).toBe('/media?entry=m1');
    expect(adminRoute('/browse?path=owner-notes&file=f1')).toBe('/browse?path=owner-notes&file=f1');
    expect(adminRoute('/activities')).toBe('/activities');
    expect(adminRoute('/activities/map')).toBe('/activities/map');
    // the automations' own links (run failed, rule paused) are already the screen's address
    expect(adminRoute('/automations?run=r1')).toBe('/automations?run=r1');
    expect(adminRoute('/automations?rule=a1')).toBe('/automations?rule=a1');
  });
  it('tells a hit without any of the words from the others', () => {
    expect(byMeaningOnly({ foundBy: ['MEANING'] })).toBe(true);
    expect(byMeaningOnly({ foundBy: ['WORDS', 'MEANING'] })).toBe(false);
    expect(byMeaningOnly({ foundBy: ['WORDS'] })).toBe(false);
  });
  it('opens the start page for anything that is not a path of the app', () => {
    expect(adminRoute('https://evil.example/x')).toBe('/');
    expect(adminRoute('//evil.example/x')).toBe('/');
  });
});

