import { SportSign } from '../activities/SportSign.tsx';
import { counted } from '../trips/words.ts';
import { shortDay } from '../ui/days.ts';
import { km } from '../ui/format.ts';
import type { Candidate, Declined } from './api.ts';
import { aboutCandidate, dayIn } from './words.ts';

export type AskedTools = {
  busy: boolean;
  /** The activity whose answer is being worked on: measuring the trail again can take seconds. */
  answering: string | null;
  onAnswer: (activityId: string, isPart: boolean) => void;
};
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
export function Others({ asked, declined, timeZone, tools, ...rest }: Props & { asked: Candidate[]; declined: Declined[]; timeZone: string }) {
  if (asked.length + declined.length === 0) return null;
  return (
    <section className="trail-others" data-chapter={-1} aria-label="What else came by the trail">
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
                  <small>
                    {dayText(dayIn(timeZone, a.startedAt))}, {km(a.distanceMeters)}
                  </small>
                </span>
                <span className="trail-answers">
                  {tools.answering === a.id ? (
                    <Measuring />
                  ) : (
                    <button type="button" className="btn small" disabled={tools.busy} aria-label={`${a.name} is part of it`} onClick={() => tools.onAnswer(a.id, true)}>
                      It is
                    </button>
                  )}
                </span>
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
              {dayText(a.day)}, {km(a.distanceMeters)}
            </small>
            <small>{aboutCandidate(a)}</small>
          </button>
          <span className="trail-answers">
            {tools.answering === a.id ? (
              <Measuring />
            ) : (
              <>
                <button type="button" className="btn small primary" disabled={tools.busy} aria-label={`Yes, ${a.name} is part of it`} onClick={() => tools.onAnswer(a.id, true)}>
                  Yes
                </button>
                <button type="button" className="btn small" disabled={tools.busy} aria-label={`No, ${a.name} is not part of it`} onClick={() => tools.onAnswer(a.id, false)}>
                  No
                </button>
              </>
            )}
          </span>
        </li>
      ))}
    </ul>
  );
}

const dayText = (day: string) => `${shortDay(day)} ${day.slice(0, 4)}`;
const Measuring = () => <small role="status">Measuring…</small>;
