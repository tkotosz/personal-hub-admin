import { Component, useEffect, useState, type MouseEvent, type ReactNode } from 'react';
import { graphql, SessionExpired } from '../api.ts';
import { useAvailable, type Available } from '../available.ts';
import { service } from '../services.ts';
import { ServiceIcon } from '../ui/parts.tsx';
import { optionLabel, rootFields, type Widget } from './widget.ts';

type Props = {
  widget: Widget;
  option: string | null;
  token: string;
  /** Raised by Home to load every widget again (pull to refresh). */
  refresh: number;
  now: Date;
  navigate: (to: string) => void;
  onSessionExpired: () => void;
};

/** Whether the composed API answers every root field the widget asks for. */
export function isAvailable(widget: Widget, available: Available): boolean {
  const fields = widget.query === undefined ? [service(widget.service).field] : rootFields(widget.query);
  return fields.every((f) => available.queries.has(f));
}

type Kept = { data: unknown; at: number };
const cacheKey = (widget: Widget, option: string | null) => `widget:${widget.id}:${option ?? ''}`;

function kept(widget: Widget, option: string | null): Kept | null {
  if (widget.persist === false) return null;
  try {
    return JSON.parse(localStorage.getItem(cacheKey(widget, option)) ?? 'null') as Kept | null;
  } catch {
    return null;
  }
}

/**
 * One widget on Home. It loads its own query, so a slow or failing service holds up only this
 * card, which then says "could not load" with Retry. Its last answer is kept on the device and
 * drawn at once on the next open, then refreshed.
 */
export function WidgetCard({ widget, option, token, refresh, now, navigate, onSessionExpired }: Props) {
  const { queries, mutations } = useAvailable();
  const available = isAvailable(widget, { queries, mutations });
  const [answer, setAnswer] = useState<Kept | null>(() => (widget.query === undefined ? { data: null, at: 0 } : kept(widget, option)));
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    if (!available || widget.query === undefined) {
      setState('ready');
      return;
    }
    let current = true;
    setState('loading');
    const ask = (query: string, variables: Record<string, unknown>) => graphql(token, query, variables);
    ask(widget.query, widget.variables?.(option, new Date()) ?? {})
      .then((data) => (widget.more === undefined ? data : widget.more(data, ask, option, queries)))
      .then((data) => {
        if (!current) return;
        const fresh = { data, at: Date.now() };
        setAnswer(fresh);
        setState('ready');
        if (widget.persist === false) return;
        try {
          localStorage.setItem(cacheKey(widget, option), JSON.stringify(fresh));
        } catch {
          // a full storage only costs the instant draw next time
        }
      })
      .catch((error: unknown) => {
        if (!current) return;
        if (error instanceof SessionExpired) onSessionExpired();
        setState('failed');
      });
    return () => {
      current = false;
    };
  }, [widget, option, token, refresh, retry, available, queries, onSessionExpired]);

  const label = optionLabel(widget, option);
  const title = label === null ? widget.title : `${widget.title} · ${label}`;
  const href = widget.link(option, answer?.data ?? null);
  const tile = widget.shape === 'tile';

  /**
   * A tile is one link to the page. A list or visual card is a block: its header is the link to
   * the page, a row may link to its own item (Row.to), and a tap anywhere else goes to the page.
   * The app follows each of those links itself; with Ctrl, Cmd or Shift the browser opens it.
   */
  const follow = (e: MouseEvent<HTMLElement>) => {
    const link = (e.target as Element).closest('a');
    if (link !== null && (e.ctrlKey || e.metaKey || e.shiftKey)) return;
    e.preventDefault();
    if (available) navigate(link?.getAttribute('href') ?? href);
  };
  const head = (
    <>
      <ServiceIcon id={widget.service} />
      <span className="title">{title}</span>
      <span className="go">›</span>
    </>
  );
  const body = !available ? (
    <p className="muted empty">Not available: {service(widget.service).name} is not running.</p>
  ) : answer !== null ? (
    <>
      <Boundary>{widget.draw(answer.data, option, now)}</Boundary>
      {state === 'failed' && <Failed text="Could not refresh" onRetry={() => setRetry((n) => n + 1)} />}
    </>
  ) : state === 'failed' ? (
    <Failed text="Could not load" onRetry={() => setRetry((n) => n + 1)} />
  ) : (
    <div className="placeholder" aria-label="Loading" />
  );

  return tile ? (
    <a className="w tile" href={href} data-widget={widget.id} aria-busy={state === 'loading'} onClick={follow}>
      <div className="wh">{head}</div>
      {body}
    </a>
  ) : (
    <div className={`w ${widget.shape} full`} data-widget={widget.id} aria-busy={state === 'loading'} onClick={follow}>
      <a className="wh" href={href}>
        {head}
      </a>
      {body}
    </div>
  );
}

function Failed({ text, onRetry }: { text: string; onRetry: () => void }) {
  return (
    <div className="failed" role="alert">
      <span>{text}</span>
      <button
        className="btn small"
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          onRetry();
        }}
      >
        Retry
      </button>
    </div>
  );
}

/** A widget whose drawing fails (an answer it did not expect) breaks only itself. */
class Boundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? <p className="muted empty">Could not draw this answer.</p> : this.props.children;
  }
}
