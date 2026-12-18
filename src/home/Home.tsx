import { MorningLink } from '../morning/MorningLink.tsx';
import { useEffect, useRef, useState, type TouchEvent } from 'react';
import { SessionExpired } from '../api.ts';
import { useAvailable } from '../available.ts';
import { longDate } from '../ui/format.ts';
import { widgetById } from './catalog.ts';
import { EditHome } from './EditHome.tsx';
import { defaultLayout, deviceKind, type Layout } from './layout.ts';
import { cachedLayout, canSave, loadLayout, saveLayout } from './layoutStore.ts';
import { WidgetCard } from './WidgetCard.tsx';

type Props = {
  token: string;
  name: string | null;
  navigate: (to: string) => void;
  onSessionExpired: () => void;
  /** Edit Home is a screen of its own: the shell hides its tabs meanwhile. */
  onEditing: (editing: boolean) => void;
};

/** How far a pull from the top must go to refresh. */
const PULL_PX = 70;

/**
 * Home: the widgets the owner chose, in the layout for this kind of screen (phone or wide, by the
 * width when Home opens). The layout comes from this device at once, then from the hub.
 */
export function Home({ token, name, navigate, onSessionExpired, onEditing }: Props) {
  const available = useAvailable();
  const [kind] = useState(() => deviceKind(innerWidth));
  const [layout, setLayout] = useState<Layout>(() => cachedLayout(kind, widgetById) ?? defaultLayout(kind));
  const [editing, setEditing] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const [pull, setPull] = useState(0);
  const [note, setNote] = useState<string | null>(null);
  const saving = canSave(available);

  useEffect(() => {
    if (!saving) return;
    loadLayout(token, kind, widgetById)
      .then((saved) => setLayout(saved ?? defaultLayout(kind)))
      .catch((error: unknown) => {
        if (error instanceof SessionExpired) onSessionExpired();
        // otherwise: the layout this device knows stays
      });
  }, [token, kind, saving, onSessionExpired]);

  useEffect(() => onEditing(editing), [editing, onEditing]);
  useEffect(() => () => onEditing(false), [onEditing]);

  useEffect(() => {
    if (note === null) return;
    const timer = setTimeout(() => setNote(null), 2000);
    return () => clearTimeout(timer);
  }, [note]);

  // Pull to refresh: a pull down from the very top of the page reloads every widget.
  const start = useRef<number | null>(null);
  const onTouchStart = (e: TouchEvent) => {
    start.current = scrollY <= 0 ? e.touches[0].clientY : null;
  };
  const onTouchMove = (e: TouchEvent) => {
    if (start.current !== null) setPull(Math.max(0, Math.min(PULL_PX * 1.4, e.touches[0].clientY - start.current)));
  };
  const onTouchEnd = () => {
    if (pull >= PULL_PX) setRefresh((n) => n + 1);
    start.current = null;
    setPull(0);
  };

  if (editing) {
    return (
      <EditHome
        token={token}
        onSessionExpired={onSessionExpired}
        layout={layout}
        kind={kind}
        canSave={saving}
        onCancel={() => setEditing(false)}
        onSave={async (next) => {
          const errors = await saveLayout(token, kind, next);
          if (errors.length > 0) return errors.map((e) => e.message).join(' ');
          setLayout(next);
          setEditing(false);
          setNote('Home saved');
          return null;
        }}
      />
    );
  }

  const now = new Date();
  return (
    <div className="home" onTouchStart={onTouchStart} onTouchMove={onTouchMove} onTouchEnd={onTouchEnd}>
      <div className="pull" style={{ height: pull / 2 }} aria-hidden="true">
        {pull >= PULL_PX ? 'Release to refresh' : pull > 0 ? 'Pull to refresh' : ''}
      </div>
      <div className="page-head">
        <div>
          <div className="date">{longDate(now)}</div>
          <h1>{name === null ? 'Hello' : `Hello, ${name}`}</h1>
        </div>
        <div className="actions">
          <button className="btn" onClick={() => setRefresh((n) => n + 1)} aria-label="Refresh">
            ↻
          </button>
          <button className="btn" onClick={() => setEditing(true)}>
            Edit
          </button>
        </div>
      </div>
      {available.queries.has('syncSources') && available.queries.has('syncItems') && (
        <MorningLink token={token} navigate={navigate} />
      )}
      {layout.length === 0 && <p className="muted">Nothing on Home: Edit adds widgets.</p>}
      <div className={`grid ${kind}`}>
        {layout.map((placed, index) => {
          const widget = widgetById(placed.widget);
          return widget === undefined ? null : (
            <WidgetCard
              key={`${index}:${placed.widget}:${placed.option ?? ''}`}
              widget={widget}
              option={placed.option}
              token={token}
              refresh={refresh}
              now={now}
              navigate={navigate}
              onSessionExpired={onSessionExpired}
            />
          );
        })}
      </div>
      {note !== null && (
        <div className="toast" role="status">
          {note}
        </div>
      )}
    </div>
  );
}
