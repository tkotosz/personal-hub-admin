import type { ReactNode } from 'react';
import type { PlanBackup, PlanNight, PlanTime } from '../api.ts';
import { callable, Rich } from '../text.tsx';
import { Sign } from './signs.tsx';
import { clock, doubtText, isRoof, neededText, nightText } from './words.ts';

/** What the page of a plan and that of a day are both made of. */

/** A call to a number; one that can't be called is there to read. Of two each has its number. */
export function Call({ phone, label }: { phone: string | null; label?: string }) {
  if (phone === null) return null;
  const numbers = callable(phone);
  if (numbers.length === 0) return <span className="plan-call">{phone}</span>;
  const links = numbers.map((number) => (
    <a key={number.address} className="plan-call" href={number.address}>
      <Sign name="phone" />
      {(numbers.length === 1 ? label : undefined) ?? number.phone}
    </a>
  ));
  return links.length === 1 ? links[0] : <span className="plan-calls">{links}</span>;
}

export function Fold({ title, about, children }: { title: string; about?: string; children: ReactNode }) {
  return (
    <details>
      <summary>
        {title} {about !== undefined && <small>{about}</small>}
      </summary>
      <div>{children}</div>
    </details>
  );
}

/** A page of the web by its address; only the words when it is none. */
export const Outside = ({ url, children }: { url: string | null; children: ReactNode }) =>
  url !== null && /^https?:\/\//i.test(url) ? (
    <a href={url} target="_blank" rel="noopener noreferrer">
      {children}
    </a>
  ) : (
    <>{children}</>
  );

/** The times of a day; those that do not wait stand out. */
export function Times({ times, year }: { times: PlanTime[]; year: string }) {
  return (
    <ol className="plan-times" aria-label="Times">
      {times.map((time, i) => {
        const needed = neededText(time);
        const doubt = doubtText(time, year);
        const notes = [time.stay, time.note === null ? null : <Rich text={time.note} />, needed].filter((note) => note !== null);
        return (
          <li key={i} className={time.kind === 'MOVING' || time.kind === 'AIM' ? '' : 'fixed'}>
            <time>{clock(time.at)}</time>
            <i />
            <span>
              <b>{time.what}</b>
              {notes.length > 0 && (
                <small>
                  {notes.map((note, n) => (
                    <span key={n}>
                      {n > 0 && ' · '}
                      {note}
                    </span>
                  ))}
                </small>
              )}
              {doubt !== null && <small className="doubt">{doubt}</small>}
            </span>
            <span className="far">{time.alongMeters !== null && time.alongMeters > 0 && `km ${Math.round(time.alongMeters / 1000)}`}</span>
          </li>
        );
      })}
    </ol>
  );
}

export function Night({ night }: { night: PlanNight }) {
  const about = nightText(night);
  return (
    <div className="plan-night">
      <Sign name={isRoof(night) ? 'bed' : 'CAMP'} />
      <div>
        <h3>
          <Outside url={night.url}>{night.name}</Outside>
        </h3>
        {night.text !== null && (
          <p>
            <Rich text={night.text} />
          </p>
        )}
        {about !== '' && <small>{about}</small>}
      </div>
      <Call phone={night.phone} label="Call" />
    </div>
  );
}

/** What to do when the plan falls through. */
export function Backup({ backup: { title, text, steps, note, tooLate } }: { backup: PlanBackup }) {
  return (
    <Fold title={title}>
      {text !== null && (
        <p className="plan-hint">
          <Rich text={text} />
        </p>
      )}
      <ol className="plan-steps">
        {steps.map((step, i) => (
          <li key={i}>
            <span>
              {step.what}
              {step.note !== null && (
                <small>
                  <Rich text={step.note} />
                </small>
              )}
            </span>
            <span>{step.length}</span>
          </li>
        ))}
      </ol>
      {(note !== null || tooLate !== null) && (
        <p className="plan-hint">
          <Rich text={[note, tooLate].filter(Boolean).join(' ')} />
        </p>
      )}
    </Fold>
  );
}
