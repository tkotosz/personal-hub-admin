import { when } from '@tkotosz/adventure-kit/words';
import { PRESETS, SIZES, videoLength } from '../../videos/api.ts';
import { Pill, Tile } from '../../ui/parts.tsx';
import { defineWidget } from '../widget.ts';

type LatestVideo = { id: string; title: string; preset: string | null; width: number; height: number; durationSeconds: number; createdAt: string };
type RenderState = 'QUEUED' | 'RUNNING' | 'DONE' | 'FAILED' | 'CANCELLED';

/** The video's size by its shape: the words the render form uses. */
function sizeName(width: number, height: number): string {
  const name = width > height ? 'landscape' : width < height ? 'story' : 'square';
  return SIZES.find((s) => s.name === name)?.label.split(' ')[0].toLowerCase() ?? `${width}×${height}`;
}

export const videosWidgets = [
  defineWidget<{ videos: { nodes: LatestVideo[] } }>({
    id: 'wornways.latest',
    service: 'wornways',
    title: 'Latest video',
    description: 'The last replay video, ready to share',
    shape: 'visual',
    query: 'query LatestVideo { videos(first: 1) { nodes { id title preset width height durationSeconds createdAt } } }',
    draw: ({ videos }, _option, now) => {
      const video = videos.nodes[0];
      if (video === undefined) return <p className="muted empty">No videos yet</p>;
      const preset = PRESETS.find((p) => p.name === video.preset)?.label.toLowerCase();
      return (
        <>
          <div className="video" aria-hidden="true">
            ▶
          </div>
          <div className="line">
            <b>{video.title}</b>{' '}
            <span className="muted">
              · {[preset, `${sizeName(video.width, video.height)} size`, videoLength(video.durationSeconds), when(video.createdAt, now)].filter(Boolean).join(' · ')}
            </span>
          </div>
        </>
      );
    },
    link: (_option, data) => {
      const video = data?.videos.nodes[0];
      return video === undefined ? '/videos' : `/videos?video=${encodeURIComponent(video.id)}`;
    },
  }),
  defineWidget<{ renders: { nodes: { state: RenderState; phase: string | null; progress: number }[] } }>({
    id: 'wornways.renders',
    service: 'wornways',
    title: 'Renders',
    description: 'Videos being rendered',
    shape: 'tile',
    query: 'query Renders { renders(first: 10) { nodes { state phase progress } } }',
    draw: ({ renders }) => {
      const running = renders.nodes.find((r) => r.state === 'RUNNING');
      const queued = renders.nodes.filter((r) => r.state === 'QUEUED').length;
      const active = queued + (running === undefined ? 0 : 1);
      const failed = renders.nodes[0]?.state === 'FAILED';
      const sub =
        running !== undefined
          ? `rendering · ${Math.round(running.progress * 100)}%${queued > 0 ? ` · ${queued} queued` : ''}`
          : queued > 0
            ? `${queued} queued`
            : 'nothing rendering';
      return <Tile big={active} sub={failed ? <Pill tone="bad">the last one failed</Pill> : sub} />;
    },
    link: () => '/videos',
  }),
];
