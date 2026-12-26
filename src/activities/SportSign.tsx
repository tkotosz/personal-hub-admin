import type { ReactNode } from 'react';

/**
 * A small sign for a sport, drawn as an outline in the text color. The bicycle, mountain, footprints, dumbbell, waves,
 * monitor and pulse are Lucide's (https://lucide.dev, ISC license, © Lucide Icons and Contributors).
 */
const SIGNS: { of: RegExp; sign: ReactNode }[] = [
  { of: /^virtual_/, sign: <><rect x="2" y="3" width="20" height="14" rx="2" /><path d="M8 21h8M12 17v4" /></> },
  { of: /cycling|biking|ride/, sign: <><circle cx="18.5" cy="17.5" r="3.5" /><circle cx="5.5" cy="17.5" r="3.5" /><circle cx="15" cy="5" r="1" /><path d="M12 17.5V14l-3-3 4-3 2 3h2" /></> },
  { of: /hiking|mountaineering|climbing/, sign: <path d="m8 3 4 8 5-5 5 15H2L8 3z" /> },
  { of: /running/, sign: <><circle cx="15" cy="4" r="1.6" /><path d="M6 10.5 9.5 7.5 14 9l-3.5 5.5 3.5 2.5v5M9.5 15.5 7.5 19H4M14 9l2 3h4" /></> },
  { of: /walking/, sign: <path d="M4 16v-2.38C4 11.5 2.97 10.5 3 8c.03-2.72 1.49-6 4.5-6C9.37 2 10 3.8 10 5.5c0 3.11-2 5.66-2 8.68V16a2 2 0 1 1-4 0ZM20 20v-2.38c0-2.12 1.03-3.12 1-5.62-.03-2.72-1.49-6-4.5-6C14.63 6 14 7.8 14 9.5c0 3.11 2 5.66 2 8.68V20a2 2 0 1 0 4 0ZM16 17h4M4 13h4" /> },
  { of: /swimming|paddle|rowing|kayak|sail|surf/, sign: <path d="M2 6c.6.5 1.2 1 2.5 1C7 7 7 5 9.5 5c2.6 0 2.4 2 5 2 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1M2 12c.6.5 1.2 1 2.5 1 2.5 0 2.5-2 5-2 2.6 0 2.4 2 5 2 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1M2 18c.6.5 1.2 1 2.5 1 2.5 0 2.5-2 5-2 2.6 0 2.4 2 5 2 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1" /> },
  { of: /skiing|snowboarding|skating/, sign: <><circle cx="16" cy="4.5" r="1.6" /><path d="M7 7.5 12.5 9 9.5 13.5l5 2-1.5 3.5M12.5 9l3 3h3.5M3 15.5 18 21.5c1.5.6 2.5.3 3.5-.5" /></> },
  { of: /strength/, sign: <path d="M6.5 6v12M17.5 6v12M3 9v6M21 9v6M6.5 12h11" /> },
];
const PULSE = <path d="M22 12h-4l-3 9L9 3l-3 9H2" />;

export function SportSign({ sport }: { sport: string }) {
  return (
    <svg className="sport-sign" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {SIGNS.find((s) => s.of.test(sport))?.sign ?? PULSE}
    </svg>
  );
}
