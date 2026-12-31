import { describe as group, expect, it } from 'vitest';
import type { HubEvent } from './data.ts';
import { AT_ONCE, describe } from './describe.ts';
import { eventOf, isRoutine, mindOf, type Told } from './events.ts';
import type { Ask } from './reading.ts';
import { type RunAnswer, runOf } from './runs.ts';

const told = (type: string, more: Partial<Told> = {}): Told => ({
  type,
  source: type.split('.')[0],
  subject: null,
  time: '2027-03-01T12:00:00Z',
  outcome: 'OK',
  actor: null,
  receivedBy: [],
  traceId: null,
  ...more,
});
const answering =
  (things: Record<string, unknown>, asked: string[] = []): Ask =>
  async (query, variables) => {
    asked.push(query);
    const parts = [...query.matchAll(/(t\d+): (\w+)\(\w+: \$(s\d+)\)/g)];
    return Object.fromEntries(parts.map(([, alias, field, name]) => [alias, things[`${field} ${variables![name]}`] ?? null])) as never;
  };
const everything = () => true;

group('what the journal tells', () => {
  it('becomes an event of the rooms it is about', () => {
    expect(eventOf(told('mail.message.received', { receivedBy: ['automations', 'admin-mcp'], subject: 'm1' }))).toMatchObject({
      from: 'mail',
      to: ['automations', 'agents'],
      via: 'gmail',
      text: 'Message received',
      subject: 'm1',
    });
    expect(eventOf(told('backup.run.finished', { source: 'backup', outcome: 'FAILED' }))).toMatchObject({ from: 'backups', failed: true });
    expect(eventOf(told('brain.memory.created', { subject: 'claude/42' })).tank).toBe('claude');
    expect(eventOf(told('health.night.recorded')).via).toBe('garmin');
    expect(eventOf(told('food.menu.published')).source).toBe('Teletál');
    expect(eventOf(told('food.order.recorded')).source).toBeUndefined();
  });

  it('knows what services tell each other all day', () => {
    expect(isRoutine('bills.searchDocument.updated')).toBe(true);
    expect(isRoutine('automations.run.finished')).toBe(true);
    expect(isRoutine('mail.message.received')).toBe(false);
    // Nothing of that comes through an outside service.
    expect(eventOf(told('mail.searchDocument.updated')).via).toBeUndefined();
  });

  it('finds the mind in the id of a memory', () => {
    expect(mindOf('gemini/7')).toBe('gemini');
    expect(mindOf('muse/7')).toBe('muse');
    expect(mindOf('somebody/7')).toBeUndefined();
    expect(mindOf(null)).toBeUndefined();
  });
});

