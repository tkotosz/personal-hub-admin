import { SessionExpired } from '../api.ts';
import { amount, period } from '../bills/api.ts';
import type { Provider } from '../connections/api.ts';
import type { Ask } from '../home/widget.ts';
import { service, type ServiceId } from '../services.ts';
import { DECISION, decisionLink, type Decision } from './api.ts';

/**
 * What waits for the owner's decision, gathered from every service that has such things. Each keeps
 * its own rules for its own items: this only finds them. Reminders and failures are not decisions.
 */
export type Proposal = {
  proposalId: string;
  address: string;
  service: string;
  title: string;
  sender: string | null;
  change: string;
  reasons: string[];
  choices: { index: number; outcome: string; memoryId: string | null; reasons: string[] }[];
  arrivedAt: string;
};

/** Something decided on its own page, or a rule or skill, whose card reads the text itself. */
export type Look = {
  key: string; service: ServiceId; title: string; sub: string; to: string;
  /** The rule or skill that waits: its card shows the text, and answers it. */
  guidance?: string;
};

/** One source's part; `total`: how many wait there, when more than it lists. */
export type Part = { decisions: Decision[]; proposals: Proposal[]; looks: Look[]; total: number };
export type Waiting = Part & {
  /** The services that run but could not be asked: what waits there is not known. */
  failed: ServiceId[];
};

type Source<T = never> = {
  service: ServiceId;
  /** The root query field it needs: a service that does not run has nothing waiting. */
  field: string;
  query: string;
  read: (data: T) => Partial<Omit<Part, 'total'>> & { total?: number };
};
const source = <T>(s: Source<T>): Source => s as unknown as Source;

type Named = { totalCount: number };
type BillRow = { id: string; provider: string | null; label: string | null; reason: string | null; total: number | null; currency: string; periodFrom: string | null; periodTo: string | null; document: { name: string } | null };
const billLook = (title: string) => (b: BillRow): Look => ({
  key: `bill:${b.id}`, service: 'bills', to: `/bills?tab=bills&bill=${encodeURIComponent(b.id)}`,
  title: `${title}: ${b.label ?? b.provider ?? b.document?.name ?? 'a bill'}`, sub: [amount(b.total, b.currency), period(b), b.reason ?? 'Open it to correct it'].filter((part) => part !== '').join(' · '),
});

const BILL = 'nodes { id provider label reason total currency periodFrom periodTo document { name } } totalCount';

/** The coded source `manga`, whose id is the same everywhere. */
const MANGA_SOURCE = '01a28000-0000-7000-8000-00000000000e';

