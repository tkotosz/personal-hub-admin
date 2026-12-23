import type { ReactNode } from 'react';
import { MindLabel } from './MindLabel.tsx';
import { kindName, memoryPath, relation, type Link } from './memories.ts';

type RowProps = { to: string; navigate: (to: string) => void; title: ReactNode; sub: ReactNode; end?: ReactNode };

export function LinkRow({ to, navigate, title, sub, end }: RowProps) {
  return (
    <a
      className="r link"
      href={to}
      onClick={(e) => {
        e.preventDefault();
        navigate(to);
      }}
    >
      <div className="t">
        <b>{title}</b>
        <span>{sub}</span>
      </div>
      {end !== undefined && <div className="end">{end}</div>}
    </a>
  );
}

/** What a memory is linked to, from either end: each says what the other is to this one, and whose it is. */
export function Linked({ links, navigate }: { links: Link[]; navigate: (to: string) => void }) {
  const shown = links.filter((l) => !l.other.deleted);
  return (
    <>
      <h2>Linked{shown.length > 0 && ` (${shown.length})`}</h2>
      <div className="card list" aria-label="Linked">
        {shown.length === 0 && <p className="muted empty">Not linked to anything.</p>}
        {shown.map((l) => (
          <LinkRow key={l.id} to={memoryPath(l.other.id)} navigate={navigate} title={l.other.title} sub={`${relation(l)} · ${kindName(l.other.kind)}`} end={<MindLabel id={l.other.id} />} />
        ))}
      </div>
    </>
  );
}
