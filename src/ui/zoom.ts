/** How a picture lies in its box: how many times larger than it fits, and how far its middle is from the middle of the box. */
export type Zoom = { scale: number; x: number; y: number };
export type Size = { width: number; height: number };
type Point = { x: number; y: number };

export const FITS: Zoom = { scale: 1, x: 0, y: 0 };
const MOST = 8;

/** The picture as large as the box lets it be. */
function fitted(picture: Size, box: Size): Size {
  const by = Math.min(box.width / picture.width, box.height / picture.height);
  return { width: picture.width * by, height: picture.height * by };
}

/** Not smaller than it fits, and never pulled past its edge: a side that is shorter than the box stays in the middle. */
function held({ scale, x, y }: Zoom, picture: Size, box: Size): Zoom {
  const { width, height } = fitted(picture, box);
  const within = (n: number, room: number) => Math.max(-room, Math.min(room, n)) + 0;
  return { scale, x: within(x, Math.max(0, (width * scale - box.width) / 2)), y: within(y, Math.max(0, (height * scale - box.height) / 2)) };
}

/** `by` times larger or smaller, and what is at `at` (from the middle of the box) stays there. */
export function zoomed(now: Zoom, by: number, at: Point, picture: Size, box: Size): Zoom {
  const scale = Math.max(1, Math.min(MOST, now.scale * by));
  const grown = scale / now.scale;
  return held({ scale, x: at.x - (at.x - now.x) * grown, y: at.y - (at.y - now.y) * grown }, picture, box);
}

export const moved = (now: Zoom, by: Point, picture: Size, box: Size): Zoom => held({ ...now, x: now.x + by.x, y: now.y + by.y }, picture, box);