export const SOURCES: Source[] = [
  source<{ automationDecisions: { nodes: Decision[] } & Named }>({
    service: 'automations', field: 'automationDecisions',
    query: `query OpenDecisions { automationDecisions(status: OPEN, first: 50) { nodes { ${DECISION} } totalCount } }`,
    read: ({ automationDecisions: { nodes, totalCount } }) => ({ decisions: nodes, total: totalCount }),
  }),
  source<{ automationRuns: { nodes: { id: string; ruleName: string; error: string | null }[] } & Named }>({
    service: 'automations', field: 'automationRuns',
    query: 'query UncertainRuns { automationRuns(status: UNCERTAIN, first: 50) { nodes { id ruleName error } totalCount } }',
    read: ({ automationRuns: { nodes, totalCount } }) => ({
      total: totalCount,
      looks: nodes.map((r) => ({ key: `run:${r.id}`, service: 'automations', title: `Did it work? ${r.ruleName}`, sub: r.error ?? 'A step may or may not have been done', to: `/automations?run=${encodeURIComponent(r.id)}` })),
    }),
  }),
  source<{ brainReviewPile: { nodes: Proposal[] } & Named }>({
    service: 'brain', field: 'brainReviewPile',
    query: 'query HeldProposals { brainReviewPile(first: 50) { nodes { proposalId address service title sender change reasons choices { index outcome memoryId reasons } arrivedAt } totalCount } }',
    read: ({ brainReviewPile: { nodes, totalCount } }) => ({ proposals: nodes, total: totalCount }),
  }),
  source<{ brainGuidance: { memoryId: string; role: string; waits: boolean; current: { name: string }; inForce: { name: string } | null }[] }>({
    service: 'brain', field: 'brainGuidance',
    query: 'query WaitingGuidance { brainGuidance { memoryId role waits current { name } inForce { name } } }',
    read: ({ brainGuidance }) => ({
      looks: brainGuidance.filter((g) => g.waits).map((g) => ({
        key: `guidance:${g.memoryId}`, service: 'brain', to: `/agents?memory=${encodeURIComponent(g.memoryId)}`,
        title: `${g.inForce === null ? 'New' : 'Changed'} ${g.role.toLowerCase()}: ${g.current.name}`, sub: 'Read it, then approve or refuse it', guidance: g.memoryId,
      })),
    }),
  }),
  source<{ unassigned: { nodes: BillRow[] } & Named; unreadable: { nodes: BillRow[] } & Named }>({
    service: 'bills', field: 'bills',
    query: `query WaitingBills { unassigned: bills(filter: { state: UNASSIGNED }, first: 50) { ${BILL} } unreadable: bills(filter: { state: UNREADABLE }, first: 50) { ${BILL} } }`,
    read: ({ unassigned, unreadable }) => ({
      looks: [...unassigned.nodes.map(billLook('Whose bill')), ...unreadable.nodes.map(billLook('Could not be read'))],
      total: unassigned.totalCount + unreadable.totalCount,
    }),
  }),
  source<{ statements: { nodes: { id: string; month: string; propertyName: string | null; total: number | null; currency: string }[] } & Named }>({
    service: 'bills', field: 'statements',
    query: 'query DraftStatements { statements(filter: { status: DRAFT }, first: 50) { nodes { id month propertyName total currency } totalCount } }',
    read: ({ statements: { nodes, totalCount } }) => ({
      total: totalCount,
      looks: nodes.map((s) => ({ key: `statement:${s.id}`, service: 'bills', title: `Draft statement: ${s.propertyName ?? 'a property'}, ${s.month}`, sub: [amount(s.total, s.currency), 'check it, then send it or discard it'].filter((part) => part !== '').join(' · '), to: `/bills?statement=${encodeURIComponent(s.id)}` })),
    }),
  }),
  source<{ syncUnmatchedAnime: { anime: { title: string }[]; releaseNames: string[] } }>({
    service: 'sync', field: 'syncUnmatchedAnime',
    query: 'query WaitingAnime { syncUnmatchedAnime { anime { title } releaseNames } }',
    // One row for all: they are chosen on one page. Without a name to choose there is nothing to decide yet.
    read: ({ syncUnmatchedAnime: { anime, releaseNames } }) => ({
      looks: anime.length === 0 || releaseNames.length === 0 ? [] : [{
        key: 'anime', service: 'sync', title: `${anime.length === 1 ? 'An anime' : `${anime.length} anime`} not found on nyaa`, sub: anime.map((a) => a.title).join(', '), to: '/sources?anime=all',
      }],
    }),
  }),
  source<{ syncManga: { title: string; series: { id: string } | null; candidates: { id: string }[] }[] }>({
    service: 'sync', field: 'syncManga',
    query: 'query WaitingManga { syncManga { title series { id } candidates { id } } }',
    read: ({ syncManga }) => {
      const unsure = syncManga.filter((m) => m.series === null && m.candidates.length > 0);
      return { looks: unsure.length === 0 ? [] : [{
        key: 'manga', service: 'sync', title: `${unsure.length === 1 ? 'A manga' : `${unsure.length} manga`} not found surely on MangaUpdates`, sub: unsure.map((m) => m.title).join(', '), to: `/sources?source=${MANGA_SOURCE}`,
      }] };
    },
  }),
  source<{ connectionsStatus: { providers: Pick<Provider, 'key' | 'name' | 'state'>[] } }>({
    service: 'connections', field: 'connectionsStatus',
    query: 'query ChangedProviders { connectionsStatus { providers { key name state } } }',
    read: ({ connectionsStatus }) => ({
      looks: connectionsStatus.providers.filter((p) => p.state === 'DEFINITION_CHANGED').map((p) => ({
        key: `provider:${p.key}`, service: 'connections', title: `Changed connection: ${p.name ?? p.key}`, sub: 'A service offers a new definition: confirm it or keep the old one', to: '/connections',
      })),
    }),
  }),
];

