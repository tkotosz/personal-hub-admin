import { Marker, type Map as LiveMap } from 'maplibre-gl';
import type { PhotoOnMap } from './types.ts';

/** What lies over a map as elements of the page, so that it can be tapped and read out. */

/** Photos closer to each other than this many pixels are one, with their number. */
const GROUPED = 46;

export function element<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, children: (Node | string)[] = []): HTMLElementTagNameMap[K] {
  const made = document.createElement(tag);
  made.className = className;
  made.append(...children);
  return made;
}

export function button(className: string, label: string, children: (Node | string)[], onTap: () => void): HTMLButtonElement {
  const made = element('button', className, children);
  made.type = 'button';
  made.setAttribute('aria-label', label);
  made.addEventListener('click', (e) => {
    // not a tap on the route under it, too
    e.stopPropagation();
    onTap();
  });
  return made;
}

/** The photos where they were taken, those close together as one with their number; again after each change of the view. */
export function photoPins(map: LiveMap, photos: PhotoOnMap[], onPhotos: (ids: string[]) => void): Marker[] {
  const groups: { x: number; y: number; photos: PhotoOnMap[] }[] = [];
  for (const photo of photos) {
    const { x, y } = map.project(photo.at);
    const near = groups.find((g) => Math.hypot(g.x - x, g.y - y) < GROUPED);
    if (near === undefined) groups.push({ x, y, photos: [photo] });
    else near.photos.push(photo);
  }
  return groups.map((group) => {
    const picture = group.photos.find((p) => p.picture !== undefined)?.picture;
    const image = element('img', '');
    image.alt = '';
    if (picture !== undefined) image.src = picture;
    const { length } = group.photos;
    const pin = button('trip-pin', length === 1 ? 'Photo' : `${length} photos`, [...(picture === undefined ? [] : [image]), ...(length === 1 ? [] : [element('em', '', [String(length)])])], () => onPhotos(group.photos.map((p) => p.id)));
    return new Marker({ element: pin, anchor: 'bottom', offset: [0, -7] }).setLngLat(group.photos[0].at).addTo(map);
  });
}
