import { when } from '@tkotosz/adventure-kit/words';
import { actorName } from '../journal/events.ts';
import type { Entry } from './data.ts';
import { escaped } from './svg.ts';

const zone = 'Europe/Budapest';
/** The time of day in Budapest, "18:49": the tower's sky and clocks follow it wherever it is opened. */
export const clock = (at = new Date()) => at.toLocaleTimeString('en-GB', { timeZone: zone, hour: '2-digit', minute: '2-digit' });

/** One event in a room's details or the journal. */
export function entryHtml(entry: Entry): string {
  const to = entry.to.length > 0 ? ` → ${entry.to.join(', ')}` : '';
  const by = entry.actor === undefined || entry.actor === 'system' ? '' : ` · ${actorName(entry.actor)}`;
  const time = entry.at === undefined ? entry.time : when(entry.at);
  return `<div class="entry${entry.failed ? ' failed' : ''}"><time>${time}</time>${escaped(entry.text)}<br><code>${escaped(entry.type)}</code> <small>${escaped(entry.from + to + by)}</small></div>`;
}

/** Writes a line into a sign. One with a `data-fit` gets smaller letters when it is longer than that. */
export function sayIn(el: SVGTextElement, text: string): void {
  el.textContent = text;
  const { fit, size } = el.dataset;
  if (fit === undefined) return;
  el.style.fontSize = '';
  const length = el.getComputedTextLength();
  if (length > Number(fit)) el.style.fontSize = `${Math.max(3, (Number(size) * Number(fit)) / length)}px`;
}
