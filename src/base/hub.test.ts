import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { graphql, SessionExpired } from '../api.ts';
import { type Hub, type Listener, openHub } from './hub.ts';
import { keepAsking } from './poll.ts';
import { reading } from './reading.ts';

vi.mock('../api.ts', async (original) => ({ ...(await original<typeof import('../api.ts')>()), graphql: vi.fn() }));

const page = Object.assign(new EventTarget(), { hidden: false });
const kept = new Map<string, string>();
const show = (visible: boolean) => {
  page.hidden = !visible;
  page.dispatchEvent(new Event('visibilitychange'));
};
const pass = (ms: number) => vi.advanceTimersByTimeAsync(ms);

beforeEach(() => {
  vi.useFakeTimers({ now: new Date('2027-03-01T12:00:00Z') });
  vi.stubGlobal('document', page);
  vi.stubGlobal('localStorage', { getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => kept.set(key, value) });
  page.hidden = false;
  kept.clear();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('asking again and again', () => {
  it('waits for the answer, comes back sooner after a failure, and stops', async () => {
    let fails = false;
    const ask = vi.fn(async () => {
      if (fails) throw new Error('no');
    });
    const asking = keepAsking(ask, 60_000, 10_000);
    await pass(59_000);
    expect(ask).toHaveBeenCalledTimes(1);
    fails = true;
    await pass(1000);
    expect(ask).toHaveBeenCalledTimes(2);
    await pass(10_000);
    expect(ask).toHaveBeenCalledTimes(3);
    asking.stop();
    await pass(600_000);
    expect(ask).toHaveBeenCalledTimes(3);
  });

  it('asks nothing while nobody looks, and at once when somebody does', async () => {
    const ask = vi.fn(async () => {});
    const asking = keepAsking(ask, 5000);
    await pass(0);
    show(false);
    await pass(60_000);
    expect(ask).toHaveBeenCalledTimes(1);
    show(true);
    expect(ask).toHaveBeenCalledTimes(2);
    asking.stop();
  });

  it('asks once more when it was told to while it was asking', async () => {
    let answer = () => {};
    const ask = vi.fn(() => new Promise<void>((resolve) => (answer = resolve)));
    const asking = keepAsking(ask, 60_000);
    asking.now();
    asking.now();
    expect(ask).toHaveBeenCalledTimes(1);
    answer();
    await pass(1);
    expect(ask).toHaveBeenCalledTimes(2);
    asking.stop();
  });
});

describe('the hub', () => {
  type Told = { cursor: string; type: string; source: string };
  /** What the made-up hub answers, by the name of the question. A function that throws is a failure. */
  let answers: Record<string, (variables: Record<string, unknown>) => unknown>;
  const event = (n: number, type = 'inventory.item.created') => ({
    id: `e${n}`,
    cursor: `c${n}`,
    type,
    source: type.split('.')[0],
    subject: null,
    time: new Date(Date.now()).toISOString(),
    outcome: 'OK',
    actor: null,
    receivedBy: [],
    traceId: null,
  });
  let story: Told[];
  const asked = (name: string) => vi.mocked(graphql).mock.calls.filter(([, query]) => query.startsWith(`query ${name}`)).length;

  const listener = () =>
    ({
      showOutside: vi.fn(),
      showServices: vi.fn(),
      showQueues: vi.fn(),
      showKnown: vi.fn(),
      take: vi.fn(),
      showAnswering: vi.fn(),
      deliver: vi.fn(),
    }) satisfies Listener;
  const calls = { onBroker: vi.fn(), onAutomations: vi.fn(), onSessionExpired: vi.fn() };
  let hub: Hub;
  const load = vi.fn(async () => 7);
  const open = (...queries: string[]) => {
    hub = openHub({
      token: 't',
      queries: new Set(queries),
      readings: { inventory: reading<number>({ needs: ['items'], load, sign: String, details: String }) },
      ...calls,
    });
    return hub;
  };

  beforeEach(() => {
    vi.clearAllMocks();
    story = [event(1)];
    answers = {
      BaseNewest: () => ({ journalEvents: { nodes: story.slice(-1) } }),
      BaseEntries: () => ({ journalEvents: { nodes: story.toReversed() } }),
      BaseEvents: ({ after }) => ({
        journalEvents: { nodes: story.slice(story.findIndex(({ cursor }) => cursor === after) + 1), pageInfo: { hasNextPage: false } },
      }),
    };
    vi.mocked(graphql).mockImplementation(async (_, query, variables = {}) => {
      const name = /^\s*query (\w+)/.exec(query)![1];
      return answers[name](variables) as never;
    });
  });
  afterEach(() => hub.close());

  it('tells each event once, and none of those from before the page was opened', async () => {
    const tower = listener();
    open('journalEvents').attach(tower, []);
    await pass(100);
    expect(hub.journal).toHaveLength(1);
    expect(tower.take).not.toHaveBeenCalled();
    story.push(event(2), event(3));
    await pass(5000);
    expect(tower.take.mock.calls.map(([events]) => events.length)).toEqual([2]);
    await pass(20_000);
    expect(tower.take).toHaveBeenCalledTimes(1);
  });

  it('treats too much at once as history', async () => {
    const tower = listener();
    open('journalEvents').attach(tower, []);
    await pass(100);
    story.push(event(2), event(3));
    answers.BaseEvents = () => ({ journalEvents: { nodes: story, pageInfo: { hasNextPage: true } } });
    await pass(5000);
    expect(tower.take).not.toHaveBeenCalled();
    expect(hub.journal).toHaveLength(3);
  });

  it('asks a room again soon after one of its events, and says when it gets no answer', async () => {
    const tower = listener();
    open('journalEvents', 'items').attach(tower, ['inventory']);
    await pass(100);
    expect(tower.showKnown).toHaveBeenLastCalledWith('inventory', 7);
    story.push(event(2));
    load.mockRejectedValueOnce(new Error('no'));
    await pass(7000);
    expect(load).toHaveBeenCalledTimes(2);
    expect(tower.showKnown).toHaveBeenLastCalledWith('inventory', null);
  });

  it('asks nothing of a service that does not run', async () => {
    const tower = listener();
    open().attach(tower, ['inventory']);
    await pass(120_000);
    expect(graphql).not.toHaveBeenCalled();
    expect(load).not.toHaveBeenCalled();
    expect(tower.showAnswering).toHaveBeenLastCalledWith(false);
  });

  it('brings what came to the sources since the last visit, once', async () => {
    kept.set('base.seen', '2027-03-01T08:00:00.000Z');
    const since = vi.fn(() => ({ syncItems: { nodes: [{ source: 'City Journal', title: 'A new bridge' }] } }));
    answers.BaseSince = since;
    const tower = listener();
    const detach = open('journalEvents', 'syncItems').attach(tower, []);
    await pass(100);
    expect(since).toHaveBeenCalledWith({ since: '2027-03-01T08:00:00.000Z' });
    expect(tower.deliver).toHaveBeenCalledTimes(1);
    expect(Date.parse(kept.get('base.seen')!)).toBeGreaterThanOrEqual(Date.parse('2027-03-01T12:00:00Z'));
    detach();
    const next = listener();
    hub.attach(next, []);
    expect(next.deliver).not.toHaveBeenCalled();
  });

  it('believes that the broker is down when it does not answer twice', async () => {
    const queues = { brokerQueues: { readAt: '2027-03-01T12:00:00Z', queues: [] } };
    let down = true;
    answers.BaseQueues = () => {
      if (down) throw new Error('The message broker does not answer.');
      return queues;
    };
    const tower = listener();
    open('brokerQueues').attach(tower, []);
    await pass(100);
    expect(calls.onBroker).not.toHaveBeenCalled();
    await pass(5000);
    expect(calls.onBroker).toHaveBeenLastCalledWith(true);
    expect(tower.showQueues).toHaveBeenLastCalledWith(null);
    down = false;
    await pass(5000);
    expect(calls.onBroker).toHaveBeenLastCalledWith(false);
    expect(tower.showQueues).toHaveBeenLastCalledWith([]);
  });

  it('ends with the session, and with the page', async () => {
    answers.BaseNewest = () => {
      throw new SessionExpired();
    };
    open('journalEvents').attach(listener(), []);
    await pass(100);
    expect(calls.onSessionExpired).toHaveBeenCalled();
    hub.close();
    const before = asked('BaseNewest');
    await pass(120_000);
    expect(asked('BaseNewest')).toBe(before);
  });
});
