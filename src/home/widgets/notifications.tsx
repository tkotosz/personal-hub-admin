import { when } from '@tkotosz/adventure-kit/words';
import { Pill, Rows, Tile } from '../../ui/parts.tsx';
import { defineWidget } from '../widget.ts';

type Page = { totalCount: number; nodes: { requestedAt: string }[] };
const WEEK_MS = 7 * 86_400_000;

export const notificationsWidgets = [
  defineWidget<{ notifications: { nodes: { id: string; title: string; source: string; status: string; requestedAt: string }[] } }>({
    id: 'notifications.latest',
    service: 'notifications',
    title: 'Latest notifications',
    description: 'What services told you lately',
    shape: 'list',
    query: 'query LatestNotifications { notifications(first: 4) { nodes { id title source status requestedAt } } }',
    draw: ({ notifications }, _option, now) => (
      <Rows
        empty="No notifications yet"
        rows={notifications.nodes.map((n) => ({
          key: n.id,
          title: n.title,
          sub: n.source,
          end: n.status === 'FAILED' || n.status === 'NO_DEVICE' ? <Pill tone="bad">not delivered</Pill> : when(n.requestedAt, now),
        }))}
      />
    ),
    link: () => '/notifications',
  }),
  defineWidget<{ failed: Page; noDevice: Page }>({
    id: 'notifications.failed',
    service: 'notifications',
    title: 'Not delivered',
    description: 'Notifications that reached no device or address this week',
    shape: 'tile',
    query:
      'query UndeliveredNotifications { failed: notifications(status: FAILED, first: 50) { totalCount nodes { requestedAt } } noDevice: notifications(status: NO_DEVICE, first: 50) { totalCount nodes { requestedAt } } }',
    draw: ({ failed, noDevice }, _option, now) => {
      const recent = [...failed.nodes, ...noDevice.nodes].filter((n) => now.getTime() - new Date(n.requestedAt).getTime() < WEEK_MS).length;
      return <Tile big={recent} sub={recent === 0 ? 'all delivered this week' : 'this week'} />;
    },
    link: () => '/notifications',
  }),
];
