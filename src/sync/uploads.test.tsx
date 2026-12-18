import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { syncWidgets } from '../home/widgets/sync.tsx';
import type { Uploads } from './UploadsPage.tsx';

it('keeps YouTube off disk and distinguishes setup, pending checks, stale and empty results', () => {
  const widget = syncWidgets.find(w => w.id === 'sync.youtube')!;
  expect(widget.persist).toBe(false);
  const now = new Date('2026-10-25T02:30:00+01:00');
  const data: Uploads = {
    connectionsStatus: { credentials: [] },
    syncSource: {
      id: 'source', enabled: false, status: { lastSuccessAt: null, failingSince: null },
      youtubeStatus: { identity: 'viewer', interval: 7200, incomplete: 0 },
    },
    syncYouTubeUploads: { nodes: [], pageInfo: { hasNextPage: false, endCursor: null } },
  };
  const draw = () => renderToStaticMarkup(<>{widget.draw(data, null, now)}</>);
  expect(draw()).toContain('/connections');
  data.connectionsStatus.credentials.push({ provider: 'youtube', status: 'CONNECTED', grants: [{ service: 'sync' }] });
  expect(draw()).toContain('YouTube is off');
  data.syncSource.enabled = true;
  expect(draw()).toContain('Waiting');
  data.syncSource.status.lastSuccessAt = '2026-10-25T02:30:00+02:00';
  expect(draw()).toContain('No uploads');
  data.syncSource.youtubeStatus.incomplete = 3;
  expect(draw()).toContain('3 channel checks pending');
  data.syncSource.status.failingSince = now.toISOString();
  expect(draw()).toContain('stale');
  data.syncSource.status.failingSince = null;
  data.syncSource.status.lastSuccessAt = '2026-10-24T20:00:00Z';
  expect(draw()).toContain('stale');
});
