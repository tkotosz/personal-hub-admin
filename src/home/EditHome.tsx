import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { SessionExpired } from '../api.ts';
import { useAvailable } from '../available.ts';
import { SERVICES } from '../services.ts';
import { ServiceIcon, Sheet } from '../ui/parts.tsx';
import { widgetById, widgetsOf } from './catalog.ts';
import { add, canAdd, defaultLayout, move, remove, setOption, type DeviceKind, type Layout } from './layout.ts';
import { isAvailable } from './WidgetCard.tsx';
import { optionLabel } from './widget.ts';

type Props = {
  token: string;
  onSessionExpired: () => void;
  layout: Layout;
  kind: DeviceKind;
  canSave: boolean;
  onCancel: () => void;
  /** Keeps the layout; resolves to an error message, or null when it was kept. */
  onSave: (layout: Layout) => Promise<string | null>;
};

/** How close to the window's top or bottom edge a drag scrolls the page. */
const EDGE_PX = 60;

/**
 * Edit Home, as Garmin Connect does it: every widget stripped to a plain tile (sign, name, its
 * option). ≡ drags it to a new place, − removes it, a tap on a widget with an option changes it.
 * Below, "Add more to Home": every widget not on Home, by service, with +. ✕ drops the changes,
 * Save keeps them.
 */
