import { count, size, when } from '@tkotosz/adventure-kit/words';
import { Rows, Tile } from '../../ui/parts.tsx';
import { defineWidget } from '../widget.ts';

/** Where uploads from an agent and Quick add land, waiting to be put where they belong. */
export const INBOX = 'inbox';

export const filesWidgets = [
  defineWidget<{ files: { nodes: { id: string; name: string; path: string; size: number; updatedAt: string }[] } }>({
    id: 'files.recent',
    service: 'files',
    title: 'Recent files',
    description: 'Files added lately',
    shape: 'list',
    query: 'query RecentFiles { files(first: 4) { nodes { id name path size updatedAt } } }',
    draw: ({ files }, _option, now) => (
      <Rows
        empty="No files yet"
        rows={files.nodes.map((f) => ({ key: f.id, to: `/browse?file=${f.id}`, title: f.name, sub: f.path.slice(0, Math.max(0, f.path.lastIndexOf('/'))), end: `${size(f.size)} · ${when(f.updatedAt, now)}` }))}
      />
    ),
    link: () => '/browse',
  }),
  defineWidget<{ files: { totalCount: number } }>({
    id: 'files.inbox',
    service: 'files',
    title: 'Inbox',
    description: 'Uploads waiting to be put where they belong',
    shape: 'tile',
    query: `query FilesInbox { files(folder: "${INBOX}", first: 1) { totalCount } }`,
    draw: ({ files }) => <Tile big={files.totalCount} sub={files.totalCount === 0 ? 'nothing to sort' : 'files to sort'} />,
    link: () => `/browse?path=${INBOX}`,
  }),
  defineWidget<{ folders: { name: string; fileCount: number; size: number }[] }>({
    id: 'files.storage',
    service: 'files',
    title: 'Storage',
    description: 'How much the hub keeps in Drive',
    shape: 'tile',
    query: 'query FilesStorage { folders { name fileCount size } }',
    draw: ({ folders }) => {
      const files = folders.reduce((sum, f) => sum + f.fileCount, 0);
      return <Tile big={size(folders.reduce((sum, f) => sum + f.size, 0))} sub={`${count(files)} files in ${folders.length} folders`} />;
    },
    link: () => '/browse',
  }),
];
