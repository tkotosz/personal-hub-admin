import { readFileSync } from 'node:fs';
import { buildSchema, parse, validate } from 'graphql';
import { describe, expect, it } from 'vitest';
import { SessionExpired } from '../api.ts';
import { actionDetails, actionText, decisionRoute, outcome, type Decision } from './api.ts';
import { failedText, gather, SOURCES, waitingRows } from './waiting.ts';

const decision = (fields: Partial<Decision>): Decision => ({
  id: 'd1', question: 'Keep it?', text: null, link: null, askedBy: 'claude', ruleId: null, status: 'OPEN', choices: [{ index: 0, label: 'Keep', actions: [] }],
  choice: null, comment: null, runId: null, error: null, askedAt: '2026-12-23T10:00:00Z', expiresAt: null, endedAt: null, ...fields,
});

/** Every source's answer with nothing waiting, by operation. */
const EMPTY: Record<string, unknown> = {
  OpenDecisions: { automationDecisions: { nodes: [], totalCount: 0 } },
  UncertainRuns: { automationRuns: { nodes: [], totalCount: 0 } },
  HeldProposals: { brainReviewPile: { nodes: [], totalCount: 0 } },
  WaitingGuidance: { brainGuidance: [] },
  WaitingBills: { unassigned: { nodes: [], totalCount: 0 }, unreadable: { nodes: [], totalCount: 0 } },
  DraftStatements: { statements: { nodes: [], totalCount: 0 } },
  WaitingAnime: { syncUnmatchedAnime: { anime: [], releaseNames: [] } },
  ChangedProviders: { connectionsStatus: { providers: [] } },
};
const every = new Set(SOURCES.map((s) => s.field));
const nameOf = (query: string) => /query (\w+)/.exec(query)![1]!;
const answers = (some: Record<string, unknown>) => async (query: string) => {
  const answer = { ...EMPTY, ...some }[nameOf(query)];
  if (answer instanceof Error) throw answer;
  return answer;
};

