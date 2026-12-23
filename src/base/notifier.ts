import type { HubEvent, TowerData } from './demo.ts';
import { $, set } from './dom.ts';
import { entryHtml } from './journal.ts';
import { ROOF } from './layout.ts';
import { at, brassLight, dot, night, oval, path, rect, repeat, steel, steelLight, txt, W } from './svg.ts';
import type { Tower } from './tower.ts';

// A swinging bronze bell mounted on the right lift's machinery cabinet.
export function dispatchArt(data: TowerData) {
  const label = data.coreDown ? 'Paused' : data.rooms.notifier.sign;
  const bell =
    rect(-2, -1, 4, 8, night, 1) +
    path('M-12 23C-6 18 -12 6 0 4C12 6 6 18 12 23Z', 'url(#bell-bronze)', '#713a28', 0.8) +
    path('M-5 9Q-7 12 -7 18', 'none', '#fff3b7', 1.3) +
    path('M-9 20Q0 18 9 20M-6 8Q0 7 6 8', 'none', '#a36333', 0.8) +
    oval(0, 24, 13, 2.7, '#ffcf74') +
    oval(0, 24.5, 11.8, 1.9, '#653729') +
    at(0, 23, '<g id="dispatch-clapper">' + rect(-0.8, 0, 1.6, 4, night) + dot(0, 4, 2.3, 'url(#copper)') + '</g>');
  const frame =
    path('M-19 -12V-34A19 19 0 0 1 19 -34V-12', 'none', night, 5) +
    path('M-19 -12V-34A19 19 0 0 1 19 -34V-12', 'none', 'url(#socketSteel)', 3.5) +
    rect(-17, -45, 34, 3, steelLight, 1) +
    rect(-3, -51, 6, 9, steel, 1) +
    repeat(2, (i) => at(i ? 19 : -19, -16, rect(-3, -3, 6, 7, 'url(#socketSteel)', 1) + rect(-3, -3, 6, 1.6, 'url(#copper)') + dot(0, -18, 1.5, brassLight)));
  const plate =
    rect(-22, -13, 44, 14, 'url(#socketSteel)', 1.5, 'stroke="#161726"') +
    rect(-19, -11.5, 38, 10.5, night, 1) +
    rect(-18.5, -11, 37, 9.5, 'url(#copper)', 1) +
    repeat(2, (i) => dot(i ? 16 : -16, -6.5, 0.9, '#653729')) +
    txt(0, -3.6, label, '#ffe2a6', 6.4, 'middle', 800, 'id="dispatch-relief"') +
    txt(0, -4.2, label, '#482634', 6.4, 'middle', 800, 'id="dispatch-count"');
  return at(
    W + 2,
    ROOF - 54,
    '<defs><linearGradient id="bell-bronze"><stop stop-color="#b66c36"/><stop offset=".3" stop-color="#ffdf91"/><stop offset=".6" stop-color="#edaa46"/><stop offset="1" stop-color="#90502c"/></linearGradient></defs>' +
      oval(0, -30, 22, 25, 'url(#plasmaGlow)', 'id="dispatch-glow" opacity=".22"') +
      frame +
      at(0, -44, '<g id="dispatch-bell">' + bell + '</g>') +
      dot(0, -44, 2.3, night) +
      dot(0, -44, 1.4, brassLight) +
      plate +
      rect(-22, -55, 44, 56, 'transparent', 2, 'class="hit"'),
    `id="room-notifier" class="room" data-key="notifier" role="button" tabindex="0" aria-label="Notifier, ${label}"`,
  );
}

export function dispatchDrive(tower: Tower) {
  const room = $('#room-notifier'),
    bell = $('#dispatch-bell'),
    glow = $('#dispatch-glow');
  const count = $('#dispatch-count'),
    relief = $('#dispatch-relief'),
    clapper = $('#dispatch-clapper');
  let sent = parseInt(tower.data.rooms.notifier.sign),
    elapsed = 0;
  const waiting: HubEvent[] = [];
  function status() {
    if (tower.data.coreDown) return 'Broker offline. Delivery is paused.';
    const active = waiting[0];
    return active ? `Sending by ${active.channel === 'email' ? 'email' : 'push'} · ${waiting.length - 1} queued` : 'Ready';
  }
  function history() {
    const entries = tower.journal
      .filter((e) => e.from === 'notifier' || e.to.includes('notifier'))
      .slice(-6)
      .reverse();
    return `<p><b>${sent} today</b> · ${status()}</p><h4>Delivery history · simulated</h4>` + entries.map(entryHtml).join('');
  }
  function refresh() {
    const panel = document.querySelector('#dispatch-history');
    if (panel) panel.innerHTML = history();
  }
  function deliver(event: HubEvent) {
    sent++;
    const label = sent + ' today';
    tower.data.rooms.notifier.sign = count.textContent = relief.textContent = label;
    const size = sent < 10 ? 6.4 : sent < 100 ? 5.8 : 5.1;
    for (const text of [count, relief]) set(text, 'font-size', size);
    set(room, 'aria-label', 'Notifier, ' + label);
    const channel = event.channel === 'email' ? 'Email' : 'Push';
    tower.record({ from: 'notifier', to: [], type: 'notifier.notification.sent', local: true, text: `${channel} delivered · ${event.text} (simulated)` });
  }
  function enqueue(event: HubEvent) {
    if (tower.reduced) deliver(event);
    else waiting.push(event);
    refresh();
  }
  function tick(dt: number) {
    if (!waiting.length) return;
    elapsed += dt;
    const t = Math.min(1, elapsed / 2100);
    const angle = t * 5 * Math.PI;
    const swing = Math.sin(angle) * Math.sin(Math.PI * t);
    set(bell, 'transform', `rotate(${11 * swing})`);
    set(clapper, 'transform', `rotate(${-42 * Math.sin(angle - 0.7) * Math.sin(Math.PI * t)})`);
    set(glow, 'opacity', 0.22 + 0.78 * Math.sin(Math.PI * t));
    if (t === 1) {
      deliver(waiting.shift()!);
      elapsed = 0;
      refresh();
    }
  }
  function replay(channel: string) {
    tower.show(room);
    if (tower.data.coreDown) return;
    tower.hold(4000);
    tower.spawn({
      type: 'connections.notification.requested',
      from: 'connections',
      to: ['notifier'],
      text: 'Connection renewal reminder',
      previewSpeed: 2,
      channel,
    });
  }
  return { enqueue, tick, replay, history };
}