/**
 * Asks every source that runs, each on its own: one that fails costs only its own part, and is
 * named, so an empty list never hides that something could not be asked.
 */
export async function gather(ask: Ask, queries: ReadonlySet<string>, sources: Source[] = SOURCES): Promise<Waiting> {
  const failed = new Set<ServiceId>();
  const parts = await Promise.all(
    sources.filter((s) => queries.has(s.field)).map(async (s) => {
      try {
        const { decisions = [], proposals = [], looks = [], total } = s.read((await ask(s.query, {})) as never);
        return { decisions, proposals, looks, total: total ?? decisions.length + proposals.length + looks.length };
      } catch (error) {
        if (error instanceof SessionExpired) throw error;
        failed.add(s.service);
        return { decisions: [], proposals: [], looks: [], total: 0 };
      }
    }),
  );
  const decisions = parts.flatMap((p) => p.decisions);
  // A run that carried out an answer: its question is open again and says so, once is enough.
  const asked = new Set(decisions.flatMap((d) => (d.runId === null ? [] : [`run:${d.runId}`])));
  const all = parts.flatMap((p) => p.looks);
  const looks = all.filter((l) => !asked.has(l.key));
  return {
    decisions, proposals: parts.flatMap((p) => p.proposals), looks,
    total: parts.reduce((sum, p) => sum + p.total, 0) - (all.length - looks.length),
    failed: [...failed],
  };
}

export const failedText = (failed: ServiceId[]): string => `Could not ask ${failed.map((id) => service(id).name).join(', ')}: something may wait there too.`;

/** One thing to decide, as a card of the deck. */
export type Card = { key: string; title: string } & ({ kind: 'question'; decision: Decision } | { kind: 'proposal'; proposal: Proposal } | { kind: 'guidance'; memoryId: string } | { kind: 'look'; look: Look });

/** The deck: questions first, then what is answered on its card, then what opens on its own page. */
export const cardsOf = ({ decisions, proposals, looks }: Waiting): Card[] => [
  ...decisions.map((decision): Card => ({ kind: 'question', key: decision.id, title: decision.question, decision })),
  ...proposals.map((proposal): Card => ({ kind: 'proposal', key: proposal.proposalId, title: proposal.title, proposal })),
  ...looks.flatMap(({ key, title, guidance }): Card[] => (guidance === undefined ? [] : [{ kind: 'guidance', key, title, memoryId: guidance }])),
  ...looks.flatMap((look): Card[] => (look.guidance === undefined ? [{ kind: 'look', key: look.key, title: look.title, look }] : [])),
];

/** The deck with this card on top. */
export const cardLink = (key: string) => `/decisions?card=${encodeURIComponent(key)}`;

const rowSub = (card: Card): string => {
  switch (card.kind) {
    case 'question':
      return card.decision.error ?? `asked by ${card.decision.askedBy}`;
    case 'proposal':
      return 'Keep it in the brain?';
    case 'guidance':
      return 'Read it, then approve or refuse it';
    case 'look':
      return card.look.sub;
  }
};

/** What waits, as short rows for the Home widget, in the deck's order. */
export const waitingRows = (waiting: Waiting): { key: string; title: string; sub: string; to: string }[] =>
  cardsOf(waiting).map((card) => ({ key: card.key, title: card.title, sub: rowSub(card), to: card.kind === 'look' ? card.look.to : cardLink(card.key) }));

/**
 * What swiping a card answers: the first choice to the right, the other to the left. Only between two,
 * and never one that may not be undone; `no`: the one that belongs on the left whatever its place.
 */
export function sidesOf<T>(choices: T[], swipeable: (choice: T) => boolean, no: (choice: T) => boolean = () => false): { left: T; right: T } | null {
  const [first, second] = choices;
  if (choices.length !== 2 || first === undefined || second === undefined || !choices.every(swipeable)) return null;
  return no(first) && !no(second) ? { left: first, right: second } : { left: second, right: first };
}
