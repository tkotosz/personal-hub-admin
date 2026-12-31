import { count, when } from '@tkotosz/adventure-kit/words';
import type { Health, Lamp } from './data.ts';
import { clock } from './entries.ts';
import { counted, day, facts, note, reading, type Readings, row, rows, words } from './reading.ts';
import { ROOMS } from './rooms.ts';
import { RUN, type RunAnswer, runOf } from './runs.ts';
import { escaped } from './svg.ts';

// What the parts of the building ask the hub: the workshop, the pad, the bell and the machines in the basement. A room says it in
// its own file.

const DAY = 86_400_000;
const budapestDay = (iso: string | number) => new Date(iso).toLocaleDateString('en-CA', { timeZone: 'Europe/Budapest' });
const isToday = (iso: string) => budapestDay(iso) === budapestDay(Date.now());
const trouble = (lamp: Lamp, list: string[]): Health | null => (list.length > 0 ? { lamp, why: list.join('<br>') } : null);

type Rule = {
  id: string;
  name: string;
  enabled: boolean;
  nextStart: string | null;
  pausedReason: string | null;
  triggerKind: string;
  runs: { nodes: { id: string; status: string; error: string | null; startedAt: string }[] };
};
export type Rules = { rules: Rule[]; runs: RunAnswer[] };
const nextStart = ({ rules }: Rules) =>
  rules
    .flatMap(({ enabled, nextStart }) => (enabled && nextStart !== null ? [nextStart] : []))
    .sort()
    .at(0);
/** The latest run worth acting out again: one that did something, when there is one. */
export const lastRun = ({ runs }: Rules) => {
  const all = runs.map(runOf).filter(({ result }) => result !== 'running');
  return all.find(({ result }) => result !== 'nothing') ?? all[0] ?? null;
};
const RESULTS = { done: 'Done', nothing: 'Nothing to do', failed: 'Failed', running: 'Running' };

const automations = reading<Rules>({
  needs: ['automationRules', 'automationRuns'],
  async load(ask) {
    const { automationRules, automationRuns } = await ask<{ automationRules: { nodes: Rule[] }; automationRuns: { nodes: RunAnswer[] } }>(
      `query BaseRules { automationRules(first: 100) { nodes { id name enabled nextStart pausedReason triggerKind runs(first: 1) { nodes { id status error startedAt } } } }
        automationRuns(first: 20) { nodes { ${RUN} } } }`,
    );
    return { rules: automationRules.nodes, runs: automationRuns.nodes };
  },
  sign(known) {
    const next = nextStart(known);
    const start = next === undefined ? '' : ` · next ${budapestDay(next) === budapestDay(Date.now()) ? '' : `${weekday(next)} `}${clock(new Date(next))}`;
    return counted(known.rules.filter(({ enabled }) => enabled).length, 'rule') + start;
  },
  trouble({ rules }) {
    const paused = rules
      .filter(({ pausedReason }) => pausedReason !== null)
      .map((rule) => `${escaped(rule.name)} paused itself: ${escaped(rule.pausedReason!)}`);
    const failed = rules.flatMap(({ name, enabled, pausedReason, runs }) => {
      const last = runs.nodes[0];
      const isBad = last !== undefined && ['FAILED', 'TIMED_OUT', 'UNCERTAIN'].includes(last.status) && Date.now() - Date.parse(last.startedAt) < DAY;
      return enabled && pausedReason === null && isBad ? [`${escaped(name)} failed${last.error ? `: ${escaped(last.error)}` : '.'}`] : [];
    });
    return trouble(paused.length > 0 ? 'fail' : 'warn', [...paused, ...failed]);
  },
  details({ rules, runs }) {
    const off = rules.filter(({ enabled }) => !enabled).length;
    const coming = rules
      .filter(({ enabled, nextStart }) => enabled && nextStart !== null)
      .sort((a, b) => a.nextStart!.localeCompare(b.nextStart!))
      .slice(0, 3);
    return (
      facts([
        [rules.length - off, 'Rules on'],
        [off, 'Switched off'],
      ]) +
      rows(
        'Starting next',
        coming.map((rule) => row('/automations', rule.name, when(rule.nextStart!))),
      ) +
      rows(
        'Latest runs',
        runs.slice(0, 6).map((answer) => {
          const run = runOf(answer);
          return row(`/automations?run=${run.id}`, run.rule, `${when(run.startedAt)} · ${RESULTS[run.result]}${run.why ? `: ${run.why}` : ''}`);
        }),
      )
    );
  },
});
const weekday = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { timeZone: 'Europe/Budapest', weekday: 'short' });

