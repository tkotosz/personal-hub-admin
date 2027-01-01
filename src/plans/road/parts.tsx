import { UpDown } from '@tkotosz/adventure-kit/ui';
import { count } from '@tkotosz/adventure-kit/words';
import type { ReactNode } from 'react';
import type { PlanNight, PlanNote, PlanTime } from '../api.ts';
import { callable, Rich } from '../text.tsx';
import { Sign } from './signs.tsx';
import { latestFor } from './times.ts';
import { clock, sourceText } from './words.ts';

/** What the page for the road and the pages of the file to take along both show. */

export const Section = ({ title, children }: { title: ReactNode; children: ReactNode }) => (
  <section>
    <h2>{title}</h2>
    {children}
  </section>
);

/** Meters up, and how far down where that is known. */
export function UpAndDown({ up, down }: { up: number; down: number | null }) {
  const climb = up > 0 ? `${count(up)} m` : null;
  return down ? <UpDown up={climb} down={`${count(down)} m`} /> : climb;
}

/** One that can't be called is there to read. Of two each has its number. */
export function Call({ phone, label, className = 'call' }: { phone: string | null; label?: string; className?: string }) {
  if (phone === null) return null;
  const numbers = callable(phone);
  if (numbers.length === 0) return <span className="num">{phone}</span>;
  const links = numbers.map((number) => (
    <a key={number.address} className={className} href={number.address}>
      <Sign of="phone" />
      {(numbers.length === 1 ? label : undefined) ?? <span className="num">{number.phone}</span>}
    </a>
  ));
  return links.length === 1 ? links[0] : <span className="calls">{links}</span>;
}

type Row = PlanTime & { isPast?: boolean; isLost?: boolean };

function whenToBe(time: PlanTime): string | null {
  if (time.beThereBy === null || (time.kind !== 'FIXED' && time.kind !== 'CLOSES')) return null;
  const latest = time.leaveFrom === null ? null : latestFor(time);
  if (latest !== null) return `be there by ${clock(time.beThereBy)}, leave at ${clock(latest)} at the latest`;
  return time.at - time.beThereBy > 10 ? `be there by ${clock(time.beThereBy)}` : null;
}

export const Times = ({ times, year }: { times: Row[]; year: string }) => (
  <ol className="times" aria-label="Times">
    {times.map((time, i) => {
      const words = [time.stay, time.note, whenToBe(time)].filter((part) => part !== null);
      const source = sourceText(time, year);
      const isFixed = time.kind === 'FIXED' || time.kind === 'CLOSES';
      return (
        <li key={i} className={[isFixed && 'fix', time.isPast && 'past', time.isLost && 'lost'].filter(Boolean).join(' ')}>
          <time>{clock(time.at)}</time>
          <i />
          <span>
            <b>{time.what}</b>
            {words.length > 0 && (
              <small>
                <Rich text={words.map((part, n) => (n < words.length - 1 ? part.replace(/\.$/, '') : part)).join(' · ')} />
              </small>
            )}
            {source !== null && <small className="source">{source}</small>}
          </span>
          <span className="km num">{time.alongMeters === null || time.alongMeters === 0 ? '' : `km ${Math.round(time.alongMeters / 1000)}`}</span>
        </li>
      );
    })}
  </ol>
);

export const Night = ({ night }: { night: PlanNight }) => (
  <div className="night">
    <Sign of={/room|hotel|hut|hostel/i.test(night.name) ? 'bed' : 'camp'} />
    <div>
      <h3>{night.name}</h3>
      {night.text !== null && (
        <p>
          <Rich text={night.text} />
        </p>
      )}
      {(night.isBooked || night.season !== null) && <small>{[night.isBooked && 'Booked', night.season !== null && `Open: ${night.season}`].filter(Boolean).join(' · ')}</small>}
    </div>
    <Call phone={night.phone} label="Call" />
  </div>
);

export const Notes = ({ notes }: { notes: PlanNote[] }) => (
  <div className="notes">
    {notes.map(({ what, note }, i) => (
      <div key={i}>
        <h3>
          <Rich text={what} />
        </h3>
        {note !== null && (
          <p>
            <Rich text={note} />
          </p>
        )}
      </div>
    ))}
  </div>
);

export const NotSettled = ({ open }: { open: string[] }) =>
  open.length === 0 ? null : (
    <div className="unset">
      <b>Not settled</b>
      {open.map((one, i) => (
        <p key={i}>{one}</p>
      ))}
    </div>
  );
