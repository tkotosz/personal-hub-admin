// The service worker (public/sw.js, a plain file) run in a fake worker global: pushes, taps and
// dismissals of grouped, sticky notifications, as the contract's "The admin app's part" describes.
import { readFileSync } from 'node:fs';
import { createContext, runInContext } from 'node:vm';
import { beforeEach, describe, expect, it } from 'vitest';

type Options = { body: string; tag?: string; silent: boolean; actions: { action: string; title: string }[]; data: Record<string, unknown> };
type Shown = Options & { title: string; closed: boolean; close: () => void };
type Listener = (event: Record<string, unknown>) => void;

const GROUP = 'automations:reminder:r1';
const DONE = { title: 'Done', link: '/automations/reminders/r1/done?occurrence=2026-12-22%403' };
const SNOOZE = { title: 'Snooze 1h', link: '/automations/reminders/r1/snooze?occurrence=2026-12-22%403&for=1h' };

/** A fresh worker: its listeners, what is shown, the windows open, and what was navigated or opened. */
function worker() {
  const listeners = new Map<string, Listener>();
  const shown: Shown[] = [];
  const log = { navigated: [] as string[], opened: [] as string[], focused: 0 };
  let windows: { url: string; focus: () => Promise<void>; navigate: (link: string) => Promise<void> }[] = [];
  const self = {
    location: { origin: 'https://admin.example.test' },
    addEventListener: (type: string, listener: Listener) => listeners.set(type, listener),
    skipWaiting: () => undefined,
    registration: {
      getNotifications: async () => shown.filter((n) => !n.closed),
      showNotification: async (title: string, options: Options) => {
        // A notification under a tag replaces the one with that tag, as the browser does.
        for (const old of shown) if (!old.closed && options.tag !== undefined && old.tag === options.tag) old.closed = true;
        const notification: Shown = { ...options, title, closed: false, close: () => void (notification.closed = true) };
        shown.push(notification);
      },
    },
    clients: {
      claim: async () => undefined,
      matchAll: async () => windows,
      openWindow: async (link: string) => void log.opened.push(link),
    },
  };
  runInContext(readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8'), createContext({ self, URL, Response, caches: {}, crypto }));

  /** Dispatches an event and waits for what it asked to wait for. */
  async function dispatch(type: string, event: Record<string, unknown>) {
    const waiting: Promise<unknown>[] = [];
    listeners.get(type)?.({ ...event, waitUntil: (promise: Promise<unknown>) => waiting.push(promise) });
    await Promise.all(waiting);
  }
  return {
    log,
    shown: () => shown.filter((n) => !n.closed),
    everything: shown,
    openWindow: () => {
      windows = [
        { url: 'https://admin.example.test/', focus: async () => void log.focused++, navigate: async (link) => void log.navigated.push(link) },
      ];
    },
    push: (message: Record<string, unknown>) => dispatch('push', { data: { json: () => message } }),
    pushUnreadable: () => dispatch('push', { data: { json: () => { throw new Error('not JSON'); } } }),
    tap: (notification: Shown, action = '') => dispatch('notificationclick', { notification, action }),
    /** The owner swipes the notification away: it is gone, and the worker is told. */
    dismiss: async (notification: Shown) => {
      notification.closed = true;
      await dispatch('notificationclose', { notification });
    },
  };
}

const reminder = (id: string, extra: Record<string, unknown> = {}) => ({
  id, title: 'Lunch', text: 'Eat something', link: '/automations/reminders/r1', urgency: 'NORMAL', group: GROUP, sticky: true, actions: [DONE, SNOOZE], ...extra,
});

describe('a message with a group', () => {
  let w: ReturnType<typeof worker>;
  beforeEach(() => void (w = worker()));

  it('is shown under <group>#1 with its buttons', async () => {
    await w.push(reminder('n1'));
    const [only] = w.shown();
    expect(w.shown()).toHaveLength(1);
    expect(only!.title).toBe('Lunch');
    expect(only!.tag).toBe(`${GROUP}#1`);
    expect(only!.silent).toBe(false);
    expect(only!.actions).toEqual([{ action: 'a0', title: 'Done' }, { action: 'a1', title: 'Snooze 1h' }]);
    expect(only!.data).toMatchObject({ group: GROUP, sticky: true, link: '/automations/reminders/r1' });
  });

  it('replaces what is still shown of the group, under the next tag', async () => {
    await w.push(reminder('n1'));
    const first = w.shown()[0]!;
    await w.push(reminder('n2', { silent: true }));
    expect(first.closed).toBe(true);
    expect(w.shown().map((n) => n.tag)).toEqual([`${GROUP}#2`]);
    expect(w.shown()[0]!.silent).toBe(true);
  });

  it('works the count out from what is shown, not from memory', async () => {
    await w.push(reminder('n1'));
    await w.push(reminder('n2'));
    await w.push(reminder('n3'));
    // A restarted worker: a new instance over the same shown notifications.
    const restarted = worker();
    restarted.everything.push(...w.everything.filter((n) => !n.closed));
    await restarted.push(reminder('n4'));
    expect(restarted.shown().map((n) => n.tag)).toEqual([`${GROUP}#4`]);
  });

  it('leaves other groups and notifications without a group alone', async () => {
    await w.push(reminder('n1'));
    await w.push({ id: 'plain', title: 'Plain', link: '/videos' });
    await w.push(reminder('o1', { group: 'bills:statement:s1', sticky: false, actions: [] }));
    await w.push(reminder('n2'));
    expect(w.shown().map((n) => n.tag).sort()).toEqual([`${GROUP}#2`, 'bills:statement:s1#1', 'plain']);
  });

  it('closing the old one from code does not bring it back', async () => {
    await w.push(reminder('n1'));
    await w.push(reminder('n2'));
    expect(w.shown()).toHaveLength(1);
    expect(w.everything).toHaveLength(2);
  });

  it('keeps at most two actions, with valid links; a bad link falls back to the notifications screen', async () => {
    await w.push(reminder('n1', { actions: [{ title: 'A', link: 'https://evil.example/x' }, { title: 'B', link: '//evil.example' }, { title: 'C', link: '/c' }] }));
    const n = w.shown()[0]!;
    expect(n.actions.map((a) => a.title)).toEqual(['A', 'B']);
    expect((n.data.actions as { link: string }[]).map((a) => a.link)).toEqual(['/notifications', '/notifications']);
  });
});

describe('a sticky notification', () => {
  it('is shown again at once when dismissed: silent, under the next tag, same content', async () => {
    const w = worker();
    await w.push(reminder('n1'));
    await w.dismiss(w.everything[0]!);
    const [again] = w.shown();
    expect(w.shown()).toHaveLength(1);
    expect(again!.tag).toBe(`${GROUP}#2`);
    expect(again!.silent).toBe(true);
    expect(again!.title).toBe('Lunch');
    expect(again!.body).toBe('Eat something');
    expect(again!.actions).toEqual([{ action: 'a0', title: 'Done' }, { action: 'a1', title: 'Snooze 1h' }]);
    expect(again!.data).toMatchObject({ sticky: true, link: '/automations/reminders/r1' });
    // And again, on the next dismissal.
    await w.dismiss(again as Shown);
    expect(w.shown().map((n) => n.tag)).toEqual([`${GROUP}#3`]);
  });

  it('is not shown again after a tap (closed from code: no close event) or when it is not sticky', async () => {
    const w = worker();
    await w.push(reminder('n1', { sticky: false }));
    await w.dismiss(w.everything[0]!);
    expect(w.shown()).toHaveLength(0);
    await w.push({ id: 'plain', title: 'Plain', sticky: true });
    await w.dismiss(w.everything[1]!);
    expect(w.shown()).toHaveLength(0);
  });
});

describe('a tap', () => {
  it('on a button opens that button\'s link, on the body the notification\'s link', async () => {
    const w = worker();
    w.openWindow();
    await w.push(reminder('n1'));
    await w.tap(w.shown()[0]!, 'a1');
    await w.push(reminder('n2'));
    await w.tap(w.shown()[0]!, '');
    expect(w.log.navigated).toEqual([SNOOZE.link, '/automations/reminders/r1']);
    expect(w.log.focused).toBe(2);
    expect(w.shown()).toHaveLength(0);
  });

  it('opens a new window when none is open; an unknown button means the body', async () => {
    const w = worker();
    await w.push(reminder('n1'));
    await w.tap(w.shown()[0]!, 'a0');
    await w.push(reminder('n2'));
    await w.tap(w.shown()[0]!, 'a9');
    expect(w.log.opened).toEqual([DONE.link, '/automations/reminders/r1']);
  });

  it('with a bad link goes to the notifications screen', async () => {
    const w = worker();
    await w.push(reminder('n1', { link: 'https://evil.example', actions: [] }));
    await w.tap(w.shown()[0]!);
    expect(w.log.opened).toEqual(['/notifications']);
  });
});

describe('a message without a group', () => {
  it('is shown as before: tag = id, its link, no replacing, never shown again', async () => {
    const w = worker();
    await w.push({ id: 'a', title: 'One', text: 'First', link: '/videos?video=v1' });
    await w.push({ id: 'b', title: 'Two' });
    expect(w.shown().map((n) => [n.title, n.tag, n.body])).toEqual([['One', 'a', 'First'], ['Two', 'b', '']]);
    expect(w.shown()[0]!.data).toMatchObject({ link: '/videos?video=v1', group: null });
    await w.dismiss(w.everything[0]!);
    expect(w.shown().map((n) => n.tag)).toEqual(['b']);
    await w.tap(w.shown()[0]!);
    expect(w.log.opened).toEqual(['/notifications']);
  });

  it('with a bad link falls back to the notifications screen; unreadable still says something', async () => {
    const w = worker();
    await w.push({ id: 'a', title: 'One', link: 'javascript:alert(1)' });
    expect(w.shown()[0]!.data.link).toBe('/notifications');
    await w.pushUnreadable();
    expect(w.shown().map((n) => n.title)).toEqual(['One', 'personal-hub']);
  });
});

describe('a withdraw message', () => {
  const withdrawal = (extra: Record<string, unknown> = {}) => ({ kind: 'withdraw', id: 'w1', group: GROUP, title: 'Done: Lunch', text: 'Marked done', ...extra });
  let w: ReturnType<typeof worker>;
  beforeEach(() => void (w = worker()));

  it('closes the group\'s sticky notification and shows a calm one: silent, ordinary, leading to the notifications screen', async () => {
    await w.push(reminder('n1'));
    await w.push(withdrawal());
    const [calm] = w.shown();
    expect(w.shown()).toHaveLength(1);
    expect(calm).toMatchObject({ title: 'Done: Lunch', body: 'Marked done', tag: `withdrawn:${GROUP}`, silent: true, actions: [] });
    expect(calm!.data).toMatchObject({ group: null, sticky: false, link: '/notifications' });
    await w.tap(calm!);
    expect(w.log.opened).toEqual(['/notifications']);
  });

  it('does not bring the closed sticky notification back, nor the calm one when it is swiped away', async () => {
    await w.push(reminder('n1'));
    await w.push(withdrawal());
    expect(w.everything[0]!.closed).toBe(true);
    await w.dismiss(w.shown()[0]!);
    expect(w.shown()).toHaveLength(0);
  });

  it('shows nothing when another notification of the app stays shown', async () => {
    await w.push(reminder('n1'));
    await w.push({ id: 'plain', title: 'Plain' });
    await w.push(withdrawal());
    expect(w.shown().map((n) => n.tag)).toEqual(['plain']);
  });

  it('shows the calm one when nothing of the group is shown and nothing else is', async () => {
    await w.push(withdrawal());
    expect(w.shown().map((n) => n.title)).toEqual(['Done: Lunch']);
  });

  it('shows nothing when nothing of the group is shown but something else is', async () => {
    await w.push({ id: 'plain', title: 'Plain' });
    await w.push(withdrawal());
    expect(w.shown().map((n) => n.tag)).toEqual(['plain']);
  });

  it('leaves another group\'s notification untouched', async () => {
    await w.push(reminder('o1', { group: 'bills:statement:s1', sticky: true, actions: [] }));
    await w.push(reminder('n1'));
    await w.push(withdrawal());
    expect(w.shown().map((n) => n.tag)).toEqual(['bills:statement:s1#1']);
  });

  it('with a missing or invalid group still shows something when nothing else is shown', async () => {
    await w.push(withdrawal({ group: undefined, id: 'w2' }));
    expect(w.shown().map((n) => [n.title, n.tag])).toEqual([['Done: Lunch', 'withdrawn:w2']]);
    const other = worker();
    await other.push({ kind: 'withdraw', group: 7 });
    expect(other.shown().map((n) => n.title)).toEqual(['personal-hub']);
  });

  it('is told apart from a notification only by its kind: any other message is shown as before', async () => {
    await w.push({ kind: 'other', id: 'x', title: 'Plain', group: GROUP });
    expect(w.shown().map((n) => n.tag)).toEqual([`${GROUP}#1`]);
  });
});
