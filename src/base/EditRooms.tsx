import { useRef, useState } from 'react';
import { useDragSort } from '../ui/dragSort.ts';
import { move, remove } from '../ui/list.ts';
import { floorsOf } from './layout.ts';
import type { RoomDefinition } from './room.ts';
import { ROOMS } from './rooms.ts';

type Props = {
  rooms: RoomDefinition[];
  /** Whether the hub has said what is saved. Until it has, saving could overwrite it. `off`: it cannot keep anything now. */
  state: 'waiting' | 'done' | 'failed' | 'off';
  onRetry: () => void;
  onCancel: () => void;
  /** Keeps the rooms; resolves to an error message, or null when they were kept. */
  onSave: (rooms: RoomDefinition[]) => Promise<string | null>;
};

/**
 * Edit rooms: the tower as plain tiles, floor by floor, between the parts that stay. It works as Edit Home does: ≡ drags a room
 * to a new place, − takes it out, the rooms not in the tower are below with +. ✕ drops the changes, Save keeps them.
 */
export function EditRooms({ rooms, state, onRetry, onCancel, onSave }: Props) {
  const [draft, setDraft] = useState(rooms);
  const [message, setMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const area = useRef<HTMLElement>(null);
  const { dragging, grab, grid } = useDragSort((from, to) => setDraft((d) => move(d, from, to)), area);
  const others = ROOMS.filter((room) => !draft.includes(room));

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
  const tile = (room: RoomDefinition, index: number) => (
    <div
      key={room.key}
      className={`tile${room.height === undefined ? '' : ' whole'}${dragging === index ? ' dragging' : ''}`}
      data-index={index}
      data-room={room.key}
    >
      <button type="button" className="sign out" onClick={() => setDraft((d) => remove(d, index))} aria-label={`Remove ${room.name}`}>
        −
      </button>
      <b>{room.name}</b>
      <span className="grip" onPointerDown={grab(index)} role="button" aria-label={`Drag ${room.name}`}>
        ≡
      </span>
    </div>
  );

  return (
    <div id="base" className="editing">
      <header>
        <button type="button" className="x" onClick={onCancel} aria-label="Cancel">
          ✕
        </button>
        <strong>Edit rooms</strong>
        <button type="button" className="save" onClick={() => void save()} disabled={state !== 'done' || saving}>
          Save
        </button>
      </header>
      <main ref={area}>
        <div className="edit">
          <p>Drag ≡ to move a room, − to take it out. The tower is the same on all your devices.</p>
          {state === 'off' && (
            <p className="problem" role="alert">
              The rooms cannot be saved: the preferences app is not running. Changes here are not kept.
            </p>
          )}
          {state === 'failed' && (
            <p className="problem" role="alert">
              Could not read which rooms you saved, so they cannot be changed now.{' '}
              <button type="button" className="again" onClick={onRetry}>
                Retry
              </button>
            </p>
          )}
          {message !== null && (
            <p className="problem" role="alert">
              {message}
            </p>
          )}

          <div className="fixed">Roof</div>
          <div className="fixed">Control room and automations</div>
          <div className="floors" {...grid}>
            {floorsOf(draft).flatMap((floor) => {
              const tiles = floor.map((room) => tile(room, draft.indexOf(room)));
              const alone = floor.length === 1 && floor[0].height === undefined;
              return alone
                ? [
                    ...tiles,
                    <div key={`${floor[0].key}-empty`} className="tile empty">
                      Empty
                    </div>,
                  ]
                : tiles;
            })}
          </div>
          <div className="fixed">Basement</div>

          <h2>Add rooms</h2>
          {others.length === 0 && <p>Every room is in the tower.</p>}
          <div className="floors">
            {others.map((room) => (
              <button
                key={room.key}
                type="button"
                className={`tile${room.height === undefined ? '' : ' whole'}`}
                onClick={() => setDraft((d) => [...d, room])}
                aria-label={`Add ${room.name}`}
              >
                <span className="sign in">+</span>
                <b>{room.name}</b>
              </button>
            ))}
          </div>
          <button type="button" className="reset" onClick={() => setDraft(ROOMS)}>
            Back to the default tower
          </button>
        </div>
      </main>
    </div>
  );
}
