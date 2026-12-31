import { SportSign } from '../activities/SportSign.tsx';
import type { LeftOut } from '../trips/api.ts';
import { counted } from '../trips/words.ts';
import { shortDay } from '../ui/days.ts';
import { km } from '../ui/format.ts';
import type { Candidate } from './api.ts';
import { aboutCandidate } from './words.ts';

export type AskedTools = { busy: boolean; onAnswer: (activityId: string, isPart: boolean) => void };
type Props = { tools: AskedTools; shown: string | null; onShow: (id: string | null) => void };

/** What most likely was about the trail: only the owner knows. */
export function Asked({ asked, ...rest }: Props & { asked: Candidate[] }) {
  if (asked.length === 0) return null;
  return (
    <section className="trail-asked" aria-label="Is this part of it?">
      <h2>{asked.length === 1 ? 'Is this part of it?' : 'Are these part of it?'}</h2>
      <Candidates asked={asked} {...rest} />
    </section>
  );
}

/** The rest of what came by the trail, and what the owner said no to: folded, as it is seldom needed. */
export function Others({ asked, declined, tools, ...rest }: Props & { asked: Candidate[]; declined: LeftOut[] }) {
  if (asked.length + declined.length === 0) return null;
  return (
    <section className="trail-others" data-stage={-1} aria-label="What else came by the trail">
      {asked.length > 0 && (
        <details>
          <summary>{counted(asked.length, 'other activity', 'other activities')} came by the trail</summary>
          <Candidates asked={asked} tools={tools} {...rest} />
        </details>
      )}
      {declined.length > 0 && (
        <details>
          <summary>{counted(declined.length, 'activity is', 'activities are')} not part of it</summary>
          <ul className="trail-candidates">
            {declined.map((a) => (
              <li key={a.id}>
                <SportSign sport={a.sport} />
                <span>
                  <b>{a.name}</b>
                  <small>{km(a.distanceMeters)}</small>
                </span>
                <button type="button" className="btn small" disabled={tools.busy} onClick={() => tools.onAnswer(a.id, true)}>
                  It is
                </button>
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}

function Candidates({ asked, tools, shown, onShow }: Props & { asked: Candidate[] }) {
  return (
    <ul className="trail-candidates">
      {asked.map((a) => (
        <li key={a.id} className={a.id === shown ? 'on' : ''}>
          <SportSign sport={a.sport} />
          <button type="button" aria-pressed={a.id === shown} aria-label={`Show ${a.name} on the map`} onClick={() => onShow(a.id === shown ? null : a.id)}>
            <b>{a.name}</b>
            <small>
              {shortDay(a.day)} {a.day.slice(0, 4)}, {km(a.distanceMeters)}
            </small>
            <small>{aboutCandidate(a)}</small>
          </button>
          <span className="trail-answers">
            <button type="button" className="btn small primary" disabled={tools.busy} aria-label={`Yes, ${a.name} is part of it`} onClick={() => tools.onAnswer(a.id, true)}>
              Yes
            </button>
            <button type="button" className="btn small" disabled={tools.busy} aria-label={`No, ${a.name} is not part of it`} onClick={() => tools.onAnswer(a.id, false)}>
              No
            </button>
          </span>
        </li>
      ))}
    </ul>
  );
}
