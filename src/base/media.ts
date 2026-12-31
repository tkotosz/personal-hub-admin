import { count, when } from '@tkotosz/adventure-kit/words';
import type { HubEvent, RoomKey } from './data.ts';
import { counted, day, facts, type Reading, reading, row, rows } from './reading.ts';

/** A thing somebody watched, read or played. */
type Entry = {
  id: string;
  kind: string;
  title: string;
  progress: string | null;
  finishedOn: string | null;
  createdAt: string;
  rating: { outOfTen: number } | null;
};
export type Shelf = { total: number; now: Entry[]; finished: Entry[]; added: Entry[] };

/** What a room of Media shows: how many of its kinds there are, which are under way, and the latest. */
export function shelf(kinds: string[], one: string, many: string, underWay: string): Reading {
  const page = ({ id }: Entry) => `/media?entry=${id}`;
  return reading<Shelf>({
    needs: ['mediaEntries'],
    async load(ask) {
      const answer = await ask<Record<'now' | 'finished' | 'added', { totalCount: number; nodes: Entry[] }>>(
        `query BaseShelf($kinds: [MediaKind!]) {
          added: mediaEntries(first: 3, kinds: $kinds) { totalCount nodes { ...entry } }
          now: mediaEntries(first: 5, kinds: $kinds, statuses: [IN_PROGRESS]) { totalCount nodes { ...entry } }
          finished: mediaEntries(first: 4, kinds: $kinds, statuses: [FINISHED], order: FINISHED) { totalCount nodes { ...entry } }
        } fragment entry on MediaEntry { id kind title progress finishedOn createdAt rating { outOfTen } }`,
        { kinds },
      );
      return { total: answer.added.totalCount, now: answer.now.nodes, finished: answer.finished.nodes, added: answer.added.nodes };
    },
    sign: ({ total }) => counted(total, one, many),
    details: ({ total, now, finished, added }) =>
      facts([[total, 'In the collection']]) +
      rows(
        underWay,
        now.map((entry) => row(page(entry), entry.title, entry.progress ?? '')),
      ) +
      rows(
        'Finished last',
        finished.map((entry) =>
          row(
            page(entry),
            entry.title,
            [entry.finishedOn === null ? '' : day(entry.finishedOn), entry.rating === null ? '' : `${count(entry.rating.outOfTen)} of 10`]
              .filter(Boolean)
              .join(' · '),
          ),
        ),
      ) +
      rows(
        'Added last',
        added.map((entry) => row(page(entry), entry.title, when(entry.createdAt))),
      ),
  });
}
/** Something was put into one of its shelves, or changed there. */
export const isShelved = (key: RoomKey, { from, type }: HubEvent) => from === key && /^media\.entry\.(created|updated|restored)$/.test(type);
