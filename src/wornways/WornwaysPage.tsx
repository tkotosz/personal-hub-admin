import { useEffect, useRef } from 'react';
import { serveWornways } from '@tkotosz/wornways-embed';
import { SessionExpired } from '../api.ts';
import { useAvailable } from '../available.ts';
import type { PageProps } from '../shell/Shell.tsx';
import { usePageStyles } from '../ui/pageStyles.ts';
import { hubRendering, listRoutes, originalFile, renderInHub, renderRequest, type EditorActivity } from './api.ts';
import styles from './wornways.css?inline';

const theme = { light: '#090b10', dark: '#090b10' };

/**
 * Wornways, full screen: its own web app in a frame (`/wornways-app/`, from the package
 * @tkotosz/wornways-embed), with the hub's activities as its only source. `?activity=<id>` opens it with
 * one. A video is made on the device, or by the hub in the background.
 */
export default function WornwaysPage({ token: latestToken, search, navigate, onSessionExpired }: PageProps) {
  usePageStyles(styles, theme);
  const available = useAvailable();
  const running = available.queries.has('activities');
  const renders = available.mutations.has('renderVideo');
  const activity = search.get('activity');

  // The frame stays as it is while the token is renewed.
  const page = useRef({ token: latestToken, navigate, onSessionExpired });
  page.current = { token: latestToken, navigate, onSessionExpired };

  // Back to the page it was opened from; Videos when it was opened by its address.
  const close = () => (history.state?.from !== undefined ? history.back() : page.current.navigate('/videos'));

  const frame = useRef<HTMLIFrameElement>(null);
  useEffect(() => {
    if (!running || frame.current === null) return;
    let listed: EditorActivity[] = [];
    const ask = async <T,>(question: (token: string) => Promise<T>): Promise<T> => {
      try {
        return await question(page.current.token);
      } catch (error) {
        if (error instanceof SessionExpired) {
          page.current.onSessionExpired();
          throw new Error('Your login ran out. Log in again.');
        }
        throw error;
      }
    };
    const stop = serveWornways(frame.current, {
      name: 'Personal Hub',
      activity,
      list: async () => (listed = await ask(listRoutes)),
      file: async (id) => {
        const found = listed.find((a) => a.id === id);
        if (found === undefined) throw new Error('The hub has no such activity.');
        return ask((token) => originalFile(token, found));
      },
      close,
      ...(renders
        ? { rendering: { about: () => ask(hubRendering), render: (render) => ask((token) => renderInHub(token, renderRequest(render, listed))) } }
        : {}),
    });
    frame.current.src = '/wornways-app/embedded.html';
    return stop;
  }, [running, renders, activity]);

  if (running) return <iframe ref={frame} title="Wornways" />;
  return (
    <main>
      <p>Not available: the hub's activities are not running.</p>
      <button type="button" onClick={close}>
        Close
      </button>
    </main>
  );
}
