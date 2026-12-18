import { useEffect, useState } from 'react';
import { Sunrise, ChevronRight } from 'lucide-react';
import { prepare, preparedIds, useLatest } from './daily.ts';
import { progress } from './progress.ts';
import './link.css';

// Prepare the edition on the first Home visit and when the clock rolls over.
// Keep only IDs for the Home counter. The reader always rechecks the sources after the handoff.
export function MorningLink({ token, navigate }: { token: string; navigate(to: string): void }) {
  const day = useLatest();
  const [known, setKnown] = useState(() => ({ day, ids: preparedIds(day) }));
  useEffect(() => {
    if (preparedIds(day)) return;
    let active = true;
    void prepare(token, day).then(
      ({ cards, warnings }) => {
        if (!active || warnings.length) return;
        setKnown({ day, ids: cards.map((c) => c.id) });
      },
      () => {
        /* The reader handles failures and retry when opened. */
      },
    );
    return () => {
      active = false;
    };
  }, [day, token]);
  const seen = progress(day);
  const remaining = known.day === day && known.ids ? known.ids.filter((id) => !seen[id]).length : null;
  return (
    <button className="db-home" onClick={() => navigate('/morning')}>
      <Sunrise />
      <b>Daybreak</b>
      <span>{remaining === null ? 'Morning edition' : remaining ? remaining + ' to flip' : 'Caught up'} · 08:00</span>
      <ChevronRight size={18} />
    </button>
  );
}
