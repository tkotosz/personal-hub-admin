import type { Entry } from './demo.ts';

const zone = 'Europe/Budapest';
/** The time of day in Budapest, "18:49": the tower's sky and clocks follow it wherever it is opened. */
export const clock = (at = new Date()) => at.toLocaleTimeString('en-GB', { timeZone: zone, hour: '2-digit', minute: '2-digit' });

/** One event in a room's details or the journal. */
export function entryHtml(entry: Entry): string {
  const to = entry.to.length ? ` → ${entry.to.join(', ')}` : '';
  return `<div class="entry"><time>${entry.time}</time>${entry.text}<br><code>${entry.type}</code> <small>${entry.from}${to}</small></div>`;
}
