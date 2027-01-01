import type { TripPlan } from '../../api.ts';

/** What is in the file: the plan, and the day it was saved on. */
export type TakenAlong = { plan: TripPlan; savedOn: string };
/** The element of the file the data is in. */
export const DATA = 'plan';

/** Nothing is loaded from anywhere, whatever is in the plan. */
const POLICY = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'";

/** The file: the data and the script in one page. Neither can end its element early, whatever is written in them. */
export function takeAlongFile(plan: TripPlan, script: string, savedOn: string): string {
  const data = JSON.stringify({ plan, savedOn } satisfies TakenAlong).replaceAll('<', '\\u003c');
  const code = script.replace(/<(?=\/script|script|!--)/gi, '\\x3c');
  return [
    '<!doctype html>',
    '<html lang="en">',
    '<head>',
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">',
    '<meta name="referrer" content="no-referrer">',
    '<meta name="robots" content="noindex">',
    '<meta name="theme-color" content="#ffffff">',
    `<meta http-equiv="Content-Security-Policy" content="${POLICY}">`,
    '<link rel="icon" href="data:,">',
    '<title>Trip</title>',
    '</head>',
    '<body>',
    '<div id="root"></div>',
    `<script type="application/json" id="${DATA}">${data}</script>`,
    `<script>${code}</script>`,
    '</body>',
    '</html>',
    '',
  ].join('\n');
}

/** `the-lantern-coast.html` */
export function fileName(name: string): string {
  const plain = name.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return `${plain || 'trip'}.html`;
}