type Source = {
  id: string;
  name: string;
  kind: string;
  enabled: boolean;
  itemCount: number;
  status: { failingSince: string | null; lastProblem: { message: string; whatToDo: string } | null };
};
type Item = { id: string; source: string; title: string; firstSeenAt: string };
export type Sources = { sources: Source[]; items: Item[] };
export const failingOf = ({ sources }: Sources) => sources.filter(({ enabled, status }) => enabled && status.failingSince !== null);

const sync = reading<Sources>({
  needs: ['syncSources', 'syncItems'],
  async load(ask) {
    const { syncSources, syncItems } = await ask<{ syncSources: { nodes: Source[] }; syncItems: { nodes: Item[] } }>(
      `query BaseSources { syncSources(first: 100) { nodes { id name kind enabled itemCount status { failingSince lastProblem { message whatToDo } } } }
        syncItems(first: 8) { nodes { id source title firstSeenAt } } }`,
    );
    return { sources: syncSources.nodes, items: syncItems.nodes };
  },
  sign(known) {
    const failing = failingOf(known).length;
    return failing > 0 ? `${failing} failing` : counted(known.sources.filter(({ enabled }) => enabled).length, 'source');
  },
  // A source tries again by itself. One that has failed for a day needs the owner.
  trouble: (known) =>
    trouble(
      failingOf(known).some(({ status }) => Date.now() - Date.parse(status.failingSince!) > DAY) ? 'fail' : 'warn',
      failingOf(known).map(
        ({ name, status }) =>
          `${escaped(name)}: ${escaped(status.lastProblem?.message ?? 'it does not answer.')} ${escaped(status.lastProblem?.whatToDo ?? '')}`,
      ),
    ),
  details: (known) =>
    facts([[known.sources.filter(({ enabled }) => enabled).length, 'Sources on']]) +
    rows(
      'Failing',
      failingOf(known).map(({ id, name, status }) => row(`/sources?source=${id}`, name, `Since ${when(status.failingSince!)}`)),
    ) +
    rows(
      'Arrived lately',
      known.items.map(({ id, source, title, firstSeenAt }) => row(`/sources?item=${id}`, title, `${source} · ${when(firstSeenAt)}`)),
    ),
});

type Notice = { id: string; title: string; status: string; requestedAt: string; sentAt: string | null; reason: string | null; source: string };
export type Notices = { notices: Notice[] };
const LOST = ['FAILED', 'NO_DEVICE'];
export const sentToday = ({ notices }: Notices) => notices.filter(({ status, sentAt }) => status === 'SENT' && sentAt !== null && isToday(sentAt)).length;

const notifier = reading<Notices>({
  needs: ['notifications'],
  async load(ask) {
    const { notifications } = await ask<{ notifications: { nodes: Notice[] } }>(
      'query BaseNotices { notifications(first: 60) { nodes { id title status requestedAt sentAt reason source } } }',
    );
    return { notices: notifications.nodes };
  },
  sign: (known) => `${sentToday(known)} today`,
  trouble: ({ notices }) =>
    trouble(
      'warn',
      notices
        .filter(({ status, requestedAt }) => LOST.includes(status) && Date.now() - Date.parse(requestedAt) < DAY)
        .map(({ title, reason }) => `Not delivered: ${escaped(title)}${reason ? ` (${escaped(reason)})` : ''}.`),
    ),
  details: ({ notices }) =>
    rows(
      'Latest',
      notices
        .filter(({ status }) => status !== 'DUPLICATE')
        .slice(0, 8)
        .map(({ title, status, requestedAt, source }) =>
          row('/notifications', title, `${when(requestedAt)} · ${source}${status === 'SENT' ? '' : ` · ${words(status)}`}`),
        ),
    ) || note('None so far.'),
});

type Files = { total: number; files: { id: string; name: string; folder: string; createdAt: string }[]; connected: boolean; lastError: string | null };
const files = reading<Files>({
  needs: ['files', 'drive'],
  async load(ask) {
    const { files, drive } = await ask<{ files: { totalCount: number; nodes: Files['files'] }; drive: { connected: boolean; lastError: string | null } }>(
      'query BaseFiles { files(first: 6) { totalCount nodes { id name folder createdAt } } drive { connected lastError } }',
    );
    return { total: files.totalCount, files: files.nodes, ...drive };
  },
  sign: ({ total }) => counted(total, 'file'),
  trouble: ({ connected, lastError }) =>
    !connected ? { lamp: 'fail', why: 'Google Drive is not connected.' } : lastError ? { lamp: 'warn', why: `Google Drive: ${escaped(lastError)}` } : null,
  details: ({ files }) =>
    rows(
      'Stored lately',
      files.map(({ id, name, folder, createdAt }) => row(`/browse?file=${id}`, name, `${folder} · ${when(createdAt)}`)),
    ),
});