describe('what waits', () => {
  it('is asked for as the services answer it', () => {
    const schema = buildSchema(readFileSync(new URL('../../schema/admin.graphql', import.meta.url), 'utf8'));
    expect(SOURCES.map((s) => nameOf(s.query)).sort()).toEqual(Object.keys(EMPTY).sort());
    for (const s of SOURCES) {
      expect(validate(schema, parse(s.query)), s.query).toEqual([]);
      expect(schema.getQueryType()!.getFields()[s.field], s.field).toBeDefined();
    }
  });

  it('is gathered from every service, each thing with its own page', async () => {
    const bill = { id: 'b1', provider: 'Example Water', label: null, reason: 'No property has this address', document: null };
    const waiting = await gather(answers({
      OpenDecisions: { automationDecisions: { nodes: [decision({})], totalCount: 1 } },
      UncertainRuns: { automationRuns: { nodes: [{ id: 'x1', ruleName: 'Tidy up', error: null }], totalCount: 1 } },
      WaitingGuidance: { brainGuidance: [
        { memoryId: 'owner/a', role: 'SKILL', waits: true, current: { name: 'tea' }, inForce: null },
        { memoryId: 'owner/b', role: 'RULE', waits: true, current: { name: 'Short answers' }, inForce: { name: 'Short answers' } },
        { memoryId: 'owner/c', role: 'RULE', waits: false, current: { name: 'Quiet' }, inForce: { name: 'Quiet' } },
      ] },
      WaitingBills: { unassigned: { nodes: [bill], totalCount: 1 }, unreadable: { nodes: [], totalCount: 0 } },
      DraftStatements: { statements: { nodes: [{ id: 's1', month: '2026-12', propertyName: 'Lake House' }], totalCount: 1 } },
      WaitingAnime: { syncUnmatchedAnime: { anime: [{ title: 'Starport' }, { title: 'Moonrise' }], releaseNames: ['Hoshi Eki'] } },
      ChangedProviders: { connectionsStatus: { providers: [{ key: 'mail', name: 'Mail', state: 'DEFINITION_CHANGED' }, { key: 'x', name: null, state: 'READY' }] } },
    }), every);
    expect(waiting.looks.map((l) => [l.title, l.to])).toEqual([
      ['Did it work? Tidy up', '/automations?run=x1'],
      ['New skill: tea', '/mind?memory=owner%2Fa'],
      ['Changed rule: Short answers', '/mind?memory=owner%2Fb'],
      ['Whose bill: Example Water', '/bills?tab=bills&bill=b1'],
      ['Draft statement: Lake House, 2026-12', '/bills?statement=s1'],
      ['2 anime not found on nyaa', '/sources?anime=all'],
      ['Changed connection: Mail', '/connections'],
    ]);
    expect(waiting).toMatchObject({ total: 8, failed: [] });
    expect(waitingRows(waiting)[0]).toEqual({ key: 'd1', title: 'Keep it?', sub: 'asked by claude', to: '/decisions/d1' });
  });

  it('says which service could not be asked, and leaves out one that does not run', async () => {
    const waiting = await gather(answers({ WaitingGuidance: new Error('down'), HeldProposals: new Error('down'), WaitingBills: new Error('never asked') }), new Set(['brainGuidance', 'brainReviewPile', 'automationDecisions']));
    expect(waiting).toEqual({ decisions: [], proposals: [], looks: [], total: 0, failed: ['brain'] });
    expect(failedText(waiting.failed)).toBe('Could not ask Mind: something may wait there too.');
  });

  it('counts all that wait, also what is not listed', async () => {
    expect((await gather(answers({ OpenDecisions: { automationDecisions: { nodes: [decision({})], totalCount: 70 } } }), every)).total).toBe(70);
  });

  it('lists an answer that may not have worked once: as its question', async () => {
    const waiting = await gather(answers({
      OpenDecisions: { automationDecisions: { nodes: [decision({ runId: 'x1', error: 'No answer came' })], totalCount: 1 } },
      UncertainRuns: { automationRuns: { nodes: [{ id: 'x1', ruleName: 'Keep it?', error: null }], totalCount: 1 } },
    }), every);
    expect(waiting).toMatchObject({ looks: [], total: 1 });
  });

  it('has no anime to choose while there is no name to choose', async () => {
    expect((await gather(answers({ WaitingAnime: { syncUnmatchedAnime: { anime: [{ title: 'Starport' }], releaseNames: [] } } }), every)).total).toBe(0);
  });

  it('ends with the session', async () => {
    await expect(gather(answers({ WaitingBills: new SessionExpired() }), every)).rejects.toBeInstanceOf(SessionExpired);
  });
});

describe('a decision', () => {
  it('has its page and the address a button opens', () => {
    expect(decisionRoute('/decisions/d%201')).toEqual({ id: 'd 1', action: 'show' });
    expect(decisionRoute('/decisions/d1/answer')).toEqual({ id: 'd1', action: 'answer' });
    for (const other of ['/decisions', '/decisions/', '/decisions/d1/other', '/decisions/%E0%A4%A']) expect(decisionRoute(other)).toBeNull();
  });

  it('shows everything an action is given, uncut', () => {
    const long = 'x'.repeat(5000);
    expect(actionText({ kind: 'call', tool: 'mail_update' })).toBe('Runs mail_update');
    expect(actionText({ kind: 'reminder', tool: null })).toBe('Sets a reminder');
    expect(actionDetails({ id: long, read: true, to: null })).toEqual([['id', long], ['read', 'true'], ['to', 'null']]);
    expect(actionDetails([{ a: 1 }])).toEqual([['', '{\n  "a": 1\n}']]);
    expect(actionDetails('1h')).toEqual([['', '1h']]);
    expect(actionDetails(null)).toEqual([]);
  });

  it('says how it ended', () => {
    expect(outcome(decision({ status: 'ANSWERED', choice: 0 }))).toBe('Keep');
    expect(outcome(decision({ status: 'EXPIRED' }))).toBe('Not answered in time');
    expect(outcome(decision({ status: 'WITHDRAWN' }))).toBe('Taken back');
  });
});
