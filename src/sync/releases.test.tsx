import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { syncWidgets } from '../home/widgets/sync.tsx';
import { releaseStatus, releaseWindow, type Releases } from './releases.ts';

const now = new Date('2026-12-27T23:00:00Z');
const widget = syncWidgets.find(w => w.id === 'sync.upcomingReleases')!;
function sample(): Releases {
  return {
    connectionsStatus: { credentials: [{ provider: 'tmdb', status: 'CONNECTED', grants: [{ service: 'sync' }] }] },
    syncReleases: {
      nodes: [], totalCount: 0, missingIds: 0, failed: false, stale: false, refreshedAt: now.toISOString(),
      source: { id: 'tmdb', enabled: true, fetchAsked: false }, pageInfo: { hasNextPage: false, endCursor: null },
    },
  };
}

describe('Regional cinema releases', () => {
  it('rolls both windows forward at midnight in Budapest, including across New Year', () => {
    expect(releaseWindow(new Date(+now - 1))).toEqual({
      today: '2026-12-27', start: '2026-12-21', sunday: '2026-12-27', through: '2027-01-03', end: '2027-01-19',
    });
    expect(widget.variables!(null, now)).toEqual({ region: 'HU', from: '2026-12-28', through: '2027-01-10', first: 5 });
    expect(releaseWindow(new Date('2027-03-28T22:00:00Z')).start).toBe('2027-03-29');
  });

  it('distinguishes an empty calendar, stale dates and setup problems', () => {
    const data = sample();
    const draw = () => renderToStaticMarkup(<>{widget.draw(data, 'US', now)}</>);
    expect(draw()).toContain('No cinema openings');
    expect(widget.link('US', data)).toBe('/sources?releases=US');
    data.syncReleases.stale = true;
    expect(draw()).toContain('stale');
    data.syncReleases.failed = true;
    expect(draw()).toContain('Refresh failed');
    data.syncReleases.refreshedAt = null;
    expect(draw()).toContain('TMDB fetch failed');
    expect(draw()).not.toContain('No cinema openings');
    data.syncReleases.failed = false;
    expect(releaseStatus(data)).toContain('Waiting');
    data.syncReleases.source.enabled = false;
    expect(draw()).toContain('off');
    data.connectionsStatus.credentials = [];
    expect(draw()).toContain('Connect TMDB');
  });
});
