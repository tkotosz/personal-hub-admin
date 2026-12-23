import { brokerArt, signalDish } from './broker.ts';
import { STATES, type TowerData } from './demo.ts';
import { wire } from './figures.ts';
import { brokerLead, returnLead, sideMounts, WIRE_L, WIRE_R } from './layout.ts';
import { at, dot, gold, ivory, path, rect, repeat, steel, steelLight, txt } from './svg.ts';
import { workshopArt } from './workshop.ts';

export function controlRoom(data: TowerData, y: number, h: number) {
  function station(key: 'core' | 'automations', top: number, bottom: number, art: string) {
    const room = data.rooms[key];
    return `<g id="room-${key}" class="room" data-key="${key}" tabindex="0" role="button"
      aria-label="Control Room · ${room.name}, ${STATES[room.lamp]}">
      ${art}${rect(0, top, 320, bottom - top, 'transparent', 2, 'class="hit"')}</g>`;
  }
  let s =
    rect(-1, -1, 322, h + 2, '#0b0e1d', 3) +
    rect(0, 0, 320, h, 'url(#frame)', 2) +
    rect(3, 3, 314, h - 6, '#1b1f31') +
    rect(3, 94, 314, h - 97, 'url(#workshop)') +
    repeat(17, (i) => rect(15 + i * 18, 15, 0.7, h - 18, '#ffffff0d')) +
    rect(1, 1, 318, 13, 'url(#shell)', 1) +
    rect(3, 14, 314, 3, '#262b40');
  const walkway = (x: number) => at(x, 90, rect(0, 0, 98, 5, steel, 1) + repeat(7, (i) => path(`M${i * 14} 5l7 5 7 -5`, 'none', steelLight, 1)));
  const broker = txt(7, 11, 'Control Room', ivory, 9.2, 'start', 700) + rect(6, 90, 308, 5, steel) + walkway(6) + walkway(216) + brokerArt(data);
  s += station('core', 0, 95, broker);

  s += station('automations', 95, h, workshopArt());
  // The last leg of each lead travels through air.
  s +=
    '<g pointer-events="none">' +
    wire(brokerLead.slice(0, -1)) +
    wire(returnLead.slice(0, -1)) +
    wire([[WIRE_L - 20, 48], sideMounts[0]]) +
    wire([[WIRE_R - 20, 48], sideMounts[1]]) +
    [...sideMounts, brokerLead.at(-2)!, returnLead.at(-2)!].map((point) => signalDish(data, point)).join('') +
    path('M271 116L274 112L277 116', 'none', gold, 1.8) +
    dot(274, 145, 2, gold) +
    '</g>';
  if (!data.coreDown && !data.automationsDown)
    s += '<g id="run-rule" role="button" aria-label="Run manual automation" tabindex="0">' + rect(12, 197, 47, 37, 'transparent', 3, 'class="hit"') + '</g>';
  if (data.automationsDown) s += rect(3, 96, 314, 137, '#070b1cac', 0, 'pointer-events="none"');
  return at(20, y, s, 'id="control-room"');
}
