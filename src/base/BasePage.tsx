import { memo, useEffect, useRef } from 'react';
import type { PageProps } from '../shell/Shell.tsx';
import { usePageStyles } from '../ui/pageStyles.ts';
import styles from './base.css?inline';
import { demoData } from './demo.ts';
import { ROOMS } from './rooms.ts';
import { startTower } from './tower.ts';

const theme = { light: '#141728', dark: '#141728' };

/** Base: the hub as a tower of rooms, full screen. Everything in it is made up so far (demo.ts). */
export default function BasePage({ search, navigate }: PageProps) {
  usePageStyles(styles, theme);
  // Previews of what no made-up event shows: /base?core=down, /base?automations=down
  return <TowerView coreDown={search.get('core') === 'down'} automationsDown={search.get('automations') === 'down'} navigate={navigate} />;
}

type Props = { coreDown: boolean; automationsDown: boolean; navigate: (to: string) => void };

/** The empty elements the tower is drawn into. React leaves them alone afterwards: tower.ts fills and changes them. */
const TowerView = memo(function TowerView({ coreDown, automationsDown, navigate }: Props) {
  const go = useRef(navigate);
  go.current = navigate;
  useEffect(() => startTower(demoData({ coreDown, automationsDown }), ROOMS, (address) => go.current(address)), [coreDown, automationsDown]);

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
