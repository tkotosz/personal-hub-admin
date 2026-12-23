import { memo, useCallback, useEffect, useRef, useState } from 'react';
import { SessionExpired } from '../api.ts';
import { useAvailable } from '../available.ts';
import { canSave } from '../home/layoutStore.ts';
import type { PageProps } from '../shell/Shell.tsx';
import { usePageStyles } from '../ui/pageStyles.ts';
import { cachedRooms, loadRooms, sameRooms, saveRooms } from './arrangement.ts';
import styles from './base.css?inline';
import { demoData } from './demo.ts';
import { EditRooms } from './EditRooms.tsx';
import { notKnown, type Outside, watchConnections } from './outside.ts';
import type { RoomDefinition } from './room.ts';
import { ROOMS } from './rooms.ts';
import { type RunningTower, startTower } from './tower.ts';

const theme = { light: '#141728', dark: '#141728' };

/** Base: the hub as a tower of rooms, full screen. What is on its roof is real (outside.ts), the rest is made up so far (demo.ts); which rooms it has is the owner's. */
export default function BasePage({ token, search, navigate, onSessionExpired }: PageProps) {
  usePageStyles(styles, theme);
  const available = useAvailable();
  const saving = canSave(available);
  const connecting = available.queries.has('connectionsStatus');
  // The arrangement this device knows is drawn at once. Without one the tower waits for the hub's answer.
  const [rooms, setRooms] = useState<RoomDefinition[] | null>(() => cachedRooms() ?? (saving ? null : ROOMS));
  const [read, setRead] = useState<'waiting' | 'done' | 'failed'>('waiting');
  const [editing, setEditing] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [outside, setOutside] = useState<Outside[]>(() => notKnown());

  const load = useCallback(() => {
    if (!saving) return;
    setRead('waiting');
    loadRooms(token)
      .then((saved) => {
        setRooms((shown) => (shown !== null && sameRooms(shown, saved ?? ROOMS) ? shown : (saved ?? ROOMS)));
        setRead('done');
      })
      .catch((error: unknown) => {
        if (error instanceof SessionExpired) return onSessionExpired();
        setRooms((shown) => shown ?? ROOMS);
        setRead('failed');
      });
  }, [token, saving, onSessionExpired]);
  useEffect(load, [load]);

  useEffect(() => {
    if (!connecting) return;
    return watchConnections(token, setOutside, (error) => {
      if (error instanceof SessionExpired) onSessionExpired();
    });
  }, [token, connecting, onSessionExpired]);

  useEffect(() => {
    if (note === null) return;
    const timer = setTimeout(() => setNote(null), 2000);
    return () => clearTimeout(timer);
  }, [note]);

  const startEditing = useCallback(() => setEditing(true), []);

  if (rooms === null) {
    return (
      <div id="base">
        <main className="waiting">Loading…</main>
      </div>
    );
  }
  if (editing) {
    return (
      <EditRooms
        key={rooms.map((room) => room.key).join()}
        rooms={rooms}
        state={saving ? read : 'off'}
        onRetry={load}
        onCancel={() => setEditing(false)}
        onSave={async (next) => {
          const errors = await saveRooms(token, next);
          if (errors.length > 0) return errors.map((e) => e.message).join(' ');
          setRooms(next);
          setEditing(false);
          setNote('Rooms saved');
          return null;
        }}
      />
    );
  }
  return (
    <>
      {/* ?core=down and ?automations=down show what no made-up event does */}
      <TowerView
        rooms={rooms}
        outside={outside}
        coreDown={search.get('core') === 'down'}
        automationsDown={search.get('automations') === 'down'}
        navigate={navigate}
        onEdit={startEditing}
      />
      {note !== null && (
        <div className="toast" role="status">
          {note}
        </div>
      )}
    </>
  );
}

type Props = { rooms: RoomDefinition[]; outside: Outside[]; coreDown: boolean; automationsDown: boolean; navigate: (to: string) => void; onEdit: () => void };

/** The empty elements the tower is drawn into. React leaves them alone afterwards: tower.ts fills and changes them. */
const TowerView = memo(function TowerView({ rooms, outside, coreDown, automationsDown, navigate, onEdit }: Props) {
  const go = useRef(navigate);
  go.current = navigate;
  const tower = useRef<RunningTower>(null);
  const known = useRef(outside);
  known.current = outside;
  useEffect(() => {
    const started = startTower(demoData({ coreDown, automationsDown }), rooms, (address) => go.current(address));
    started.showOutside(known.current);
    tower.current = started;
    return started.stop;
  }, [rooms, coreDown, automationsDown]);
  useEffect(() => tower.current?.showOutside(outside), [outside]);

  return (
    <div id="base">
      <header>
        <strong>
          <svg width="26" height="26" viewBox="0 0 26 26" fill="none" stroke="#ffb3b8" strokeWidth="2" aria-hidden="true">
            <circle cx="13" cy="13" r="4.5" fill="#ffb3b8" stroke="none" />
            <circle cx="13" cy="13" r="10.5" strokeDasharray="4 3" />
            <path d="M13 2.5V8.5M13 17.5V23.5M2.5 13H8.5M17.5 13H23.5" />
          </svg>
          Base
        </strong>
        <nav>
          <button type="button" id="issues" />
          <button type="button" id="skybtn" title="Sky: follows Budapest time" />
          <button type="button" id="live" className="active" title="Pause or play the simulation">
            Live
          </button>
          <button type="button" id="log">
            Log
          </button>
          <button type="button" id="edit" aria-label="Edit rooms" title="Edit rooms" onClick={onEdit}>
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" aria-hidden="true">
              <path d="M2 14L3 10.5L11.5 2L14 4.5L5.5 13ZM9.8 3.7L12.3 6.2" />
            </svg>
          </button>
          <button type="button" id="leave" aria-label="Close Base" onClick={() => navigate('/')}>
            ×
          </button>
        </nav>
      </header>
      <div id="view" aria-hidden="true" />
      <main id="main">
        <div id="tower" />
      </main>
      <footer>
        <span className="demo">Demo</span>
        <button type="button" id="map">
          Map
        </button>
        <div id="steps" hidden />
        <button type="button" id="event" className="ticker" />
      </footer>
      <dialog id="dialog" aria-labelledby="detail-title">
        <button type="button" id="close" aria-label="Close">
          ×
        </button>
        <div id="dialog-body" />
      </dialog>
    </div>
  );
});
