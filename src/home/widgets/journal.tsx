import { BaseTile } from '../../base/BaseTile.tsx';
import { defineWidget } from '../widget.ts';

export const journalWidgets = [
  defineWidget<null>({
    id: 'journal.base',
    service: 'journal',
    title: 'Base',
    description: 'The hub as a tower of rooms',
    shape: 'tile',
    draw: () => <BaseTile />,
    link: () => '/base',
  }),
];