export function EditHome({ token, onSessionExpired, layout, kind, canSave, onCancel, onSave }: Props) {
  const available = useAvailable();
  const [draft, setDraft] = useState<Layout>(layout);
  const [adding, setAdding] = useState<string | null>(null);
  const [choosing, setChoosing] = useState<number | null>(null);
  const [dragging, setDragging] = useState<number | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const grid = useRef<HTMLDivElement>(null);
  const scroll = useRef<number | null>(null);

  useEffect(() => {
    scrollTo(0, 0);
  }, []);
  useEffect(() => () => stopScrolling(), []);

  function stopScrolling() {
    if (scroll.current !== null) cancelAnimationFrame(scroll.current);
    scroll.current = null;
  }

  // Dragging ≡: the grid keeps the pointer; the tile goes to the place of the tile whose middle is
  // nearest to the finger, and follows it there. Near the window's edges the page scrolls.
  const onPointerDown = (index: number) => (e: PointerEvent) => {
    e.preventDefault();
    grid.current?.setPointerCapture(e.pointerId);
    setDragging(index);
  };
  const onPointerMove = (e: PointerEvent) => {
    if (dragging === null || grid.current === null) return;
    let nearest = dragging;
    let best = Infinity;
    grid.current.querySelectorAll<HTMLElement>('[data-index]').forEach((el) => {
      const r = el.getBoundingClientRect();
      const distance = Math.hypot(r.left + r.width / 2 - e.clientX, r.top + r.height / 2 - e.clientY);
      if (distance < best) {
        best = distance;
        nearest = Number(el.dataset.index);
      }
    });
    if (nearest !== dragging) {
      setDraft((d) => move(d, dragging, nearest));
      setDragging(nearest);
    }
    stopScrolling();
    const step = e.clientY < EDGE_PX ? -8 : e.clientY > innerHeight - EDGE_PX ? 8 : 0;
    if (step !== 0) {
      const tick = () => {
        scrollBy(0, step);
        scroll.current = requestAnimationFrame(tick);
      };
      scroll.current = requestAnimationFrame(tick);
    }
  };
  const onPointerUp = () => {
    setDragging(null);
    stopScrolling();
  };

  const save = async () => {
    setSaving(true);
    setMessage(null);
    try {
      setMessage(await onSave(draft));
    } catch (error) {
      setMessage(error instanceof Error ? `Could not save: ${error.message}` : 'Could not save');
    } finally {
      setSaving(false);
    }
  };

  const chosen = choosing === null ? widgetById(adding ?? '') : widgetById(draft[choosing].widget);

  return (
    <div className="edit-home">
      <div className="ehead">
        <button className="x" onClick={onCancel} aria-label="Cancel">
          ✕
        </button>
        <b>Edit Home</b>
        <button className="save" onClick={() => void save()} disabled={!canSave || saving}>
          Save
        </button>
      </div>
      <p className="muted">
        Drag ≡ to move a widget, − to remove it. Tap a widget with an option to change it. This is the {kind === 'phone' ? 'phone' : 'wide screen'} layout.
      </p>
      {!canSave && (
        <p className="error" role="alert">
          Home cannot be saved: the preferences app is not running. Changes here are not kept.
        </p>
      )}
      {message !== null && (
        <p className="error" role="alert">
          {message}
        </p>
      )}

      <div className={`egrid ${kind}`} ref={grid} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}>
        {draft.map((placed, index) => {
          const widget = widgetById(placed.widget);
          if (widget === undefined) return null;
          const label = optionLabel(widget, placed.option);
          return (
            <div
              key={`${index}:${placed.widget}:${placed.option ?? ''}`}
              className={`et${widget.shape === 'tile' ? '' : ' full'}${dragging === index ? ' dragging' : ''}${!widget.options && !widget.loadOptions ? '' : ' has-option'}`}
              data-index={index}
              data-widget={widget.id}
              onClick={(e) => {
                if ((widget.options || widget.loadOptions) && !(e.target as HTMLElement).closest('button, .handle')) setChoosing(index);
              }}
            >
              <button className="minus" onClick={() => setDraft((d) => remove(d, index))} aria-label={`Remove ${widget.title}${label === null ? '' : ` (${label})`}`}>
                −
              </button>
              <span className="handle" onPointerDown={onPointerDown(index)} aria-label={`Drag ${widget.title}`} role="button">
                ≡
              </span>
              <div className="et-name">
                <ServiceIcon id={widget.service} />
                <span>
                  <b>{widget.title}</b>
                  {label !== null && <span className="muted">{label}</span>}
                  {!isAvailable(widget, available) && <span className="muted">not available</span>}
                </span>
              </div>
            </div>
          );
        })}
      </div>

      <h2 className="more-title">Add more to Home</h2>
      {SERVICES.map((s) => {
        const offered = widgetsOf(s.id).filter((w) => isAvailable(w, available) && canAdd(draft, w));
        if (offered.length === 0) return null;
        return (
          <section key={s.id}>
            <h3>{s.name}</h3>
            <div className={`egrid ${kind}`}>
              {offered.map((w) => (
                <button key={w.id} className={`et more${w.shape === 'tile' ? '' : ' full'}`} onClick={() => w.loadOptions ? setAdding(w.id) : setDraft((d) => add(d, w))} aria-label={`Add ${w.title}`}>
                  <span className="plus-ic">+</span>
                  <div className="et-name">
                    <ServiceIcon id={w.service} />
                    <span>
                      <b>{w.title}</b>
                      <span className="muted">{w.description}</span>
                    </span>
                  </div>
                </button>
              ))}
            </div>
          </section>
        );
      })}
      <button className="add" onClick={() => setDraft(defaultLayout(kind))}>
        Reset to the default layout
      </button>

      {chosen?.loadOptions && (
        <Sheet title={chosen.title} onClose={() => { setAdding(null); setChoosing(null); }}>
          <p className="muted">{chosen.description}</p>
          <LiveOptions token={token} load={chosen.loadOptions} onSessionExpired={onSessionExpired}
            used={draft.filter(p => p.widget === chosen.id).map(p => p.option)}
            current={choosing === null ? null : draft[choosing].option}
            select={option => {
              setDraft(d => choosing === null ? [...d, { widget: chosen.id, option }] : setOption(d, choosing, option));
              setChoosing(null);
              setAdding(null);
            }}
          />
        </Sheet>
      )}
      {choosing !== null && chosen?.options !== undefined && (
        <Sheet title={chosen.title} onClose={() => setChoosing(null)}>
          <p className="muted">{chosen.description}</p>
          <div className="opts">
            {chosen.options.map((o) => (
              <button
                key={o.key}
                className={`btn${(draft[choosing].option ?? chosen.options![0].key) === o.key ? ' primary' : ''}`}
                onClick={() => {
                  setDraft((d) => setOption(d, choosing, o.key));
                  setChoosing(null);
                }}
              >
                {o.label}
              </button>
            ))}
          </div>
        </Sheet>
      )}
    </div>
  );
}

function LiveOptions({ token, load, onSessionExpired, used, current, select }: {
  token: string;
  load: (token: string) => Promise<string[]>;
  onSessionExpired: () => void;
  used: (string | null)[];
  current: string | null;
  select: (option: string) => void;
}) {
  const [options, setOptions] = useState<string[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true;
    load(token).then(values => {
      if (active) setOptions(values);
    }).catch(error => {
      if (!active) return;
      if (error instanceof SessionExpired) onSessionExpired();
      setFailed(true);
    });
    return () => { active = false; };
  }, [load, token, retry, onSessionExpired]);

  if (failed) return <p role="alert">Could not load choices. <button className="btn" onClick={() => {
    setFailed(false);
    setRetry(n => n + 1);
  }}>Retry</button></p>;
  if (!options) return <p>Loading…</p>;
  if (!options.length) return <p>No tags yet. Add a tag to a matter first.</p>;
  const choices = options.filter(o => o === current || !used.includes(o));
  if (!choices.length) return <p>All tags are already on Home.</p>;
  return <div className="opts">{choices.map(o => (
    <button key={o} className={o === current ? 'btn primary' : 'btn'} onClick={() => select(o)}>{o}</button>
  ))}</div>;
}