group('what an event was about', () => {
  const events = (...list: Told[]) => list.map(eventOf);

  it('is looked up in one question', async () => {
    const asked: string[] = [];
    const ask = answering(
      {
        'syncItem i1': { title: 'A new bridge', source: 'City Journal' },
        'mediaEntry e1': { kind: 'GAME', title: 'Paper Harbor' },
        'mailMessage m1': { subject: 'Your bill', labels: ['IMPORTANT'] },
        'bill b2': { label: 'Phone', provider: null, propertyId: null, propertyName: null },
        'bill b1': { label: null, provider: 'Example Gas', propertyId: 'p1', propertyName: 'Oak Street' },
      },
      asked,
    );
    const [item, game, mail, bill, recurring] = await describe(
      ask,
      everything,
      events(
        told('sync.item.received', { subject: 'i1' }),
        told('media.entry.created', { subject: 'e1' }),
        told('mail.message.received', { subject: 'm1' }),
        told('bills.bill.imported', { subject: 'b1' }),
        told('bills.bill.created', { subject: 'b2' }),
      ),
    );
    expect(asked).toHaveLength(1);
    expect(item).toMatchObject({ text: 'A new bridge', source: 'City Journal' });
    expect(game).toMatchObject({ from: 'gaming', text: 'Entry created: Paper Harbor' });
    expect(mail).toMatchObject({ text: 'Message received: Your bill', important: true });
    expect(bill).toMatchObject({ text: 'Bill imported: Example Gas, Oak Street', property: 'p1' });
    expect(recurring.text).toMatch(/: Phone$/);
  });

  it('keeps the name of its type when it is gone, its service does not run, or the hub does not answer', async () => {
    const list = events(told('files.file.created', { subject: 'f1' }));
    const texts = async (ask: Ask, has = everything as (query: string) => boolean) => (await describe(ask, has, list)).map(({ text }) => text);
    expect(await texts(answering({}))).toEqual(['File created']);
    expect(await texts(() => Promise.reject(new Error('no')))).toEqual(['File created']);
    const asked: string[] = [];
    expect(await texts(answering({}, asked), () => false)).toEqual(['File created']);
    expect(asked).toEqual([]);
  });

  it('asks for a few of many, the newest ones, and for each thing once', async () => {
    const asked: string[] = [];
    const many = Array.from({ length: AT_ONCE + 5 }, (_, i) => told('files.file.created', { subject: `f${i}` }));
    const things = Object.fromEntries(many.map(({ subject }) => [`file ${subject}`, { name: subject }]));
    const described = await describe(answering(things, asked), everything, events(...many, many.at(-1)!));
    expect(asked[0].match(/file\(/g)).toHaveLength(AT_ONCE);
    expect(described[0].text).toBe('File created');
    expect(described.slice(-2).map(({ text }) => text)).toEqual([`File created: f${AT_ONCE + 4}`, `File created: f${AT_ONCE + 4}`]);
  });

  it('says what needs no question', async () => {
    const list: HubEvent[] = events(
      told('admin-mcp.tool.called', { subject: 'search_memories', actor: 'claude' }),
      told('backup.run.finished', { subject: 'databases', outcome: 'FAILED' }),
    );
    expect((await describe(answering({}), () => false, list)).map(({ text }) => text)).toEqual(['Tool used: search memories', 'Backup failed: databases']);
  });
});

group('the run of a rule', () => {
  const answer = (more: Partial<RunAnswer>): RunAnswer => ({
    id: 'r1',
    ruleName: 'Tell me',
    status: 'SUCCEEDED',
    error: null,
    trigger: { kind: 'event', type: 'mail.message.received' },
    snapshot: {
      steps: [
        { id: 'look', call: 'mail_get_message' },
        { id: 'move', call: 'mail_archive' },
      ],
    },
    startedAt: '2027-03-01T12:00:00Z',
    steps: [],
    ...more,
  });
  const done = (stepId: string, kind: string) => ({ stepId, kind, status: 'DONE' });

  it('tells what started it and what it did, without what it only looked up', () => {
    const run = runOf(answer({ steps: [done('look', 'call'), done('move', 'call'), done('n', 'notify'), { stepId: 'x', kind: 'notify', status: 'SKIPPED' }] }));
    expect(run).toMatchObject({ by: 'event', from: 'mail', result: 'done', waited: false, why: null });
    expect(run.actions).toEqual([{ kind: 'direct', tool: 'mail_archive', to: 'mail' }, { kind: 'notify' }]);
  });

  it('ends as what it came to', () => {
    expect(runOf(answer({ steps: [done('look', 'call')] })).result).toBe('nothing');
    expect(runOf(answer({ status: 'FAILED', error: 'No such folder' }))).toMatchObject({ result: 'failed', why: 'No such folder' });
    expect(runOf(answer({ status: 'TIMED_OUT' })).why).toBe('It took too long.');
    expect(runOf(answer({ status: 'WAITING', trigger: { kind: 'schedule' }, steps: [done('w', 'delay')] }))).toMatchObject({
      result: 'running',
      by: 'clock',
      from: null,
      waited: true,
    });
    // The hub may tell less than expected.
    expect(runOf(answer({ trigger: null, snapshot: null, steps: [done('move', 'call')] }))).toMatchObject({ by: 'event', from: null, result: 'nothing' });
  });
});