type Shares = { total: number; shares: { id: string; fileName: string; views: number; expiresAt: string | null }[] };
const shares = reading<Shares>({
  needs: ['shares'],
  async load(ask) {
    const { shares } = await ask<{ shares: { totalCount: number; nodes: Shares['shares'] } }>(
      'query BaseShares { shares(first: 6, activeOnly: true) { totalCount nodes { id fileName views expiresAt } } }',
    );
    return { total: shares.totalCount, shares: shares.nodes };
  },
  sign: ({ total }) => counted(total, 'link'),
  details: ({ shares }) =>
    rows(
      'Links that work',
      shares.map(({ fileName, views, expiresAt }) =>
        row('/shares', fileName, `${counted(views, 'view')} · ${expiresAt === null ? 'no end' : `until ${day(expiresAt)}`}`),
      ),
    ) || note('No link works right now.'),
});

type Index = { documentCount: number; services: { service: string; documentCount: number }[] };
const search = reading<Index>({
  needs: ['searchStatus'],
  async load(ask) {
    const { searchStatus } = await ask<{ searchStatus: Index }>('query BaseSearch { searchStatus { documentCount services { service documentCount } } }');
    return searchStatus;
  },
  sign: ({ documentCount }) => counted(documentCount, 'thing'),
  details: ({ services }) =>
    '<h4>It knows</h4>' +
    facts([...services].sort((a, b) => b.documentCount - a.documentCount).map(({ service, documentCount }) => [documentCount, words(service)])),
});

type Backup = { time: string; outcome: string; subject: string | null };
/** They are made every night: after this long one is missing. */
const BACKUP_LATE = 30 * 3_600_000;
const backups = reading<{ backups: Backup[] }>({
  needs: ['journalEvents'],
  async load(ask) {
    const { journalEvents } = await ask<{ journalEvents: { nodes: Backup[] } }>(
      'query BaseBackups { journalEvents(first: 8, filter: { types: ["backup.run.finished"] }) { nodes { time outcome subject } } }',
    );
    return { backups: journalEvents.nodes };
  },
  sign: ({ backups: [last] }) => (last === undefined ? 'none yet' : `${isToday(last.time) ? '' : `${weekday(last.time)} `}${clock(new Date(last.time))}`),
  trouble({ backups }) {
    const last = backups[0];
    if (last === undefined) return { lamp: 'warn', why: 'The journal knows of no backup in the last 30 days.' };
    const latest = [...new Map(backups.toReversed().map((backup) => [backup.subject, backup])).values()];
    const failed = latest.filter(({ outcome }) => outcome === 'FAILED');
    if (failed.length > 0)
      return trouble(
        'fail',
        failed.map(({ subject, time }) => `The backup ${subject === null ? '' : `of ${escaped(subject)} `}failed, ${when(time)}.`),
      );
    return Date.now() - Date.parse(last.time) > BACKUP_LATE ? { lamp: 'fail', why: `The last backup was ${when(last.time)}: last night's is missing.` } : null;
  },
  details: ({ backups }) =>
    '<h4>Latest</h4>' +
    backups
      .map(
        ({ time, outcome, subject }) =>
          `<div class="entry"><time>${when(time)}</time>${escaped(subject ?? 'Backup')} · ${outcome === 'FAILED' ? 'failed' : 'finished'}</div>`,
      )
      .join(''),
});

type Activity = { services: { service: string; sent: number; failed: number }[] };
const journal = reading<Activity>({
  needs: ['journalActivity'],
  async load(ask) {
    const { journalActivity } = await ask<{ journalActivity: Activity }>(
      'query BaseActivity { journalActivity(minutes: 1440) { services { service sent failed } } }',
    );
    return journalActivity;
  },
  sign: ({ services }) => `${count(services.reduce((sum, { sent }) => sum + sent, 0))} events in 24 hours`,
  details: ({ services }) =>
    facts([
      [services.reduce((sum, { sent }) => sum + sent, 0), 'Events in 24 hours'],
      [services.reduce((sum, { failed }) => sum + failed, 0), 'Failed'],
    ]),
});

/** What the parts and the rooms ask. */
export const READINGS: Readings = {
  automations,
  sync,
  notifier,
  files,
  shares,
  search,
  backups,
  journal,
  ...Object.fromEntries(ROOMS.map(({ key, reading }) => [key, reading])),
};
