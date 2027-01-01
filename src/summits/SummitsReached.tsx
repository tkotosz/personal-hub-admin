import { count } from '@tkotosz/adventure-kit/words';
import { Pill } from '../ui/parts.tsx';
import { summitPath, type ReachedSummit, type Summit } from './api.ts';

/** `437 m`, `437 m · pass`; nothing for a peak of unknown height. */
export function about(summit: Pick<Summit, 'elevationMeters'> & { kind?: Summit['kind'] }): string {
  return [summit.elevationMeters === null ? null : `${count(summit.elevationMeters)} m`, summit.kind === 'PASS' ? 'pass' : null].filter((part) => part !== null).join(' · ');
}

/** The summits an opened activity reached, in order; nothing when there are none. */
export function SummitsReached({ reached, navigate }: { reached: ReachedSummit[]; navigate: (to: string) => void }) {
  if (reached.length === 0) return null;
  return (
    <section className="card" aria-label="Summits">
      <h3 style={{ marginTop: 0 }}>{reached.length === 1 ? '1 summit' : `${reached.length} summits`}</h3>
      <div className="rows">
        {reached.map(({ summit, reachedAt, isFirst }) => (
          <a
            key={summit.id}
            className="r link"
            href={summitPath(summit.id)}
            onClick={(e) => {
              e.preventDefault();
              navigate(summitPath(summit.id));
            }}
          >
            <div className="t">
              <b>
                {summit.name} {isFirst && <Pill tone="ok">first time</Pill>}
              </b>
              {about(summit) !== '' && <span>{about(summit)}</span>}
            </div>
            <div className="end">{new Date(reachedAt).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}</div>
          </a>
        ))}
      </div>
    </section>
  );
}
