import { when } from '@tkotosz/adventure-kit/words';
import { useEffect, useState } from 'react';
import { graphql } from '../api.ts';
import type { PageProps } from '../shell/Shell.tsx';
import { Back, ErrorNote, PageHead } from '../ui/parts.tsx';
import { useApi } from '../useApi.ts';
import { field, type SyncItem, type SyncSource } from './api.ts';

type Upload = Pick<SyncItem, 'title' | 'fields'> & { sourceItemId: string; publishedAt: string };
export type Uploads = {
  connectionsStatus: { credentials: { provider: string; status: string; grants: { service: string }[] }[] };
  syncSource: {
    id: string; enabled: boolean; status: Pick<SyncSource['status'], 'lastSuccessAt' | 'failingSince'>;
    youtubeStatus: { identity: string | null; incomplete: number; interval: number; channels?: { id: string; name: string }[] };
  };
  syncYouTubeUploads: { nodes: Upload[]; pageInfo: { hasNextPage: boolean; endCursor: string | null } };
};

export const uploadsQuery = `query YouTubeUploads($first: Int = 5, $after: String, $channel: ID, $browse: Boolean! = false) {
  connectionsStatus { credentials { provider status grants { service } } }
  syncSource(id: "01a28000-0000-7000-8000-000000000008") {
    id enabled status { lastSuccessAt failingSince }
    youtubeStatus { identity incomplete interval channels @include(if: $browse) { id name } }
  }
  syncYouTubeUploads(first: $first, after: $after, channel: $channel) {
    nodes { sourceItemId title publishedAt fields { name values } }
    pageInfo { hasNextPage endCursor }
  }
}`;

function connected(data: Uploads) {
  return data.connectionsStatus.credentials.some(c => c.provider === 'youtube' && c.status === 'CONNECTED'
    && c.grants.some(g => g.service === 'sync'));
}

export function UploadRows({ data, now }: { data: Uploads; now: Date }) {
  const { syncSource: source, syncYouTubeUploads: { nodes } } = data;
  if (!connected(data)) return <p className="muted empty">Connect <a href="/connections">YouTube</a> and grant access to Sync.</p>;
  if (!source?.youtubeStatus) return <p className="muted empty">YouTube is unavailable.</p>;
  const settings = <a href={'/sources?source=' + source.id}>Sources</a>;
  if (!source.enabled) return <p className="muted empty">YouTube is off. Verify your channel in {settings}.</p>;
  const { lastSuccessAt, failingSince } = source.status;
  const { interval, incomplete } = source.youtubeStatus;
  const stale = failingSince || (lastSuccessAt && now.getTime() - Date.parse(lastSuccessAt) > (interval + 600) * 1000);
  return <>
    {stale && <p className="muted empty">Uploads may be stale. Retry in {settings}.</p>}
    {incomplete > 0 && <p className="muted empty">{incomplete} channel checks pending.</p>}
    {nodes.length === 0 && !stale && <p className="muted empty">{!lastSuccessAt || incomplete
      ? 'Waiting for uploads…' : 'No uploads in the last seven days.'}</p>}
    <div className="rows">{nodes.map(video =>
      <a key={video.sourceItemId} className="r" target="_blank" rel="noreferrer" onClick={e => e.stopPropagation()}
        href={'https://www.youtube.com/watch?v=' + encodeURIComponent(video.sourceItemId)}>
        <div className="t"><b>{video.title}</b><span>{field(video, 'channel')} · {when(video.publishedAt, now)}</span></div>
        <span className="end" aria-hidden="true">↗</span>
      </a>)}</div>
  </>;
}

export function UploadsPage({ token, navigate, onSessionExpired }: PageProps) {
  const { run, error, busy } = useApi(onSessionExpired);
  const [channel, setChannel] = useState('');
  const [after, setAfter] = useState<string | null>(null);
  const [data, setData] = useState<Uploads>();
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let current = true;
    void run(() => graphql<Uploads>(token, uploadsQuery, { first: 20, channel: channel || null, after, browse: true }))
      .then(result => {
        if (!current || !result) return;
        setData(old => {
          if (!after || !old || !connected(result) || !result.syncSource?.enabled ||
            result.syncSource.youtubeStatus.identity !== old.syncSource.youtubeStatus.identity) return result;
          const all = [...old.syncYouTubeUploads.nodes, ...result.syncYouTubeUploads.nodes];
          const nodes = [...new Map(all.map(v => [v.sourceItemId, v])).values()];
          return { ...result, syncYouTubeUploads: { ...result.syncYouTubeUploads, nodes } };
        });
      });
    return () => { current = false; };
  }, [run, token, channel, after, retry]);
  const page = data?.syncYouTubeUploads.pageInfo;
  return <>
    <Back to="/sources" label="Sources" navigate={navigate} />
    <PageHead title="YouTube" sub="Videos and Shorts · Last seven days" />
    {data && connected(data) && data.syncSource?.enabled && <div className="form">
      <select aria-label="Channel" value={channel} onChange={e => {
        setData(undefined);
        setAfter(null);
        setChannel(e.target.value);
      }}>
        <option value="">All channels</option>
        {data.syncSource.youtubeStatus.channels?.slice().sort((a, b) => a.name.localeCompare(b.name))
          .map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
      </select>
    </div>}
    <ErrorNote message={error} onRetry={() => setRetry(n => n + 1)} />
    {data && <div className="card list"><UploadRows data={data} now={new Date()} /></div>}
    {busy && <p className="muted">Loading…</p>}
    {data && connected(data) && data.syncSource?.enabled && page?.hasNextPage &&
      <button className="btn" disabled={busy} onClick={() => setAfter(page.endCursor)}>Load more</button>}
  </>;
}
