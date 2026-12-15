import { Rows, Tile } from '../../ui/parts.tsx';
import { defineWidget } from '../widget.ts';

const WEEK_MS = 7 * 86_400_000;
const shortDate = (iso: string) => new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

export const sharesWidgets = [
  defineWidget<{ shares: { nodes: { id: string; fileName: string; views: number; expiresAt: string | null }[] } }>({
    id: 'shares.active',
    service: 'shares',
    title: 'Public links',
    description: 'Links that work now',
    shape: 'list',
    query: 'query PublicLinks { shares(first: 4, activeOnly: true) { nodes { id fileName views expiresAt } } }',
    draw: ({ shares }) => (
      <Rows
        empty="No public links"
        rows={shares.nodes.map((s) => ({
          key: s.id,
          title: s.fileName,
          sub: `${s.views} ${s.views === 1 ? 'view' : 'views'}`,
          end: s.expiresAt === null ? 'no end' : `until ${shortDate(s.expiresAt)}`,
        }))}
      />
    ),
    link: () => '/shares',
  }),
  defineWidget<{ shares: { nodes: { lastViewedAt: string | null }[] } }>({
    id: 'shares.views',
    service: 'shares',
    title: 'Recently viewed',
    description: 'Your links opened this week',
    shape: 'tile',
    query: 'query RecentlyViewedLinks { shares(first: 100) { nodes { lastViewedAt } } }',
    draw: ({ shares }, _option, now) => {
      const opened = shares.nodes.filter((s) => s.lastViewedAt !== null && now.getTime() - new Date(s.lastViewedAt).getTime() < WEEK_MS).length;
      return <Tile big={opened} sub={opened === 1 ? 'link opened this week' : 'links opened this week'} />;
    },
    link: () => '/shares',
  }),
];
