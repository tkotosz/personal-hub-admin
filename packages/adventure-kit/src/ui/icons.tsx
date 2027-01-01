import type { ReactNode } from 'react';

const icon = (inner: ReactNode) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {inner}
  </svg>
);

/** The page's small signs, drawn as outlines (Lucide's, https://lucide.dev, ISC license). */
export const ICONS = {
  back: icon(<path d="m15 18-6-6 6-6" />),
  /** A cup: a day without an activity. */
  rest: icon(<path d="M17 8h1a4 4 0 0 1 0 8h-1M3 8h14v9a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4ZM7 2v2M11 2v2" />),
  photo: icon(<><rect x="3" y="3" width="18" height="18" rx="3" /><circle cx="9" cy="9" r="1.8" /><path d="m21 15-4.5-4.5L6 21" /></>),
  play: icon(<path d="M8 5v14l11-7Z" fill="currentColor" />),
  /** Corners that go outward: as large as the window; inward: back into the page. */
  full: icon(<path d="M8 3H3v5M16 3h5v5M8 21H3v-5M16 21h5v-5" />),
  inPage: icon(<path d="M8 3v5H3M16 3v5h5M8 21v-5H3M16 21v-5h5" />),
  /** A town on the map. */
  pin: icon(<><path d="M20 10c0 5-8 12-8 12s-8-7-8-12a8 8 0 0 1 16 0Z" /><circle cx="12" cy="10" r="3" /></>),
  /** As the map draws one. */
  summit: icon(<path d="M12 5 21 20H3Z" fill="currentColor" />),
  /** A box with an arrow out of it. */
  share: icon(<path d="M4 12v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7M16 6l-4-4-4 4M12 2v13" />),
  pen: icon(<path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />),
};
