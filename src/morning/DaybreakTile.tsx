import { Tile } from '../ui/parts.tsx';
import { useLatest, type Morning } from './daily.ts';
import { progress } from './progress.ts';

/** The Home widget: how many stories of the latest edition are left. No count once a newer edition is due. */
export function DaybreakTile({ day, ids }: Morning) {
  const latest = useLatest();
  if (day !== latest || ids === null) return <Tile small big="Morning edition" sub="08:00" />;
  const seen = progress(day);
  const left = ids.filter((id) => !seen[id]).length;
  return <Tile small={!left} big={left ? `${left} to flip` : 'Caught up'} sub="Morning edition · 08:00" />;
}
