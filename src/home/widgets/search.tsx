import { defineWidget } from '../widget.ts';

export const searchWidgets = [
  defineWidget<null>({
    id: 'search.box',
    service: 'search',
    title: 'Search',
    description: 'One box that searches the whole hub',
    shape: 'visual',
    draw: () => <div className="searchbox">Search everything…</div>,
    link: () => '/search',
  }),
];
