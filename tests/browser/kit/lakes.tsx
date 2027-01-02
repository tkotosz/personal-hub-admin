import { LakesView, LakeView } from '@tkotosz/adventure-kit/lakes';
import { setMapWorker } from '@tkotosz/adventure-kit/map';
import '@tkotosz/adventure-kit/tokens.css';
import '@tkotosz/adventure-kit/styles.css';
import type { Pictures, PhotoShown } from '@tkotosz/adventure-kit/ui';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import { createRoot } from 'react-dom/client';
import { lake, list } from './lakesShown.ts';

/** The pages of lakes as a visitor gets them, for kit-lakes.test.mjs: the list, and with `?lake` Mirror Lake. Where a link led is in `window.went`. */
setMapWorker(workerUrl);
const sky = ({ id, width, height }: PhotoShown) =>
  `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}"><rect width="100%" height="100%" fill="hsl(${200 + id.charCodeAt(1) * 7} 35% 45%)"/><rect y="60%" width="100%" height="40%" fill="hsl(${190 + id.charCodeAt(0) * 3} 45% 28%)"/></svg>`)}`;
const pictures: Pictures<PhotoShown> = { small: sky, large: sky };
const went: string[] = [];
Object.assign(window, { went });

const bar = <nav className="trip-bar"><a className="trip-back" href="/">‹ Home</a></nav>;
createRoot(document.querySelector('#page')!).render(
  location.search === '?lake' ? (
    <LakeView lake={lake} title="Around Mirror Lake" pictures={pictures} bar={bar} tools={null} />
  ) : (
    <LakesView list={list} bar={bar} tools={null} hrefOf={({ name }) => (name === 'Mirror Lake' ? '/adventures/around-mirror-lake' : null)} onGo={(href) => void went.push(href)} />
  ),
);
