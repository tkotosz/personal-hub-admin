import { useEffect, type ReactNode } from 'react';
import { service, type ServiceId } from '../services.ts';

/** The service's sign (or the one given, a page's own) on its color: widgets, Apps, Quick add. */
export function ServiceIcon({ id, sign = service(id).sign }: { id: ServiceId; sign?: ReactNode }) {
  return (
    <span className={`ic svc-${id}`} aria-hidden="true">
      {sign}
    </span>
  );
}

/** `to`: the admin path of the row's own item; a widget card follows it (WidgetCard). `lead`: a small picture before the title. `wrap`: long texts take more lines. */
export type Row = { key: string; lead?: ReactNode; wrap?: boolean; title: ReactNode; sub?: ReactNode; end?: ReactNode; to?: string; onOpen?: () => void };

/** A list widget's rows (or a page's): a title, a line under it, something at the end. */
export function Rows({ rows, empty }: { rows: Row[]; empty: string }) {
  if (rows.length === 0) return <p className="muted empty">{empty}</p>;
  return (
    <div className="rows">
      {rows.map((r) => {
        const content = (
          <>
            {r.lead}
            <div className={r.wrap ? 't wrap' : 't'}>
              <b>{r.title}</b>
              {r.sub !== undefined && <span>{r.sub}</span>}
            </div>
            {r.end !== undefined && <div className="end">{r.end}</div>}
          </>
        );
        if (r.onOpen !== undefined) {
          return (
            <button className="r link" key={r.key} onClick={r.onOpen}>
              {content}
            </button>
          );
        }
        return r.to === undefined ? (
          <div className="r" key={r.key}>
            {content}
          </div>
        ) : (
          <a className="r link" key={r.key} href={r.to}>
            {content}
          </a>
        );
      })}
    </div>
  );
}

/** A tile's number or word, and the line under it. */
export function Tile({ big, sub, small = false }: { big: ReactNode; sub?: ReactNode; small?: boolean }) {
  return (
    <>
      <div className={small ? 'big word' : 'big'}>{big}</div>
      {sub !== undefined && <div className="sub">{sub}</div>}
    </>
  );
}

export function Pill({ tone, children }: { tone: 'ok' | 'warn' | 'bad' | 'plain'; children: ReactNode }) {
  return <span className={`pill ${tone}`}>{children}</span>;
}

/** Bars over time, the newest last; labels under them. */
export function Bars({ values, labels, service: id, unit }: { values: number[]; labels: string[]; service: ServiceId; unit: string }) {
  const max = Math.max(1, ...values);
  return (
    <>
      <div className="bars">
        {values.map((v, i) => (
          <div key={i} className={`bar svc-${id}`} style={{ height: `${Math.max(4, (v / max) * 100)}%` }} title={`${labels[i]}: ${Math.round(v)} ${unit}`} />
        ))}
      </div>
      <div className="bars-l">
        {labels.map((l, i) => (
          <span key={i}>{l}</span>
        ))}
      </div>
    </>
  );
}

type Point = { latitude: number | null; longitude: number | null };

/** A track as a line: longitude and latitude projected around the track's middle, fitted to the box. */
export function TrackLine({ points, height = 120 }: { points: Point[]; height?: number }) {
  const located = points.filter((p): p is { latitude: number; longitude: number } => p.latitude !== null && p.longitude !== null);
  if (located.length < 2) return <div className="map empty-map muted">No track</div>;
  const latitudes = located.map((p) => p.latitude);
  const middle = ((Math.min(...latitudes) + Math.max(...latitudes)) / 2) * (Math.PI / 180);
  const xy = located.map((p) => [p.longitude * Math.cos(middle), -p.latitude]);
  const xs = xy.map(([x]) => x);
  const ys = xy.map(([, y]) => y);
  const [minX, maxX, minY, maxY] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const width = 300;
  const scale = Math.min((width - 20) / Math.max(maxX - minX, 1e-9), (height - 20) / Math.max(maxY - minY, 1e-9));
  const offsetX = (width - (maxX - minX) * scale) / 2;
  const offsetY = (height - (maxY - minY) * scale) / 2;
  const drawn = xy.map(([x, y]) => [offsetX + (x - minX) * scale, offsetY + (y - minY) * scale]);
  const path = drawn.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)}`).join(' ');
  const [startX, startY] = drawn[0];
  return (
    <svg className="map" viewBox={`0 0 ${width} ${height}`} width="100%" height={height} role="img" aria-label="The track">
      <path d={path} fill="none" stroke="var(--activities)" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={startX} cy={startY} r="4.5" fill="#fff" stroke="var(--activities)" strokeWidth="2" />
    </svg>
  );
}

/** A page's heading, with what belongs beside it (buttons). */
export function PageHead({ title, sub, children }: { title: ReactNode; sub?: ReactNode; children?: ReactNode }) {
  return (
    <div className="page-head">
      <div>
        <h1>{title}</h1>
        {sub !== undefined && <div className="muted">{sub}</div>}
      </div>
      {children !== undefined && <div className="actions">{children}</div>}
    </div>
  );
}

/** A screen's error, with a way to try again. */
export function ErrorNote({ message, onRetry }: { message: string | null; onRetry?: () => void }) {
  if (message === null) return null;
  return (
    <p className="error" role="alert">
      {message}
      {onRetry !== undefined && (
        <button className="btn" onClick={onRetry}>
          Retry
        </button>
      )}
    </p>
  );
}

/** A panel from the bottom (phone) or in the middle (wide): forms, choices, details. */
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="sheet" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="panel" role="dialog" aria-label={title}>
        <h2>
          {title}
          <button className="btn quiet" onClick={onClose}>
            Close
          </button>
        </h2>
        {children}
      </div>
    </div>
  );
}

/** One of a few choices, as a row of chips (a filter by kind, a page's tabs). */
export function Chips<T extends string | number | null>({ label, value, choices, onChange }: { label: string; value: T; choices: { value: T; label: string }[]; onChange: (value: T) => void }) {
  return (
    <div className="chips" role="group" aria-label={label}>
      {choices.map((c) => (
        <button key={String(c.value)} type="button" className={c.value === value ? 'on' : ''} aria-pressed={c.value === value} onClick={() => onChange(c.value)}>
          {c.label}
        </button>
      ))}
    </div>
  );
}

/** A text with its web addresses as links. */
export function WithLinks({ text }: { text: string }) {
  // The ending of a sentence is not part of an address.
  return text.split(/(https?:\/\/[^\s<>"]*[^\s<>".,;:!?)\]])/i).map((part, i) =>
    i % 2 === 0 ? (
      part
    ) : (
      <a key={i} href={part} target="_blank" rel="noreferrer">
        {part}
      </a>
    ),
  );
}

/** Label and value pairs: an opened item's details. Pairs without a value are left out. */
export function Facts({ facts }: { facts: [string, ReactNode][] }) {
  const shown = facts.filter(([, value]) => value !== null && value !== undefined && value !== '');
  if (shown.length === 0) return null;
  return (
    <dl className="facts">
      {shown.map(([label, value], i) => (
        // by place: a list of facts may name the same thing twice (two subtotals of one type)
        <div key={`${i}:${label}`} style={{ display: 'contents' }}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** The way back from an opened item: the previous page, or the list when opened by a link. */
export function Back({ to, label, navigate }: { to: string; label: string; navigate: (to: string) => void }) {
  return (
    <a
      className="back"
      href={to}
      onClick={(e) => {
        e.preventDefault();
        if (history.length > 1) history.back();
        else navigate(to);
      }}
    >
      ‹ {label}
    </a>
  );
}
