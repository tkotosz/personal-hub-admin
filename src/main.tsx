import { setMapWorker } from '@tkotosz/adventure-kit/map';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App.tsx';
import './styles.css';
import '@tkotosz/adventure-kit/styles.css';

setMapWorker(workerUrl);

// The service worker (push notifications, the Android share target; /sw.js): registered once the page has loaded, so it
// never slows the start. The app works without it (a browser without service workers).
if ('serviceWorker' in navigator) {
  addEventListener('load', () => void navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => undefined));
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
