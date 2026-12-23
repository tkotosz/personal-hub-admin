import { useCallback, useEffect, useRef, useState } from 'react';
import { SessionExpired } from '../api.ts';
import { useAvailable } from '../available.ts';
import { canSave } from '../home/layoutStore.ts';
import type { PageProps } from '../shell/Shell.tsx';
import { usePageStyles } from '../ui/pageStyles.ts';
import { Header } from './components/Header.tsx';
import styles from './lunch.css?inline';
import { Planner, type AskHub } from './Planner.tsx';
import { loadStart, type Start } from './store.ts';

const theme = { light: '#f7f8f2', dark: '#f7f8f2' };

/** Tálválogató: the week's meals chosen by swiping, full screen, from Teletál's menus that sync keeps. In Hungarian, as they are. */
export default function LunchPage({ token: latestToken, navigate, onSessionExpired }: PageProps) {
  usePageStyles(styles, theme);
  const available = useAvailable();
  const running = available.queries.has('syncTeletalWeeks') && canSave(available);
  const [start, setStart] = useState<Start | 'failed' | null>(null);
  const [notice, setNotice] = useState('');

  const token = useRef(latestToken);
  token.current = latestToken;
  const askHub = useCallback<AskHub>(
    async ask => {
      try {
        return await ask(token.current);
      } catch (error) {
        if (error instanceof SessionExpired) onSessionExpired();
        throw error;
      }
    },
    [onSessionExpired],
  );
  const load = useCallback(() => {
    setStart(null);
    askHub(loadStart).then(setStart, () => setStart('failed'));
  }, [askHub]);
  useEffect(() => {
    if (running) load();
  }, [running, load]);

  useEffect(() => {
    const { lang } = document.documentElement;
    document.documentElement.lang = 'hu';
    return () => {
      document.documentElement.lang = lang;
    };
  }, []);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(''), 4000);
    return () => clearTimeout(timer);
  }, [notice]);

  const close = () => navigate('/');
  if (running && start !== null && start !== 'failed') {
    return (
      <>
        <Planner start={start} askHub={askHub} onClose={close} onNotice={setNotice} />
        {notice && (
          <div className="toast" role="status">
            {notice}
          </div>
        )}
      </>
    );
  }
  return (
    <>
      <Header onClose={close} />
      <main className="picker">
        <div className="placeholder-card" role="status">
          <h2>
            {!running
              ? 'Most nem érhető el: a hubban nem fut a Sync vagy a Preferences.'
              : start === null
                ? 'Betöltés…'
                : 'A mentett terveidet nem sikerült betölteni.'}
          </h2>
          {running && start === 'failed' && (
            <button type="button" className="button secondary" onClick={load}>
              Újra
            </button>
          )}
        </div>
      </main>
    </>
  );
}
