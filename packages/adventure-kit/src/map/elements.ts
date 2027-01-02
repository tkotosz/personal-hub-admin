import { Marker, type Map as LiveMap } from 'maplibre-gl';
import { whenNear } from '../ui/near.ts';
import type { Coordinate, PhotoOnMap } from './types.ts';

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

/** The place on the way that is under the mouse or the finger, elsewhere on the page; null: none is. */
export function movingDot(map: LiveMap): (at: Coordinate | null) => void {
  const dot = new Marker({ element: element('span', 'trail-dot') });
  return (at) => void (at === null ? dot.remove() : dot.setLngLat(at).addTo(map));
}

/** The addresses of the pictures that were loaded: a pin that is drawn again has its own at once. */
const loaded = new WeakMap<PhotoOnMap, string>();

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
    const { length } = group.photos;
    const pin = button('trip-pin', length === 1 ? 'Photo' : `${length} photos`, length === 1 ? [] : [element('em', '', [String(length)])], () => onPhotos(group.photos.map((p) => p.id)));
    const show = (address: string) => {
      const image = element('img', '');
      image.alt = '';
      image.src = address;
      pin.prepend(image);
    };
    const photo = group.photos.find((p) => p.picture !== undefined);
    const picture = photo && (loaded.get(photo) ?? photo.picture);
    if (typeof picture === 'string') show(picture);
    else if (picture !== undefined) {
      const load = async () => {
        const address = await picture();
        loaded.set(photo!, address);
        show(address);
      };
      // without its picture it is an empty pin
      whenNear(pin, () => void load().catch(() => undefined));
    }
    return new Marker({ element: pin, anchor: 'bottom', offset: [0, -7] }).setLngLat(group.photos[0].at).addTo(map);
  });
}
