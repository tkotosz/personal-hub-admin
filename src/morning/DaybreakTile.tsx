import { Tile } from '../ui/parts.tsx';
import { useLatest } from './daily.ts';
import type { Choice } from './edition.ts';

/** What the Home widget asks of the edition due: nothing that is in it, only what is left. */
export type Left = { syncEdition: { day: string; stories: { id: string; choice: Choice | null }[] } | null };

/** The Home widget: how many stories of the latest edition are left. No count once a newer edition is due. */
export function DaybreakTile({ syncEdition }: Left) {
  const latest = useLatest();
  if (syncEdition?.day !== latest) return <Tile small big="Morning edition" sub="08:00" />;
  const left = syncEdition.stories.filter(({ choice }) => choice === null).length;
  return <Tile small={!left} big={left ? `${left} to flip` : 'Caught up'} sub="Morning edition · 08:00" />;
}
